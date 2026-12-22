// v0.4.11：短い氏名の残り・フリガナの空白・偽名の重複の警告・テーブルの数式・見出しの変更数を直したことを確かめる。データはすべて架空
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';
import { docx, run, xlsx, esc } from './officegen.mjs';
import { open, skip, wait } from './ui-helper.mjs';

const PZ = loadPZ();
const enc = s => new TextEncoder().encode(s);
// edits：[[行, 列, 値]]（1枚目のシート）
async function convert(file, { preset = 'all', edits = [], tweak, s = new PZ.Session(seeded(3)) } = {}) {
  const f = typeof file === 'string' ? await PZ.loadCsv(enc(file), '名簿.csv') : { entries: file, model: await PZ.loadXlsx(file) };
  const kinds = PZ.textKindsFor(preset);
  PZ.applyPreset(f.model, preset); if (tweak) tweak(f.model);
  s.beginRun();
  PZ.collectXlsxNames(f.model, s, { textNames: kinds.name !== 'keep', entries: f.entries });
  PZ.primeNames(s); PZ.reserveOriginals(f.model, s);
  const rowsOf = new Map(); for (const [r, c, v] of edits) { if (!rowsOf.has(r)) rowsOf.set(r, new Map()); rowsOf.get(r).set(c, v); }
  const out = await PZ.processXlsx(f.entries, f.model, s, { kinds, honorOnly: true, otherCells: true, today: new Date(2025, 0, 1), edits: new Map([[f.model.sheets[0].path, rowsOf]]) });
  const text = n => PZ.dec(out.entries.find(e => e.name === n).data);
  const rows = PZ.parseSheet(text(f.model.sheets[0].path)).map(r => r.cells.map(c => PZ.cellText(c, f.model.shared)));
  const hits = [...PZ.leakScan(out.entries, s, null, { model: f.model })];
  s.endRun();
  const at = h => h.cell || h.where;
  return { ...f, s, out, rows, text, hits, hard: hits.filter(h => !h.soft).map(at), soft: hits.filter(h => h.soft).map(at) };
}
// 氏名 name を手で直したとき、備考 note が hard / soft / ''（警告なし）のどれになるか
async function level(name, note, header = '氏名') {
  const r = await convert(`${header},備考\n${name},\n鈴木 花子,${note}\n中村 健一,\n`, { edits: [[2, 1, '仮名 一']] });
  return r.hard.includes('B3') ? 'hard' : r.soft.includes('B3') ? 'soft' : '';
}

test('手で直した短い氏名が備考に残っていれば「修正が必要」にする', async () => {
  for (const [name, note] of [['Alex', 'Alexの同僚'], ['Alex', '担当:Alex'], ['Alex', 'ＡｌｅｘさんとMTG'], ['Alex', "Alex's desk"], ['ジョン', 'ジョンの同僚'], ['ジョン', 'ｼﾞｮﾝ様より電話'], ['はなこ', 'はなこの同僚'],
    ['Al Li', 'Al  Liに確認'], ['ジョン リー', 'ジョン・リーの紹介'], ['ジョン スミス', 'ジョンスミスの同僚'], ['Alex様', 'Alexに確認']]) assert.equal(await level(name, note), 'hard', name + ' / ' + note);
});
test('短い氏名が別の言葉の一部にあるだけなら知らせず、見分けにくいものは「確認が必要」にとどめる', async () => {
  for (const [name, note] of [['Alex', 'Alexanderの同僚'], ['Ann', 'Annual planning'], ['Ann', 'JoAnn'], ['ジョン', 'ジョンソンの同僚'], ['アン', 'アンケート回答済み'], ['アン', 'プランの変更'], ['はな', 'はなしを聞いた'], ['なし', 'なし'], ['N/A', 'N/A'], ['不明', '不明'], ['合計', '合計を確認']]) assert.equal(await level(name, note), '', name + ' / ' + note);
  for (const [name, note] of [['Mark', 'please mark it'], ['MK', 'MK方式'], ['田中', '田中町の会場']]) assert.equal(await level(name, note), 'soft', name + ' / ' + note);
  // 備考の決まり文句は今までどおり探さない
  const r = await convert('氏名,備考\n田中 太郎,特記なし\n鈴木 花子,特記なし\n中村 健一,特記なし\n', { edits: [[2, 2, '確認済']] });
  assert.deepEqual(r.hits, []);
});
test('空欄にする氏名の列でも、置き換えられない短い氏名の残りを知らせる', async () => {
  const r = await convert('氏名,備考\nAlex,\n鈴木 花子,Alexの同僚\n中村 健一,\n', { tweak: m => { m.sheets[0].columns[0].action = 'clear'; } });
  assert.equal(r.rows[1][0], ''); assert.deepEqual(r.hard, ['B3']);
});
test('短い氏名と同じ文字が、書式や部品の設定にあっても数えない', async () => {
  const es = await PZ.unzip(await xlsx(PZ, [['氏名', '備考'], ['Roman', ''], ['鈴木 花子', '同席'], ['中村 健一', '']]));
  es.push({ name: 'xl/styles.xml', data: PZ.enc('<styleSheet><fonts><font><name val="Roman"/></font></fonts></styleSheet>') }, { name: 'xl/theme/theme1.xml', data: PZ.enc('<a:theme><a:latin typeface="Roman"/></a:theme>') });
  assert.deepEqual((await convert(es, { edits: [[2, 1, '仮名 一']] })).hard, []);
});

