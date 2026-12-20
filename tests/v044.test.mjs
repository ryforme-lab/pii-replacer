// v0.4.4 の回帰テスト：Excel の内部（ふりがな・ヘッダー・コメント・名前の定義・ピボットの控え・短い番号）、
// 出力チェックの数え方（同じ場所を二重に数えない・隣のセルをつなげない・偽名の一部を元の名前と取り違えない）、
// ダミーの番号が元の番号と重ならないこと、手順3の警告の表示（個人情報を出さない・まとめる・該当セルへ移る）を、
// 架空の値だけのブックで確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';
import { open, wait, skip } from './ui-helper.mjs';

const PZ = loadPZ();
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = t => t.replace(/&(amp|lt|gt|quot|apos);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e]);
const col = i => String.fromCharCode(65 + i);
// 架空の値
const TEL1 = '090-0000-1111', TEL2 = '080-0000-2222', MAIL = 'kakuu44@example.invalid';

// sheets：[{name, rows, extra, rels:[[Id,Type,Target]], parts:[[name,xml]]}]。rows のセルは文字・数・{si:'<si>…</si>'}
function book({ sheets, wbExtra = '', parts = [] }) {
  const sst = [];
  const cell = (v, ref) => v == null || v === '' ? '' : typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>`
    : typeof v === 'object' ? (sst.push(v.si), `<c r="${ref}" t="s"><v>${sst.length - 1}</v></c>`)
    : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const out = [];
  sheets.forEach((sh, k) => {
    const data = sh.rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cell(v, col(j) + (i + 1))).join('')}</row>`).join('');
    out.push([`xl/worksheets/sheet${k + 1}.xml`, `${X}<worksheet xmlns="${NS}" xmlns:r="${R}"><sheetData>${data}</sheetData>${sh.extra || ''}</worksheet>`]);
    if (sh.rels) out.push([`xl/worksheets/_rels/sheet${k + 1}.xml.rels`, `${X}<Relationships xmlns="${PR}">${sh.rels.map(([id, t, g]) => `<Relationship Id="${id}" Type="${R}/${t}" Target="${g}"/>`).join('')}</Relationships>`]);
    for (const p of sh.parts || []) out.push(p);
  });
  const wb = `${X}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${sheets.map((s, k) => `<sheet name="${esc(s.name)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join('')}</sheets>${wbExtra}</workbook>`;
  const rels = `${X}<Relationships xmlns="${PR}">${sheets.map((s, k) => `<Relationship Id="rId${k + 1}" Type="${R}/worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join('')}${sst.length ? `<Relationship Id="rIdS" Type="${R}/sharedStrings" Target="sharedStrings.xml"/>` : ''}</Relationships>`;
  const all = [
    ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ...out, ...parts,
  ];
  if (sst.length) all.push(['xl/sharedStrings.xml', `${X}<sst xmlns="${NS}" count="${sst.length}" uniqueCount="${sst.length}">${sst.join('')}</sst>`]);
  return all.map(([name, t]) => ({ name, data: PZ.enc(t) }));
}
const HEAD = ['氏名', '電話', 'メール', '所属', '備考'];
const ROWS = [['山田 太郎', TEL1, MAIL, '総務課', '確認済み'], ['鈴木 花子', TEL2, 'kakuu45@example.invalid', '企画課', '受付']];
async function convert(entries, preset = 'all', seed = 5) {
  const model = await PZ.loadXlsx(entries);
  PZ.applyPreset(model, preset);
  const s = new PZ.Session(seeded(seed));
  PZ.collectXlsxNames(model, s, { textNames: true });
  PZ.reserveOriginals(model, s);
  const out = await PZ.processXlsx(entries, model, s, { kinds: PZ.textKindsFor(preset), honorOnly: true, otherCells: true, today: new Date(2025, 0, 1) });
  const text = out.entries.filter(e => /\.(xml|rels)$/.test(e.name)).map(e => unesc(PZ.dec(e.data))).join('\n');
  // 保存したものを読み直して、内部の XML を確かめる
  const saved = await PZ.unzip(await PZ.zip(out.entries));
  const hits = PZ.leakScan(saved, s, null, { model });
  return { model, s, out, text, hits, part: n => PZ.dec(out.entries.find(e => e.name === n).data) };
}
const noSecrets = (text, list = [TEL1, TEL2, MAIL, '山田', '鈴木']) => { for (const v of list) assert.ok(!text.includes(v), v + ' が残っている'); };

