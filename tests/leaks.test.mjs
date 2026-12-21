// 「置き換えたはずの元の値が残っている」の原因になりやすい場所（数式の控え・フィルター・入力規則・条件付き書式・
// シート名・名前の定義・グラフ・ピボットの控え・コメント）を架空のブックで再現し、置き換え漏れがないことと、
// 残ったときに場所が分かることを確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';

const PZ = loadPZ();
const unesc = t => t.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, e) => e === 'amp' ? '&' : e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'" : String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
const NAMES = ['山田 太郎', '鈴木 花子', '高橋 一郎', '田中 美咲'];
const BOSS = ['鈴木 花子', '高橋 一郎', '田中 美咲', '山田 太郎'];

function book() {
  // 共有文字列：0..3 名前、4..7 担当者（同じ名前を別の番号でも持つ）、8.. 見出し
  const sst = [...NAMES, ...BOSS, '氏名', '担当者', '表示名', '電話'];
  const si = sst.map(t => `<si><t>${t}</t></si>`).join('');
  const rows = [`<row r="1"><c r="A1" t="s"><v>8</v></c><c r="B1" t="s"><v>9</v></c><c r="C1" t="s"><v>10</v></c><c r="D1" t="s"><v>11</v></c></row>`];
  NAMES.forEach((n, i) => {
    const r = i + 2;
    rows.push(`<row r="${r}"><c r="A${r}" t="s"><v>${i}</v></c><c r="B${r}" t="s"><v>${i + 4}</v></c><c r="C${r}" t="str"><f>A${r}&amp;"さん"</f><v>${n}さん</v></c><c r="D${r}"><v>45555010${i}</v></c></row>`);
  });
  rows.push(`<row r="7"><c r="A7"><f>COUNTIF(A2:A5,"山田 太郎")+'山田 太郎さん分'!B2</f><v>2</v></c></row>`);
  const sheet1 = `${X}<worksheet xmlns="${NS}" xmlns:r="${R}"><sheetData>${rows.join('')}</sheetData>`
    + `<autoFilter ref="A1:D5"><filterColumn colId="0"><filters><filter val="山田 太郎"/><filter val="鈴木 花子"/></filters></filterColumn></autoFilter>`
    + `<conditionalFormatting sqref="A2:D5"><cfRule type="expression" priority="1"><formula>$A2="高橋 一郎"</formula></cfRule></conditionalFormatting>`
    + `<dataValidations count="1"><dataValidation type="list" sqref="B2:B5" prompt="田中 美咲さんに確認"><formula1>"山田 太郎,鈴木 花子"</formula1></dataValidation></dataValidations>`
    + `<headerFooter><oddFooter>&amp;L作成：田中 美咲</oddFooter></headerFooter></worksheet>`;
  const sheet2 = `${X}<worksheet xmlns="${NS}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>日付</t></is></c><c r="B1" t="inlineStr"><is><t>件数</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>4月</t></is></c><c r="B2"><v>1</v></c></row></sheetData></worksheet>`;
  const wb = `${X}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="名簿" sheetId="1" r:id="rId1"/><sheet name="山田 太郎さん分" sheetId="2" r:id="rId2"/></sheets>`
    + `<definedNames><definedName name="責任者">"鈴木 花子"</definedName><definedName name="件数">'山田 太郎さん分'!$B$2</definedName></definedNames></workbook>`;
  const wbRels = `${X}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${R}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`;
  const s1Rels = `${X}<Relationships xmlns="${PR}"><Relationship Id="rIdC" Type="${R}/comments" Target="../comments1.xml"/></Relationships>`;
  const comments = `${X}<comments xmlns="${NS}"><authors><author>架空 作成者</author></authors><commentList><comment ref="A3" authorId="0"><text><t>高橋 一郎さんに確認</t></text></comment></commentList></comments>`;
  const chart = `${X}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>山田 太郎さんの件数</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:barChart><c:ser><c:cat><c:strRef><c:f>名簿!$A$2:$A$3</c:f><c:strCache><c:pt idx="0"><c:v>山田 太郎</c:v></c:pt><c:pt idx="1"><c:v>鈴木 花子</c:v></c:pt></c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>'山田 太郎さん分'!$B$2</c:f></c:numRef></c:val></c:ser></c:barChart></c:plotArea></c:chart></c:chartSpace>`;
  const pivot = `${X}<pivotCacheDefinition xmlns="${NS}"><cacheSource type="worksheet"><worksheetSource ref="A1:D5" sheet="名簿"/></cacheSource><cacheFields count="1"><cacheField name="氏名"><sharedItems count="2"><s v="山田 太郎"/><s v="鈴木 花子"/></sharedItems></cacheField></cacheFields></pivotCacheDefinition>`;
  const records = `${X}<pivotCacheRecords xmlns="${NS}"><r><s v="高橋 一郎"/></r></pivotCacheRecords>`;
  return [
    ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', wbRels], ['xl/sharedStrings.xml', `${X}<sst xmlns="${NS}" count="${sst.length}" uniqueCount="${sst.length}">${si}</sst>`],
    ['xl/worksheets/sheet1.xml', sheet1], ['xl/worksheets/sheet2.xml', sheet2], ['xl/worksheets/_rels/sheet1.xml.rels', s1Rels],
    ['xl/comments1.xml', comments], ['xl/charts/chart1.xml', chart],
    ['xl/pivotCache/pivotCacheDefinition1.xml', pivot], ['xl/pivotCache/pivotCacheRecords1.xml', records],
  ].map(([name, t]) => ({ name, data: PZ.enc(t) }));
}

