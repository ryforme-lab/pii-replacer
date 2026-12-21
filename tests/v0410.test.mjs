// v0.4.10：名前の見落とし・偽名の重複・手直しのずれ・不要な警告を直したことを確かめる。データはすべて架空
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';
import { docx, run, xlsx } from './officegen.mjs';

const PZ = loadPZ();
const enc = s => new TextEncoder().encode(s);
// 画面の update() と同じ順番で、名前を集めてから置き換え、残りを確かめる
async function convert(file, preset = 'all', { tweak, seed = 3 } = {}) {
  const f = typeof file === 'string' ? await PZ.loadCsv(enc(file), '名簿.csv') : { entries: file, model: await PZ.loadXlsx(file) };
  const s = new PZ.Session(seeded(seed)), kinds = PZ.textKindsFor(preset);
  PZ.applyPreset(f.model, preset); if (tweak) tweak(f.model);
  s.beginRun();
  PZ.collectXlsxNames(f.model, s, { textNames: kinds.name !== 'keep', entries: f.entries });
  PZ.primeNames(s); PZ.reserveOriginals(f.model, s);
  const out = await PZ.processXlsx(f.entries, f.model, s, { kinds, honorOnly: true, otherCells: true, today: new Date(2025, 0, 1) });
  const text = n => PZ.dec(out.entries.find(e => e.name === n).data);
  const rows = PZ.parseSheet(text(f.model.sheets[0].path)).map(r => r.cells.map(c => PZ.cellText(c, f.model.shared)));
  const hits = PZ.leakScan(out.entries, s, null, { model: f.model });
  s.endRun();
  return { ...f, s, out, rows, text, hard: hits.filter(h => !h.soft), soft: hits.filter(h => h.soft), cols: f.model.sheets[0].columns };
}
const unzipX = async (rows, opts) => PZ.unzip(await xlsx(PZ, rows, opts));