test('ふりがな（rPh）に入った電話番号も置き換える', async () => {
  const r = await convert(book({ sheets: [{ name: '名簿', rows: [HEAD, ['山田 太郎', TEL1, MAIL, { si: `<si><t>総務課</t><rPh sb="0" eb="3"><t>${TEL1}</t></rPh><phoneticPr fontId="1"/></si>` }, '確認済み']] }] }));
  noSecrets(r.text);
  assert.equal(r.hits.length, 0, JSON.stringify(r.hits));
});

test('ヘッダー・フッター：&L・&R などの位置の記号を残したまま置き換え、書式で分かれた文字もつなげて調べる', async () => {
  const extra = `<headerFooter><oddHeader>&amp;L090-0000-&amp;B1111&amp;B&amp;C架空の名簿</oddHeader><oddFooter>&amp;R${MAIL}</oddFooter></headerFooter>`;
  const r = await convert(book({ sheets: [{ name: '名簿', rows: [HEAD, ...ROWS], extra }] }));
  const hf = r.part('xl/worksheets/sheet1.xml').match(/<headerFooter>.*<\/headerFooter>/)[0];
  noSecrets(unesc(hf).replace(/&[LCRB]/g, ''));
  assert.match(hf, /<oddHeader>&amp;L/); assert.match(hf, /&amp;C架空の名簿/); assert.match(hf, /<oddFooter>&amp;R/);
  assert.equal(r.hits.length, 0, JSON.stringify(r.hits));
});

test('コメントの文字が複数の書式に分かれていても置き換える', async () => {
  const comments = `${X}<comments xmlns="${NS}"><authors><author>架空</author></authors><commentList><comment ref="E2" authorId="0"><text><r><rPr><sz val="8"/></rPr><t>kakuu44@</t></r><r><t>example.invalid</t></r></text></comment></commentList></comments>`;
  const r = await convert(book({ sheets: [{ name: '名簿', rows: [HEAD, ...ROWS], rels: [['rIdC', 'comments', '../comments1.xml']], parts: [['xl/comments1.xml', comments]] }] }));
  noSecrets(r.part('xl/comments1.xml').replace(/<[^>]+>/g, ''));
  assert.equal(r.hits.length, 0, JSON.stringify(r.hits));
});

test('名前の定義：コメントの電話は置き換え、名前そのものに入った氏名は場所（N件目）で知らせる', async () => {
  const wbExtra = `<definedNames><definedName name="担当_山田太郎" comment="連絡 ${TEL1}">名簿!$A$2</definedName><definedName name="件数">名簿!$B$2</definedName></definedNames>`;
  const r = await convert(book({ sheets: [{ name: '名簿', rows: [HEAD, ...ROWS] }], wbExtra }));
  const wb = r.part('xl/workbook.xml');
  assert.ok(!wb.includes(TEL1), '名前の定義のコメントの電話');
  assert.equal(r.hits.length, 1, JSON.stringify(r.hits));
  assert.equal(r.hits[0].where, '名前の定義（1件目）');
  assert.equal(r.hits[0].area, '名前の定義');
});

test('ピボットの控えに数値で入った番号も置き換える', async () => {
  const head = ['氏名', '会員番号', '所属'], rows = [['山田 太郎', 9000000001, '総務課'], ['鈴木 花子', 9000000002, '企画課']];
  const def = `${X}<pivotCacheDefinition xmlns="${NS}"><cacheSource type="worksheet"><worksheetSource ref="A1:C3" sheet="名簿"/></cacheSource><cacheFields count="1"><cacheField name="会員番号"><sharedItems containsNumber="1"><n v="9000000001"/><n v="9000000002"/></sharedItems></cacheField></cacheFields></pivotCacheDefinition>`;
  const r = await convert(book({ sheets: [{ name: '名簿', rows: [head, ...rows] }], parts: [['xl/pivotCache/pivotCacheDefinition1.xml', def]] }));
  const p = r.part('xl/pivotCache/pivotCacheDefinition1.xml');
  assert.ok(!/9000000001|9000000002/.test(p), p);
  assert.equal(r.hits.length, 0, JSON.stringify(r.hits));
});