async function convert(edit, preset = 'names') {
  const entries = book();
  const model = await PZ.loadXlsx(entries);
  PZ.applyPreset(model, preset);
  if (edit) edit(model);
  const s = new PZ.Session(seeded(11));
  PZ.collectXlsxNames(model, s, { textNames: true });
  const out = await PZ.processXlsx(entries, model, s, { kinds: PZ.textKindsFor(preset), honorOnly: true, otherCells: true, today: new Date(2025, 0, 1) });
  const text = out.entries.filter(e => /\.xml$/.test(e.name)).map(e => unesc(PZ.dec(e.data))).join('\n');
  return { entries, model, s, out, text, part: n => PZ.dec(out.entries.find(e => e.name === n).data) };
}

test('数式の控え・フィルター・入力規則・条件付き書式・シート名・名前の定義・グラフ・ピボットの控えにも名前が残らない', async () => {
  const r = await convert();
  const hits = PZ.leakScan(r.out.entries, r.s, null, { model: r.model });
  assert.equal(hits.length, 0, hits.map(h => h.where + ' ' + h.name).join('、'));
  for (const n of NAMES) for (const v of [n, n.replace(' ', '')]) assert.ok(!r.text.includes(v), v + ' が残らない');
});

test('シート名を変えたら、数式・名前の定義・グラフの参照も同じ名前に直す', async () => {
  const r = await convert();
  const wb = unesc(r.part('xl/workbook.xml'));
  const name = /<sheet name="([^"]+)" sheetId="2"/.exec(wb)[1];
  assert.notEqual(name, '山田 太郎さん分');
  assert.match(name, /さん分$/, '名前の部分だけ変える');
  assert.ok(wb.includes(`'${name}'!$B$2`), '名前の定義の参照');
  const s1 = unesc(r.part('xl/worksheets/sheet1.xml'));
  assert.ok(s1.includes(`'${name}'!B2`), 'セルの数式の参照');
  assert.match(s1, /COUNTIF\(A2:A5,"[^"]+"\)/, '数式の中の文字列も置き換える');
  assert.ok(unesc(r.part('xl/charts/chart1.xml')).includes(`'${name}'!$B$2`), 'グラフの参照');
  assert.match(r.part('xl/pivotCache/pivotCacheDefinition1.xml'), /refreshOnLoad="1"/, 'ピボットは開いたときに作り直す');
  // 計算結果の控え（C列）は、置き換えた名前に合わせる
  const model2 = await PZ.loadXlsx(r.out.entries);
  const sh = model2.sheets[0], row2 = sh.rows.find(x => x.r === 2);
  const a2 = PZ.cellText(row2.cells.find(c => c.col === 1), model2.shared), c2 = PZ.cellText(row2.cells.find(c => c.col === 3), model2.shared);
  assert.equal(c2, a2 + 'さん');
});