test('フリガナの姓と名の間の空白がいくつあっても「確認が必要」にし、保存する文字は変えない', async () => {
  const notes = ['ﾀﾅｶ ﾀﾛｳ様より電話', 'ﾀﾅｶ  ﾀﾛｳ様より電話', 'タナカ　　タロウ', 'たなか 　 たろう', 'タナカタロウ'];
  const r = await convert('氏名,フリガナ,備考\n' + notes.map((n, i) => `${['田中 太郎', '鈴木 花子', '中村 健一', '高橋 二郎', '佐藤 三郎'][i]},${['タナカ タロウ', 'スズキ ハナコ', 'ナカムラ ケンイチ', 'タカハシ ジロウ', 'サトウ サブロウ'][i]},${n}`).join('\n') + '\n');
  assert.deepEqual(r.soft, ['C2', 'C3', 'C4', 'C5', 'C6']); assert.deepEqual(r.hard, []);
  assert.deepEqual([...r.rows].slice(1).map(x => x[2]), notes);
});
test('読みは、別のセルや段落をまたいでつなげない', async () => {
  const a = await convert('氏名,フリガナ,備考,備考2\n田中 太郎,タナカ タロウ,,\n鈴木 花子,スズキ ハナコ,タナカ,タロウ\n');
  assert.deepEqual(a.hits, []);
  const es = await PZ.unzip(await xlsx(PZ, [['氏名', 'フリガナ'], ['田中 太郎', 'タナカ タロウ'], ['鈴木 花子', 'スズキ ハナコ']], { drawing: true }));
  const set = ps => { es.find(e => e.name === 'xl/drawings/drawing1.xml').data = PZ.enc('<xdr:wsDr>' + ps.map(p => `<a:p><a:r><a:t>${p}</a:t></a:r></a:p>`).join('') + '</xdr:wsDr>'); };
  set(['タナカ', 'タロウ']); assert.deepEqual((await convert(es)).hits, []);
  set(['タナカ　　タロウ']); assert.equal((await convert(es)).soft.length, 1);
});
test('漢字の氏名も、姓と名の間の空白がいくつあっても置き換え、空白はそのまま残す', async () => {
  const r = await convert('氏名,備考\n田中 太郎,\n鈴木 花子,田中  太郎と田中　　太郎\n');
  assert.match(r.rows[2][1], /^\S+  \S+　　\S+$/); assert.ok(!r.rows[2][1].includes('太郎')); assert.deepEqual(r.hits, []);
  const s = new PZ.Session(seeded(1)); s.addKnown({ sei: '田中', mei: '太郎', key: '田中太郎' });
  assert.equal(PZ.leakScan(await PZ.unzip(await docx(PZ, [run('田中   太郎')])), s).filter(h => !h.soft).length, 1);
});