test('短い暗証番号：消した値が別のセルに残っていれば、値を出さずに知らせる。同じセルは1か所として数える', async () => {
  const head = ['氏名', '暗証番号', '備考'], rows = [['山田 太郎', '4826', '控え4826 と 4826'], ['鈴木 花子', '7733', '']];
  const r = await convert(book({ sheets: [{ name: '一覧', rows: [head, ...rows] }] }));
  const h = r.hits.filter(x => x.cell === 'C2');
  assert.equal(h.length, 1, '同じセルは1か所');
  assert.equal(h[0].kind, 'secret');
  assert.ok(!h[0].where.includes('4826'));
  assert.ok(!r.hits.some(x => x.cell === 'B3'), '列で消した値は残らない');
});

test('隣のセルの値をつなげて元の名前と取り違えない', async () => {
  const rows = [['氏名', '姓', '名'], ['鈴木 花子', '', ''], ['', '鈴木', '花子']];
  const r = await convert(book({ sheets: [{ name: '名簿', rows }] }), 'names');
  assert.ok(!r.hits.some(h => h.cell === 'B3' || h.cell === 'C3' || /設定/.test(h.where)), JSON.stringify(r.hits));
});

test('偽名の一部がたまたま元の名前と同じでも残りとして数えない（元の名前そのものが残っていれば数える）', () => {
  const s = new PZ.Session(seeded(1));
  s.addKnown({ key: '浜一葉', sei: '浜', mei: '一葉' });
  s.persons.set('架空一郎', { sei: '高浜', mei: '一葉子', real: '架空一郎' });
  const mk = t => [{ name: 'xl/workbook.xml', data: PZ.enc('<workbook><sheets><sheet name="名簿" r:id="rId1"/></sheets></workbook>') },
    { name: 'xl/_rels/workbook.xml.rels', data: PZ.enc('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>') },
    { name: 'xl/worksheets/sheet1.xml', data: PZ.enc(`<worksheet><sheetData><row r="2"><c r="A2" t="inlineStr"><is><t>${t}</t></is></c></row></sheetData></worksheet>`) }];
  assert.equal(PZ.leakScan(mk('高浜　一葉子'), s).length, 0);
  assert.equal(PZ.leakScan(mk('浜 一葉'), s).length, 1);
  assert.equal(PZ.leakScan(mk('高浜 一葉子 と 浜 一葉'), s).length, 1);
});

test('ダミーの番号：元の番号と重ならず、桁数・先頭の0・英字・ハイフンを保つ。候補が足りなければ数える', () => {
  const s = new PZ.Session(seeded(2));
  for (let n = 10; n < 100; n++) if (n !== 57) s.reserve(String(n));
  assert.equal(s.dummyId('12'), '57', '残っている候補を使う');
  const d2 = s.dummyId('13');
  assert.equal(d2.length, 2); assert.equal(s.shortage, 1, '候補が足りないことを数える');
  assert.notEqual(d2, '57', '同じダミーを二度使わない');
  const z = s.dummyId('00123'); assert.match(z, /^0\d{4}$/); assert.notEqual(z, '00123');
  assert.match(s.dummyId('AB-1234'), /^AB-\d{4}$/);
  assert.match(s.dummyId('A1001'), /^A\d{4}$/);
});