test('敬称のない名字が残っていれば「確認が必要」として知らせる', async () => {
  const r = await convert('氏名,備考\n田中 太郎,田中に確認済み\n鈴木 花子,特になし\n');
  assert.deepEqual([...r.soft].map(h => [h.cell, h.name]), [['B2', '田中']]);
  assert.equal(r.hard.length, 0);
});
test('表より上の行と、見出しにある人名も置き換える', async () => {
  const a = await convert('作成者：高橋 二郎,\n氏名,電話\n田中 太郎,090-1111-2222\n鈴木 花子,090-1111-3333\n');
  assert.ok(!a.rows.flat().join().includes('高橋 二郎')); assert.match(a.rows[0][0], /^作成者：/);
  const b = await convert('日付,山田 太郎,佐藤 花子\n4/1,早番,遅番\n4/2,遅番,早番\n4/3,休み,早番\n');
  assert.ok(!/山田|佐藤/.test(b.rows[0].join())); assert.equal(b.rows[1][1], '早番');
});
test('コメントとヘッダーだけにある名前も置き換える', async () => {
  const es = await unzipX([['氏名', '備考'], ['田中 太郎', '']]);
  const sh = es.find(e => /sheet1\.xml$/.test(e.name));
  sh.data = PZ.enc(PZ.dec(sh.data).replace('</sheetData>', '</sheetData><headerFooter><oddHeader>&amp;L作成 高橋 二郎さん</oddHeader></headerFooter>'));
  es.push({ name: 'xl/comments1.xml', data: PZ.enc('<comments><authors><author>a</author></authors><commentList><comment ref="A2" authorId="0"><text><t>担当：中村 </t><t>健一さん</t></text></comment></commentList></comments>') });
  const r = await convert(es);
  assert.ok(!r.text('xl/worksheets/sheet1.xml').includes('高橋')); assert.ok(!/中村|健一/.test(r.text('xl/comments1.xml')));
});
test('テーブルの見出しの人名を変えたら、テーブルの列名と数式の参照も同じ文字にする', async () => {
  const es = await unzipX([['日付', '山田 太郎', '計'], ['4/1', '3', { f: 'SUM(表1[山田 太郎])' }], ['4/2', '4', '']]);
  es.push({ name: 'xl/tables/table1.xml', data: PZ.enc('<table name="表1"><tableColumns count="3"><tableColumn id="1" name="日付"/><tableColumn id="2" name="山田 太郎"/><tableColumn id="3" name="計"/></tableColumns></table>') });
  const r = await convert(es), name = r.rows[0][1];
  assert.notEqual(name, '山田 太郎');
  assert.ok(r.text('xl/tables/table1.xml').includes(`name="${name}"`)); assert.ok(r.text('xl/worksheets/sheet1.xml').includes(`表1[${name}]`));
});
test('「氏名（4月1日現在）」は氏名の列、「担当者（会社名）」は今までどおり対象外', async () => {
  assert.equal(PZ.headerRole('氏名（4月1日現在）'), 'full'); assert.equal(PZ.headerRole('氏名（五十音順）'), 'full');
  assert.equal(PZ.headerRole('担当者（会社名）'), null);
});
test('氏名の列を空欄にしたときも、備考の同じ名前を残さない', async () => {
  const r = await convert('氏名,備考\n丹生谷 隼,丹生谷 隼は欠席\n凪原 葵,\n', 'all', { tweak: m => { m.sheets[0].columns[0].action = 'clear'; } });
  assert.ok(!r.rows.flat().join().includes('丹生谷'));
});
test('フリガナの列の読みが備考にあれば、表記が違っても「確認が必要」にする', async () => {
  const r = await convert('氏名,フリガナ,備考\n田中 太郎,タナカ タロウ,ﾀﾅｶﾀﾛｳ様より電話\n鈴木 花子,スズキ ハナコ,すずき はなこ\n');
  assert.deepEqual([...r.soft].map(h => h.cell), ['C2', 'C3']); assert.equal(r.hard.length, 0);
});
test('Word：テキストボックスの後ろの文も、残りの確認の対象にする', async () => {
  const s = new PZ.Session(seeded(1)); s.dummyId('482610');
  const box = `<w:r><w:pict><w:txbxContent><w:p>${run('枠内')}</w:p></w:txbxContent></w:pict></w:r>`;
  const es = await PZ.unzip(await docx(PZ, [run('前') + box + run('控え482610')]));
  assert.deepEqual([...PZ.leakScan(es, s)].map(h => [h.kind, h.count]), [['id', 1]]);
});

test('姓の種類が多い5000人でも、別人に同じ偽名を付けず、元の名前とも重ならない', () => {
  for (const kinds of [200, 290, PZ.SURNAMES.length]) {
    const s = new PZ.Session(seeded(5)), given = [...PZ.MALE, ...PZ.FEMALE];
    for (let i = 0; s.known.size < 5000; i++) { const sei = PZ.SURNAMES[i % kinds].k, mei = given[Math.floor(i / kinds)].k; s.addKnown({ sei, mei, key: sei + mei }); }
    PZ.primeNames(s);
    const f = [...s.persons.values()], full = f.map(x => x.sei + x.mei);
    assert.equal(new Set(full).size, 5000, kinds + '種'); assert.equal(s.nameShortage.size, 0);
    assert.ok(!full.some(x => s.realKeys.has(x))); assert.ok([...s.seiMap].every(([k, v]) => k !== v.k));
  }
});
test('偽名の候補が本当に足りないときは、重なった人数を数える', () => {
  const s = new PZ.Session(seeded(5));
  for (let i = 0; i < 400; i++) s.addKnown({ sei: '架空', mei: '仮' + i, key: '架空仮' + i }, 'm');
  PZ.primeNames(s);
  assert.equal(new Set([...s.persons.values()].map(f => f.sei + f.mei)).size + s.nameShortage.size, 400); assert.ok(s.nameShortage.size > 0);
});