test('残っているときは、シート名とセル、列名、「そのまま」にした列かどうかが分かる', async () => {
  const r = await convert(model => { model.sheets[0].columns.find(c => c.header === '担当者').action = 'keep'; });
  const hits = PZ.leakScan(r.out.entries, r.s, null, { model: r.model });
  assert.ok(hits.length > 0, '「そのまま」の列に名前が残る');
  const b2 = hits.find(h => h.cell === 'B2');
  assert.ok(b2, JSON.stringify(hits));
  assert.equal(b2.where, '「名簿」シート B2（担当者・そのままにした列）');
  assert.equal(b2.kept, true);
  assert.equal(b2.name, '鈴木 花子');
  assert.ok(hits.every(h => h.kept), '残るのは「そのまま」にした列だけ：' + hits.map(h => h.where).join('、'));
});

test('元のファイルを調べると、場所ごとに分かれて見つかる（場所の名前の確認）', async () => {
  const entries = book(), model = await PZ.loadXlsx(entries);
  PZ.applyPreset(model, 'names');
  const s = new PZ.Session(seeded(3));
  PZ.collectXlsxNames(model, s, { textNames: true });
  const where = new Set(PZ.leakScan(entries, s, null, { model }).map(h => h.where));
  for (const w of ['2枚目のシートの名前', '「名簿」シート A2（氏名）', '「名簿」シート B2（担当者）', '「名簿」シート C2（表示名）', '「名簿」シート A7（氏名）',
    '「名簿」シート A3 のコメント', '「名簿」シートのフィルターの条件', '「名簿」シートの入力規則（ドロップダウンのリストなど）', '「名簿」シートの条件付き書式',
    '「名簿」シートのヘッダー・フッター', '名前の定義（1件目）', '名前の定義（2件目）', 'グラフ', 'ピボットテーブルの控え']) assert.ok(where.has(w), w + '：' + [...where].join('、'));
});

test('電話などは値を返さず、種類だけ返す', async () => {
  const s = new PZ.Session(seeded(1));
  s.noteRemoved('090-0555-0199', 'phone');
  const sheet = `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>連絡先 090-0555-0199</t></is></c></row></sheetData></worksheet>`;
  const hits = PZ.leakScan([{ name: 'xl/workbook.xml', data: PZ.enc('<workbook><sheets><sheet name="連絡" r:id="rId1"/></sheets></workbook>') },
    { name: 'xl/_rels/workbook.xml.rels', data: PZ.enc('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>') },
    { name: 'xl/worksheets/sheet1.xml', data: PZ.enc(sheet) }], s);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].kind, 'phone');
  assert.equal(hits[0].name, '');
  assert.equal(hits[0].where, '「連絡」シート A1');
});

test('Word：本文に貼ったグラフの文字の控えも置き換える', async () => {
  const { docx, run } = await import('./officegen.mjs');
  const base = await PZ.unzip(new Uint8Array(await new Response(await docx(PZ, [run('出席者：山田 太郎')])).arrayBuffer()));
  base.push({ name: 'word/charts/chart1.xml', data: PZ.enc('<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:strCache><c:pt idx="0"><c:v>山田 太郎</c:v></c:pt></c:strCache></c:chartSpace>') });
  const s = new PZ.Session(seeded(2));
  const out = PZ.convertWord(base, s, {});
  const chart = PZ.dec(out.entries.find(e => e.name === 'word/charts/chart1.xml').data);
  assert.ok(!chart.includes('山田'), chart);
  assert.equal(PZ.leakScan(out.entries, s).length, 0);
});