test('ダミーの番号：どのファイル・シートの元の番号とも重ならない（先に集める）。同じ番号は同じダミー', async () => {
  const ids = Array.from({ length: 900 }, (_, i) => String(1000 + i));
  const sheet = (k) => ({ name: 'Sheet' + (k + 1), rows: [['氏名', '会員番号'], ...ids.slice(k * 300, k * 300 + 300).map((id, i) => ['架空 ' + '一二三四五六七八九'[i % 9] + '郎', id])] });
  const entries = book({ sheets: [sheet(0), sheet(1), sheet(2)] });
  const model = await PZ.loadXlsx(entries); PZ.applyPreset(model, 'all');
  const s = new PZ.Session(seeded(9));
  PZ.reserveOriginals(model, s);
  const dummies = ids.map(id => s.dummyId(id));
  const orig = new Set(ids);
  assert.equal(dummies.filter(d => orig.has(d)).length, 0, '元の番号と同じダミーがない');
  assert.equal(new Set(dummies).size, ids.length, '別の番号は別のダミー');
  assert.equal(s.dummyId('1000'), dummies[0]);
  assert.equal(s.shortage, 0);
});

test('ダミーを決めたあとで元の番号に加わった値と重なれば、作り直す', () => {
  const s = new PZ.Session(seeded(4));
  const d = s.dummyId('2468');
  s.reserve(d); PZ.dropReservedClashes(s);
  const d2 = s.dummyId('2468');
  assert.notEqual(d2, d); assert.match(d2, /^\d{4}$/);
});

test('Word：名前の途中に手動の改行があっても、名簿の名前として置き換える', async () => {
  const { docx } = await import('./officegen.mjs');
  const para = `<w:r><w:t>担当：山</w:t></w:r><w:r><w:br/></w:r><w:r><w:t>田 太郎</w:t></w:r><w:r><w:t xml:space="preserve"> ${TEL1}</w:t></w:r>`;
  const entries = await PZ.unzip(new Uint8Array(await new Response(await docx(PZ, [para])).arrayBuffer()));
  const s = new PZ.Session(seeded(3));
  s.addKnown({ key: '山田太郎', sei: '山田', mei: '太郎' }); PZ.primeNames(s);
  const out = PZ.convertWord(entries, s, { kinds: PZ.textKindsFor('names') });
  const doc = PZ.dec(out.entries.find(e => e.name === 'word/document.xml').data).replace(/<[^>]+>/g, '');
  assert.ok(!/山|太郎/.test(doc.replace('担当', '')), doc);
  assert.ok(/<w:br\/>/.test(PZ.dec(out.entries.find(e => e.name === 'word/document.xml').data)), '改行は残す');
});

test('シートが数百あるブックでも誤検知なく、決まった時間内に処理する', async () => {
  const sheets = Array.from({ length: 200 }, (_, k) => ({ name: `Sheet${k + 1}`, rows: [['会員一覧'], ['テスト用データ'], ['No', '氏名', '会員番号', '電話'],
    ...Array.from({ length: 12 }, (_, i) => [i + 1, `${['佐藤', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林'][k % 8]} ${['一郎', '花子', '健太', '美咲', '誠', '陽子'][(i + k) % 6]}`, 'M' + String(3000000 + k * 20 + i), `090-0000-${String(k * 20 + i).padStart(4, '0')}`])] }));
  const t0 = Date.now();
  const r = await convert(book({ sheets }));
  const ms = Date.now() - t0;
  assert.equal(r.hits.length, 0, '残りとして数える場所がない：' + JSON.stringify(r.hits.slice(0, 3)));
  assert.ok(ms < 60000, `処理時間 ${ms}ms`);
  console.log(`# 200シート：${ms}ms`);
});

// ---------- 画面 ----------
test('手順3の警告：シート名や見出しに電話番号などがあれば「N枚目のシート」「D列」と出し、値は出さない', { skip }, async () => {
  const entries = book({ sheets: [{ name: '名簿', rows: [HEAD, ...ROWS] }, { name: '連絡' + TEL1, rows: [['氏名', `連絡先(${TEL2})`], ['高橋 一郎', MAIL]] }] });
  const ui = await open();
  await ui.load([{ name: '架空.xlsx', data: await PZ.zip(entries) }]); ui.click('[data-a=go2]'); await wait(1500);
  ui.click('[data-a=mode][data-mode=names]'); await wait(1200);
  ui.click('[data-a=go3]'); await wait(2000);
  const main = ui.d.querySelector('main').textContent;
  for (const v of [TEL1, TEL2, MAIL, '0000-1111', 'example.invalid']) assert.ok(!main.includes(v), v + ' が画面に出ている');
  assert.deepEqual(ui.errors, []);
});