test('ファイルを取り消しても、手直しは元のファイルに付いたまま（直した順によらない）', () => {
  const r = PZ.editsWithoutFile(new Map([['2/0/2/1', 'C'], ['0/0/2/1', 'A'], ['1/0/2/1', 'B']]), 0);
  assert.deepEqual([...r].map(x => [...x]).sort(), [['0/0/2/1', 'B'], ['1/0/2/1', 'C']]);
});

test('問題のない「変わらなかった値」は要確認にしない。本当に残った値は要確認のまま', () => {
  const need = (role, action, v, filled = 5) => PZ.unchangedNeedsCheck({ role, action }, v, filled);
  assert.ok(!need('org', 'shuffle', '総務課')); assert.ok(!need('date', 'month', '2020/4/1'));
  assert.ok(!need('address', 'city', '東京都新宿区')); assert.ok(!need('phone', 'dummy', 'なし')); assert.ok(!need('phone', 'dummy', '－'));
  assert.ok(need('org', 'shuffle', '総務課', 1), '1行だけでは入れ替わらない');
  assert.ok(need('full', 'fake', 'ジョン スミス')); assert.ok(need('phone', 'dummy', '山田携帯')); assert.ok(need('address', 'city', '新宿区西新宿1-1'));
});
test('市区町村だけの住所があっても、ほかの行の市区町村を「修正が必要」にしない', async () => {
  const r = await convert('氏名,住所\n田中 太郎,東京都新宿区\n鈴木 花子,東京都新宿区西新宿1-1\n', 'ai');
  assert.deepEqual(r.rows.slice(1).map(x => x[1]).join(), '東京都新宿区,東京都新宿区'); assert.equal(r.hard.length, 0);
});
test('姓・名・読みが別の列でも、偽名が元の値と偶然同じにならない', async () => {
  const kata = h => h.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)), given = [...PZ.MALE, ...PZ.FEMALE];
  const src = Array.from({ length: 300 }, (_, i) => { const a = PZ.SURNAMES[i % 120], b = given[i]; return [a.k, b.k, kata(a.r), kata(b.r)]; });
  for (let seed = 1; seed <= 10; seed++) {
    const r = await convert('姓,名,セイ,メイ\n' + src.map(x => x.join()).join('\n') + '\n', 'all', { seed });
    r.rows.slice(1).forEach((x, i) => x.forEach((v, j) => assert.notEqual(v, src[i][j], `seed${seed} ${i + 2}行`)));
  }
});

// ---- 人名ではない語・名前を残す置き換え方・手直しした値と支店名
import { open, skip, wait } from './ui-helper.mjs';
const csvFile = (name, text) => ({ name, data: enc(text) });