test('偽名の重複は、備考の手直しのあとも、取り消したあとも、今の人だけで数え直す', async () => {
  const list = (n, from = 0) => '氏名,性別,備考\n' + Array.from({ length: n }, (_, i) => { const k = PZ.MALE.concat(PZ.FEMALE), a = k[(i + from) % k.length].k, b = i + from >= k.length ? '也' : ''; return `架空 ${a}${b},男,済`; }).join('\n') + '\n';
  const s = new PZ.Session(seeded(3)), shared = () => { const f = [...s.persons.values()].map(x => x.sei + x.mei); return f.length - new Set(f).size; };
  const a = await convert(list(400), { s }), n = s.nameShortage.size, names = [...a.rows].map(r => r[0]);
  assert.ok(n > 0); assert.equal(n, shared());
  const b = await convert(list(400), { s, edits: [[2, 3, '確認済']] });
  assert.equal(s.nameShortage.size, n); assert.deepEqual([...b.rows].map(r => r[0]), names);
  await convert(list(200), { s }); assert.equal(s.nameShortage.size, shared()); assert.ok(s.nameShortage.size < n);
  await convert('氏名,性別,備考\n架空 太郎,男,\n架空 太郎,男,\n架空 太郎,男,\n', { s }); assert.equal(s.nameShortage.size, 0, '同じ人の繰り返しは数えない');
});