test('手順3の警告：同じ種類のシートの注意は1行にまとめ、3段階に分けて出す', { skip }, async () => {
  const sheets = Array.from({ length: 5 }, (_, k) => ({ name: `Sheet${k + 1}`, rows: [['会員一覧（テスト用）'], ['作成日　架空'], ['氏名', '所属', '備考'], [['佐藤', '高橋', '田中', '伊藤', '渡辺'][k] + ' 一郎', '総務課', ''], [['佐藤', '高橋', '田中', '伊藤', '渡辺'][k] + ' 美咲', '企画課', '']] }));
  const ui = await open();
  await ui.load([{ name: '架空.xlsx', data: await PZ.zip(book({ sheets })) }]); ui.click('[data-a=go2]'); await wait(1500);
  ui.click('[data-a=go3]'); await wait(2000);
  const main = ui.d.querySelector('main').textContent.replace(/\s+/g, ' ');
  assert.match(main, /処理内容のお知らせ/);
  assert.match(main, /5 シートで先頭 \d 行を見出しとして扱いました/);
  assert.equal((main.match(/見出しとして扱いました/g) || []).length, 1, 'シートごとに繰り返さない');
  assert.match(main, /チェック完了/);
  assert.deepEqual(ui.errors, []);
});

test('「このセルを確認」で手順2の該当ファイル・シート・セルへ移り、設定はそのまま', { skip }, async () => {
  const csv = new TextEncoder().encode('氏名,担当者\n山田 太郎,鈴木 花子\n鈴木 花子,山田 太郎\n');
  const other = new TextEncoder().encode('氏名,電話\n高橋 一郎,090-0000-3333\n');
  const ui = await open();
  await ui.load([{ name: '架空A.csv', data: other }, { name: '架空B.csv', data: csv }]); ui.click('[data-a=go2]'); await wait(1500);
  // 2つ目のファイルの「担当者」を「そのまま」にする
  const sw = ui.d.getElementById('fileSel');
  assert.ok(sw, 'ファイルの切り替えがある');
  sw.value = '1'; ui.change(sw); await wait(800);
  const sel = [...ui.d.querySelectorAll('select[data-column]')].find(s => /担当者/.test(s.getAttribute('aria-label')));
  assert.ok(sel, '担当者の列の選択がある');
  sel.value = 'keep'; ui.change(sel); await wait(1200);
  ui.click('[data-a=go3]'); await wait(2500);
  const jumps = [...ui.d.querySelectorAll('[data-a=jump]')];
  assert.equal(jumps.length, 2);
  jumps[1].click(); await wait(300);
  const td = ui.d.querySelector('td.target');
  assert.ok(td, '該当セルが目立つ');
  assert.match(td.querySelector('button').id, /^cell1\/0\/3\/1$/);
  const sel2 = [...ui.d.querySelectorAll('select[data-column]')].find(s => /担当者/.test(s.getAttribute('aria-label')));
  assert.equal(sel2.value, 'keep', '列の設定はそのまま');
  assert.deepEqual(ui.errors, []);
});

test('自動で置き換えられなかったセルがあるときは、ほかのファイルを「注意なし」ではなく「未チェック」と出す', { skip }, async () => {
  const kana = new TextEncoder().encode('氏名,フリガナ\nカナダ ミライ,カナダ ミライ\n☆架空☆（代理）,カクウ\n');
  const ok = new TextEncoder().encode('氏名,所属\n高橋 一郎,総務課\n');
  const ui = await open();
  await ui.load([{ name: '架空カナ.csv', data: kana }, { name: '架空名簿.csv', data: ok }]); ui.click('[data-a=go2]'); await wait(1500);
  ui.click('[data-a=go3]'); await wait(2000);
  const sums = [...ui.d.querySelectorAll('.cardsum')].map(x => x.textContent);
  if (/置き換えられなかったセル/.test(sums.join(''))) {
    assert.ok(sums.some(t => /未チェック/.test(t)), sums.join(' / '));
    assert.ok(!sums.some(t => /注意なし/.test(t)), sums.join(' / '));
  }
  assert.deepEqual(ui.errors, []);
});
