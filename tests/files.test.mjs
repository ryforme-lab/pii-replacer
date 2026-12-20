import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadPZ, seeded, fixture, textOf } from './load.mjs';

const PZ = loadPZ();
const REAL = ['山田太郎', '鈴木花子', '高橋一郎', '田中美咲', '伊藤健太', '渡辺恵子', '中村誠', '加藤陽子', '小林直樹'];
const noSpace = s => s.replace(/[ \u3000]/g, '');
const tmp = mkdtempSync(join(tmpdir(), 'pz-'));

// python3 と openpyxl / python-docx があれば、出来たファイルが開けるか確かめる
function pyCheck(script, file) {
  const probe = spawnSync('python3', ['-c', 'import openpyxl, docx'], { encoding: 'utf8' });
  if (probe.status !== 0) return null;
  const r = spawnSync('python3', ['-I', '-c', script, file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}
const PY_XLSX = `import sys, json, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
out = {ws.title: [[c if c is None or isinstance(c, (int, float, str)) else str(c) for c in r] for r in ws.iter_rows(values_only=True)] for ws in wb}
out['_creator'] = wb.properties.creator or ''
out['_comment'] = wb['名簿']['C3'].comment.text if wb['名簿']['C3'].comment else ''
out['_commentAuthor'] = wb['名簿']['C3'].comment.author if wb['名簿']['C3'].comment else ''
print(json.dumps(out, ensure_ascii=False))`;
const PY_DOCX = `import sys, json, docx
d = docx.Document(sys.argv[1])
print(json.dumps({'paras': [p.text for p in d.paragraphs], 'table': [[c.text for c in r.cells] for r in d.tables[0].rows], 'author': d.core_properties.author or ''}, ensure_ascii=False))`;

async function runXlsx(edit, seed = 5) {
  const entries = await PZ.unzip(fixture('sample_roster.xlsx'));
  const model = await PZ.loadXlsx(entries);
  if (edit) edit(model);
  const s = new PZ.Session(seeded(seed));
  PZ.collectXlsxNames(model, s);
  const out = await PZ.processXlsx(entries, model, s, { otherCells: true });
  const bytes = await PZ.zip(out.entries);
  return { model, s, out, bytes, back: await PZ.unzip(bytes), entries };
}
const col = (model, sheet, header) => model.sheets.find(x => x.name === sheet).columns.find(c => c.header === header);

test('Excel：見出し行・名前列・フリガナ・性別・姓名分割を見つける', async () => {
  const model = await PZ.loadXlsx(await PZ.unzip(fixture('sample_roster.xlsx')));
  const sh = model.sheets.find(x => x.name === '名簿');
  assert.equal(sh.headerRow, 2, 'タイトル行を飛ばして2行目を見出しにする');
  const roles = Object.fromEntries(sh.columns.map(c => [c.header, c.action + ':' + c.role]));
  assert.equal(roles['氏名'], 'fake:full');
  assert.equal(roles['フリガナ'], 'fake:kanaFull');
  assert.equal(roles['性別'], 'keep:gender');
  for (const h of ['No', '所属', '役職', '内線', '備考']) assert.equal(roles[h].split(':')[0], 'keep', h);
  const t = Object.fromEntries(model.sheets.find(x => x.name === '研修').columns.map(c => [c.header, c.role]));
  assert.deepEqual([t['姓'], t['名'], t['セイ'], t['メイ'], t['講師']], ['sei', 'mei', 'kanaSei', 'kanaMei', 'full']);
});

test('Excel：偽名化しても元の名前が残らず、書式（空白・カナ・数式）が保たれる', async () => {
  const { s, back, bytes } = await runXlsx();
  assert.equal(PZ.leakScan(back, s).length, 0, JSON.stringify(PZ.leakScan(back, s)));
  const all = noSpace(textOf(PZ, back).replace(/<[^>]+>/g, ''));
  for (const n of REAL) assert.ok(!all.includes(n), `${n} が残っている`);
  const f = join(tmp, 'out.xlsx'); writeFileSync(f, bytes);
  const r = pyCheck(PY_XLSX, f);
  if (!r) return;
  const rows = r['名簿'];
  const fake1 = s.persons.get('山田太郎'), fake2 = s.persons.get('鈴木花子'), fake3 = s.persons.get('高橋一郎');
  assert.equal(rows[2][2], `${fake1.sei} ${fake1.mei}`, '半角空白を保つ');
  assert.equal(rows[3][2], `${fake2.sei}\u3000${fake2.mei}`, '全角空白を保つ');
  assert.equal(rows[4][2], `${fake3.sei}${fake3.mei}`, '空白なしを保つ');
  assert.match(rows[2][3], /^[ァ-ヺー]+ [ァ-ヺー]+$/, 'フリガナはカタカナ・半角空白');
  assert.match(rows[3][3], /^[ァ-ヺー]+\u3000[ァ-ヺー]+$/);
  assert.ok(PZ.MALE.some(x => x.k === fake1.mei) && PZ.FEMALE.some(x => x.k === fake2.mei), '性別の列に合わせる');
  assert.equal(rows[2][7], `${fake2.sei} ${fake2.mei}さんと同じ班`, '備考の中の名前も同じ偽名');
  assert.equal(rows[3][7], `${fake1.sei}課長の補佐`, '名字だけも同じ偽の姓');
  assert.equal(rows[7][7], '青葉市在住', '名前でない文は変えない');
  const t = r['研修'];
  assert.deepEqual([t[1][0], t[1][1]], [fake1.sei, fake1.mei], '姓・名の列も同じ人は同じ偽名');
  assert.match(t[1][2], /^[ｦ-ﾟ]+$/, '半角カナのセイ');
  assert.equal(r['集計'][1][1], '=COUNTA(研修!A2:A10)', '数式は残す');
  assert.equal(r._creator, '', '作成者を消す');
  assert.equal(r._commentAuthor, '作成者');
  assert.ok(!noSpace(r._comment).includes('山田太郎') && !noSpace(r._comment).includes('伊藤健太'), 'コメントの名前も置き換える');
});

test('Excel：共有文字列に元の名前を残さない', async () => {
  const { back } = await runXlsx();
  const ss = back.find(e => e.name === 'xl/sharedStrings.xml');
  if (!ss) return;
  const t = noSpace(PZ.dec(ss.data));
  for (const n of REAL) assert.ok(!t.includes(n), n);
});

test('Excel：シャッフル（グループ）と消す', async () => {
  const { bytes, s, model } = await runXlsx(m => {
    for (const h of ['所属', '役職']) Object.assign(col(m, '名簿', h), { action: 'shuffle', group: 'A' });
    Object.assign(col(m, '名簿', '内線'), { action: 'clear' });
  }, 11);
  const f = join(tmp, 'shuffle.xlsx'); writeFileSync(f, bytes);
  const r = pyCheck(PY_XLSX, f);
  void s; void model;
  if (!r) return;
  const rows = r['名簿'].slice(2);
  const orig = [['総務課', '課長'], ['総務課', '係長'], ['企画課', '担当'], ['企画課', '主任'], ['情報課', 'スタッフ'], ['情報課', 'リーダー']];
  const got = rows.map(x => [x[1], x[5]]);
  assert.deepEqual(got.map(String).sort(), orig.map(String).sort(), 'グループの列は組のまま入れ替わる');
  assert.notDeepEqual(got, orig, '並びが変わる');
  assert.ok(rows.every(x => x[6] === null), '内線は空になる');
  assert.deepEqual(rows.map(x => x[0]), [1, 2, 3, 4, 5, 6], 'ほかの列はそのまま');
});

test('Word：候補（分かれた文字・手がかり・辞書）を見つけ、全部の場所で置き換える', async () => {
  const entries = await PZ.unzip(fixture('sample_report.docx'));
  const model = PZ.loadDocx(entries);
  const s = new PZ.Session(seeded(9));
  const xm = await PZ.loadXlsx(await PZ.unzip(fixture('sample_roster.xlsx')));
  PZ.collectXlsxNames(xm, s);
  const text = PZ.docxPlainText(model);
  assert.ok(text.includes('山田太郎'), '文字飾りで分かれた名前もつなげて読む');
  const g = PZ.groupCandidates(PZ.findCandidates(text, s));
  const keys = g.map(x => x.key);
  for (const k of ['山田太郎', '森本由紀', '田中美咲']) assert.ok(keys.includes(k), k);
  assert.ok(!keys.includes('中山道'));
  for (const x of g) if (x.mei) s.addKnown(x);
  const out = PZ.convertWord(entries, s, { surnames: true, honorOnly: false });
  assert.ok(out.count >= 10, String(out.count));
  const back = await PZ.unzip(await PZ.zip(out.entries));
  assert.equal(PZ.leakScan(back, s).length, 0, JSON.stringify(PZ.leakScan(back, s)));
  const plain = noSpace(PZ.docxPlainText(PZ.loadDocx(back)));
  for (const n of ['山田太郎', '森本由紀', '田中美咲', '小林直樹', '鈴木花子']) assert.ok(!plain.includes(n), n);
  assert.ok(plain.includes('中山道'), '地名はそのまま');
  const all = textOf(PZ, back);
  assert.ok(!/w:author="(?!作成者)/.test(all), 'コメントの作成者名を消す');
  const f = join(tmp, 'out.docx'); writeFileSync(f, await PZ.zip(out.entries));
  const r = pyCheck(PY_DOCX, f);
  if (!r) return;
  assert.equal(r.author, '');
  const fk = s.persons.get('森本由紀');
  assert.ok(r.paras.some(p => p.includes(`${fk.sei} ${fk.mei}様`)), '空白と敬称を保つ');
  const a = s.persons.get('伊藤健太'), b = s.persons.get('小林直樹');
  assert.equal(r.table[1][1], `${a.sei} ${a.mei}`, '表の中も置き換える（空白あり）');
  assert.equal(r.table[2][1], `${b.sei}${b.mei}`, '表の中も置き換える（空白なし）');
});

test('壊れたファイル・違う形式はわかりやすいエラーにする', async () => {
  await assert.rejects(PZ.unzip(PZ.enc('これはzipではありません')), /zip/);
  const docEntries = await PZ.unzip(fixture('sample_report.docx'));
  await assert.rejects(PZ.loadXlsx(docEntries), /Excel/);
  const xEntries = await PZ.unzip(fixture('sample_roster.xlsx'));
  assert.throws(() => PZ.loadDocx(xEntries), /Word/);
});