// 1枚目のシートにテーブルを付ける。cols：[列名, 計算列の式, 集計行の式, 集計行の文字]
async function withTable(rows, tables) {
  const es = await PZ.unzip(await xlsx(PZ, rows));
  tables.forEach((cols, k) => es.push({ name: `xl/tables/table${k + 1}.xml`, data: PZ.enc(`<table id="${k + 1}" name="表${k + 1}" displayName="表${k + 1}" ref="A1:C3"><autoFilter ref="A1:C3"/><tableColumns count="${cols.length}">${cols.map(([n, f, t, l], i) =>
    `<tableColumn id="${i + 1}" name="${esc(n).replace(/\n/g, '_x000a_')}"${l ? ` totalsRowLabel="${esc(l)}"` : ''}>${f ? `<calculatedColumnFormula>${esc(f)}</calculatedColumnFormula>` : ''}${t ? `<totalsRowFormula>${esc(t)}</totalsRowFormula>` : ''}</tableColumn>`).join('')}</tableColumns></table>`) }));
  return es;
}
const un = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
test('テーブルの計算列・集計行の数式も、変えた列名に合わせる', async () => {
  const f = '表1[[#This Row],[山田 太郎]]+表1[@[佐藤 花子]]+SUM(表1[[山田 太郎]:[佐藤 花子]])+[@計]';
  const es = await withTable([['日付', '山田 太郎', '佐藤 花子', '計'], ['4/1', 1, 2, { f }], ['4/2', 3, 4, { f }]],
    [[['日付', '', '', '山田 太郎 計'], ['山田 太郎', '', 'SUBTOTAL(109,表1[山田 太郎])'], ['佐藤 花子'], ['計', f]], [['山田 太郎の件数', 'IF([@区分]="山田[区分]",1,0)'], ['区分']]]);
  const r = await convert(es), t1 = un(r.text('xl/tables/table1.xml')), t2 = un(r.text('xl/tables/table2.xml'));
  const [, y, h] = r.rows[0]; assert.ok(y !== '山田 太郎' && h !== '佐藤 花子');
  assert.deepEqual([...t1.matchAll(/<tableColumn [^>]*name="([^"]*)"/g)].map(m => m[1]), ['日付', y, h, '計'], '列名と見出しのセルが同じ');
  const want = f.replaceAll('山田 太郎', y).replaceAll('佐藤 花子', h);
  assert.ok(t1.includes(`<calculatedColumnFormula>${want}</calculatedColumnFormula>`)); assert.ok(t1.includes(`SUBTOTAL(109,表1[${y}])`)); assert.ok(t1.includes(`totalsRowLabel="${y} 計"`));
  assert.ok(un(r.text('xl/worksheets/sheet1.xml')).includes(`<f>${want}</f>`));
  assert.ok(t2.includes('IF([@区分]="山田[区分]",1,0)'), '文字列と、変えていない列名はそのまま');
  for (const e of r.out.entries) assert.ok(!/山田 太郎|佐藤 花子/.test(PZ.dec(e.data)), e.name);
  assert.deepEqual(r.hard, []);
});
test('列名に記号や改行があっても、数式の参照を合わせる', async () => {
  const es = await withTable([['日付', '山田 太郎 [A]#1', '佐藤 花子\n早番'], ['4/1', 1, 2], ['4/2', 3, 4]], [[['日付'], ['山田 太郎 [A]#1', "SUM(表1[山田 太郎 '[A']'#1])"], ['佐藤 花子\n早番', 'SUM(表1[佐藤 花子\n早番])']]]);
  const r = await convert(es), t = un(r.text('xl/tables/table1.xml')), [, a, b] = r.rows[0];
  assert.ok(t.includes(`SUM(表1[${a.replace(/[[\]#]/g, "'$&")}])`), t); assert.ok(t.includes(`SUM(表1[${b}])`), t); assert.ok(!/山田|佐藤/.test(t));
});

const xfile = async (name, rows) => ({ name, data: await xlsx(PZ, rows) });
const go3 = async a => { a.click('[data-a=go3]'); await wait(900); };
test('画面：見出しだけが変わったときは、見出しなどの件数を表示する。何も変わらないときの注意は残す', { skip }, async () => {
  const a = await open(); a.click('[data-a=go1]');
  await a.load([await xfile('当番.xlsx', [['日付', '山田 太郎', '佐藤 花子'], ['4/1', '早番', '遅番'], ['4/2', '遅番', '早番'], ['4/3', '休み', '早番']])]);
  a.click('[data-a=go2]'); await wait(300); assert.match(a.$('grid').textContent, /変更 0件（ほかに見出しなど 2件）/);
  await go3(a); const t = a.$('main').textContent;
  assert.match(t, /見出しなど 2 セル、データ行 0 セルを変更/); assert.ok(!/変更が0件です/.test(t));
  const b = await open(); b.click('[data-a=go1]');
  await b.load([await xfile('当番.xlsx', [['日付', '午前', '午後'], ['4/1', '早番', '遅番'], ['4/2', '遅番', '早番'], ['4/3', '休み', '早番']])]);
  b.click('[data-a=go2]'); await wait(300); await go3(b);
  assert.match(b.$('main').textContent, /0 セルを変更[\s\S]*変更が0件です/); assert.deepEqual([...a.errors, ...b.errors], []);
});
test('画面：短い氏名の残りは保存を止め、「このセルを確認」から直すと保存できる', { skip }, async () => {
  const a = await open(); a.click('[data-a=go1]');
  await a.load([await xfile('名簿.xlsx', [['氏名', '備考'], ['Alex', '済'], ['鈴木 花子', 'Alexの同僚'], ['中村 健一', '']])]);
  a.click('[data-a=go2]'); await wait(300);
  const fix = async (sel, v) => { a.click(sel); a.$('edited').value = v; a.click('[data-a=apply]'); await wait(400); };
  await fix('[data-idx="2,0"]', '仮名 一'); await go3(a);
  assert.match(a.$('main').textContent, /修正が必要/); assert.equal(a.$('save').disabled, true);
  a.click('[data-a=jump]'); await wait(300); await fix('[data-idx="3,1"]', '同僚'); await go3(a);
  assert.ok(!/修正が必要/.test(a.$('checks').textContent), a.$('checks').textContent);
  const out = await PZ.unzip(await a.confirmAndSave());
  for (const e of out) assert.ok(!PZ.dec(e.data).includes('Alex'), e.name);
  assert.deepEqual(a.errors, []);
});