test('氏名の欄の「合計」「未定」は名前として扱わず、備考の同じ語も変えない', async () => {
  const r = await convert('氏名,金額,備考\n田中 太郎,100,日程は未定\n未定,200,\n合　計,300,合計は税込\n');
  assert.equal(r.rows[1][2], '日程は未定'); assert.equal(r.rows[2][0], '未定'); assert.equal(r.rows[3].join(), '合　計,300,合計は税込');
  assert.ok(!r.rows.flat().join().includes('田中'));
  const need = v => PZ.unchangedNeedsCheck({ role: 'full', action: 'fake' }, v, 5);
  assert.ok(!need('合計')); assert.ok(!need('未定')); assert.ok(need('ジョン スミス'));
  const two = await convert('姓,名\n田中,太郎\n合計,\n鈴木,花子\n');
  assert.equal(two.rows[2][0], '合計');
});
test('人名ではない語の一覧に、辞書の名字は入っていない', () => {
  for (const s of PZ.SURNAMES) assert.ok(PZ.parseName(s.k + '太郎'), s.k);
  for (const s of PZ.SURNAMES.filter(x => x.k.length >= 2)) assert.ok(PZ.parseName(s.k), s.k);
});
test('備考を手で直しても決まり文句は「修正が必要」にしない。氏名の列で直した値は今までどおり探す', async () => {
  const edit = async (text, col, value) => {
    const f = await PZ.loadCsv(enc(text), 'a.csv'), s = new PZ.Session(seeded(2)); PZ.applyPreset(f.model, 'all'); s.beginRun();
    PZ.collectXlsxNames(f.model, s, { textNames: true, entries: f.entries }); PZ.primeNames(s);
    const edits = new Map([[f.model.sheets[0].path, new Map([[2, new Map([[col, value]])]])]]);
    const out = await PZ.processXlsx(f.entries, f.model, s, { kinds: PZ.textKindsFor('all'), honorOnly: true, otherCells: true, edits });
    return [...PZ.leakScan(out.entries, s, null, { model: f.model })].map(h => [h.cell, h.kind, !!h.soft].join());
  };
  assert.deepEqual(await edit('氏名,備考\n田中 太郎,特記事項なし\n鈴木 花子,特記事項なし\n中村 健一,特記事項なし\n', 2, '確認済'), []);
  assert.deepEqual(await edit('氏名,備考\n田中 太郎,ジョンの紹介で来所\n鈴木 花子,ジョンの紹介で来所\n中村 健一,\n', 2, '紹介で来所'), ['B3,manual,true']);
  assert.deepEqual(await edit('氏名,備考\nジョン スミス,\n鈴木 花子,ジョン スミスの同僚\n中村 健一,\n', 1, '仮名 一'), ['B3,manual,false']);
});
test('支店名：口座の列がなければ所属として残し、口座の列があれば消すが、備考の同じ支店名は探さない', async () => {
  const a = await convert('氏名,支店名,備考\n田中 太郎,東京支店,東京支店から異動\n鈴木 花子,大阪支店,\n', 'names');
  assert.equal(a.cols[1].role, 'org'); assert.equal(a.rows[1][1], '東京支店'); assert.equal(a.hard.length, 0);
  const b = await convert('氏名,銀行名,支店名,口座番号,口座名義,備考\n田中 太郎,架空銀行,東京支店,1234567,タナカ タロウ,東京支店で手続き。控え1234567\n鈴木 花子,架空銀行,大阪支店,7654321,スズキ ハナコ,\n', 'names');
  assert.deepEqual([...b.cols].slice(1, 5).map(c => c.role + c.action), Array(4).fill('bankclear'));
  assert.deepEqual([...b.hard].map(h => [h.cell, h.kind, h.count]), [['F2', 'bank', 1]], '口座番号は今までどおり探す');
});
test('画面：「連絡先だけ伏せる」では、貼り付け・Word・Excel のどれでも名前を残し、「修正が必要」にしない', { skip }, async () => {
  const usePreset = async a => { a.click('[data-a=settings]'); a.click('[data-a=useBuiltin][data-k=contact]'); await wait(500); };
  const p = await open(); p.click('[data-a=paste]'); await usePreset(p);
  p.$('original').value = '担当：田中 太郎様 電話 090-1111-2222'; p.$('original').dispatchEvent(new p.w.Event('input', { bubbles: true }));
  assert.equal(p.$('converted').textContent, '担当：田中 太郎様 電話 （削除）');
  const a = await open(); a.click('[data-a=go1]');
  await a.load([{ name: 'a.docx', data: await docx(PZ, [run('担当：田中 太郎'), run('電話 090-1111-2222')]) }, csvFile('b.csv', '氏名,備考\n鈴木 花子,田中 太郎と同席\n中村 健一,\n')]);
  a.click('[data-a=go2]'); await wait(300); await usePreset(a);
  assert.match(a.$('converted').textContent, /田中 太郎[\s\S]*（削除）/); assert.match(a.$('candSum').textContent, /名前を残します/);
  a.change(Object.assign(a.$('fileSel'), { value: '1' })); assert.match(a.$('grid').textContent, /田中 太郎と同席/);
  a.click('[data-a=go3]'); await wait(1200);
  assert.ok(a.$('confirmed'), '保存に進める'); assert.ok(!/修正が必要/.test(a.$('main').textContent)); assert.deepEqual(a.errors, []);
});
