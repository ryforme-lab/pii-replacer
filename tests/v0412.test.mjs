// v0.4.12：デスクトップ版 Excel で開いたときの「修復」、保存先フォルダの残り、番号の列のラベル、名前の列の件数、
// テーブルの見出しの色、低い画面の表示を直したことを確かめる。データはすべて架空
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPZ, seeded, root, jsdom } from './load.mjs';
import { xlsx, docx, run } from './officegen.mjs';
import { open, skip, wait } from './ui-helper.mjs';

const PZ = loadPZ();
const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const get = (es, n) => { const e = es.find(x => x.name === n); return e ? PZ.dec(e.data) : null; };
const set = (es, n, fn) => { const e = es.find(x => x.name === n); e.data = PZ.enc(fn(PZ.dec(e.data))); };
async function convert(entries, { preset = 'all', mark = false, tweak } = {}) {
  const model = await PZ.loadXlsx(entries), s = new PZ.Session(seeded(3)), kinds = PZ.textKindsFor(preset);
  PZ.applyPreset(model, preset); if (tweak) tweak(model);
  s.beginRun();
  PZ.collectXlsxNames(model, s, { textNames: kinds.name !== 'keep', entries });
  PZ.primeNames(s); PZ.reserveOriginals(model, s);
  const out = await PZ.processXlsx(entries, model, s, { kinds, honorOnly: true, otherCells: true, mark, today: new Date(2025, 0, 1) });
  const sheet = get(out.entries, model.sheets[0].path);
  const rows = PZ.parseSheet(sheet).map(r => r.cells.map(c => PZ.cellText(c, model.shared)));
  const hits = [...PZ.leakScan(out.entries, s, null, { model })];
  s.endRun();
  return { model, s, out, sheet, rows, hits, names: out.entries.map(e => e.name) };
}
// Excel が作るブックと同じように、計算の順番の控え（calcChain）と、保存先フォルダの記録を付ける
async function excelLike(rows) {
  const es = await PZ.unzip(await xlsx(PZ, rows));
  es.push({ name: 'xl/calcChain.xml', data: PZ.enc('<calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><c r="C3" i="1"/><c r="C2"/></calcChain>') });
  set(es, 'xl/_rels/workbook.xml.rels', x => x.replace('</Relationships>', `<Relationship Id="rId9" Type="${R}/calcChain" Target="calcChain.xml"/></Relationships>`));
  set(es, '[Content_Types].xml', x => x.replace('</Types>', '<Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/></Types>'));
  set(es, 'xl/workbook.xml', x => x.replace('<sheets>', '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="x15"><x15ac:absPath url="C:\\Users\\kakuu.taro\\Documents\\架空課\\" xmlns:x15ac="http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac"/></mc:Choice></mc:AlternateContent><sheets>'));
  return es;
}
const roster = [['姓', '名', '氏名'], ['山田', '太郎', { f: 'A2&" "&B2' }], ['鈴木', '花子', { f: 'A3&" "&B3' }]];
// 数式に計算結果（控え）を付ける
const withValue = (es, ref, f, v, str) => set(es, 'xl/worksheets/sheet1.xml', x => x.replace(new RegExp(`<c r="${ref}"[^>]*>.*?</c>`), `<c r="${ref}"${str ? ' t="str"' : ''}><f>${f}</f><v>${v}</v></c>`));

test('氏名の列が数式のブック：計算の順番の控え（calcChain）を外し、Excel の「修復」が出ないようにする', async () => {
  const es = await excelLike(roster);
  withValue(es, 'C2', 'A2&amp;" "&amp;B2', '山田 太郎', true); withValue(es, 'C3', 'A3&amp;" "&amp;B3', '鈴木 花子', true);
  const r = await convert(es);
  assert.ok(!/<f>/.test(r.sheet.match(/<c r="C2"[\s\S]*?<\/c>/)[0]), '氏名の数式は値に変わる');
  assert.ok(!r.names.includes('xl/calcChain.xml'), '部品を外す');
  assert.ok(!/calcChain/.test(get(r.out.entries, 'xl/_rels/workbook.xml.rels')), '関連付けを外す');
  assert.ok(!/calcChain/.test(get(r.out.entries, '[Content_Types].xml')), '部品の一覧から外す');
  assert.match(get(r.out.entries, 'xl/_rels/workbook.xml.rels'), /worksheets\/sheet1\.xml/, 'ほかの関連付けは残す');
  assert.match(get(r.out.entries, '[Content_Types].xml'), /\/xl\/workbook\.xml/);
  for (const e of r.out.entries) assert.ok(!/山田|鈴木|太郎|花子/.test(PZ.dec(e.data)), e.name);
  // 書き出したものを読み直せる
  const again = await PZ.unzip(await PZ.zip(r.out.entries));
  assert.equal(again.length, es.length - 1);
  assert.equal((await PZ.loadXlsx(again)).sheets.length, 1);
});
test('calcChain のないブックは部品の数を変えない', async () => {
  const es = await PZ.unzip(await xlsx(PZ, roster));
  const r = await convert(es);
  assert.equal(r.names.join('|'), es.map(e => e.name).join('|'));
});
test('最後に保存したフォルダ（ユーザー名を含むパス）をブックに残さない', async () => {
  const r = await convert(await excelLike(roster));
  const wb = get(r.out.entries, 'xl/workbook.xml');
  assert.ok(!/absPath|AlternateContent|kakuu\.taro|架空課|C:\\Users/.test(wb), wb);
  assert.match(wb, /<sheets><sheet name="名簿"/, 'ほかの中身は残す');
  for (const e of r.out.entries) assert.ok(!/kakuu\.taro|架空課/.test(PZ.dec(e.data)), e.name);
});
test('番号の列にある「合計」などのラベルはダミーの番号にしない。番号は今までどおり置き換える', async () => {
  const es = await PZ.unzip(await xlsx(PZ, [['社員番号', '氏名', '支給額'], ['A10001', '山田 太郎', 100], ['A10002', '鈴木 花子', 200], ['A10003', '佐藤 健一', 300], ['合計', '', 600], ['総務課の人数', '', 2], ['山田 太郎の分', '', 100]]));
  const r = await convert(es);
  const col = r.rows.map(x => x[0]);
  assert.equal(col[4] + '|' + col[5], '合計|総務課の人数');
  assert.ok(col[6].endsWith('の分') && !col[6].includes('山田'), 'ラベルの中の名前は置き換える：' + col[6]);
  for (const k of [1, 2, 3]) assert.ok(col[k] && !/^A1000\d$/.test(col[k]) && /\d/.test(col[k]), '番号は変える：' + col[k]);
  assert.ok(![...r.s.removed.keys()].some(v => /合計|人数/.test(v)), 'ラベルを「残り」として探さない');
  const idCol = r.model.sheets[0].columns[0];
  assert.equal(idCol.role, 'id');
  for (const v of ['合計', '総務課の人数', '－']) assert.equal(PZ.unchangedNeedsCheck(idCol, v, 5), false, v);
  for (const v of ['A10001', '１２３４', 'abc']) assert.equal(PZ.unchangedNeedsCheck(idCol, v, 5), true, v);
  assert.equal(r.hits.filter(h => !h.soft).length, 0);
  // 「空欄にする」の設定でもラベルは残す
  const c = await convert(es, { tweak: m => { m.sheets[0].columns[0].action = 'clear'; } });
  assert.equal(c.rows.map(x => x[0]).slice(1, 6).join('|'), '|||合計|総務課の人数');
});
test('名前の列にある件数の数式（数字だけの結果）は、そのまま残して「要確認」にしない', async () => {
  const es = await PZ.unzip(await xlsx(PZ, [['氏名', '所属'], ['山田 太郎', '総務課'], ['鈴木 花子', '営業課'], ['佐藤 健一', '総務課'], [3, '']]));
  withValue(es, 'A5', 'COUNTA(A2:A4)', 3);
  const r = await convert(es);
  assert.match(r.sheet, /<c r="A5"><f>COUNTA\(A2:A4\)<\/f><v>3<\/v><\/c>/, '数式も値もそのまま');
  const nameCol = r.model.sheets[0].columns[0];
  assert.equal(nameCol.role, 'full');
  for (const v of ['3', '12', '1,234', '１２', '45.5', '80%', '-3']) assert.equal(PZ.unchangedNeedsCheck(nameCol, v, 4), false, v);
  for (const v of ['サンプル・エミ', '3班 山本', 'A-12']) assert.equal(PZ.unchangedNeedsCheck(nameCol, v, 4), true, v);
});
test('色を付けるとき、テーブルの見出しのセルは文字を黒にする（白い文字のままだと読めない）。色を外すと元に戻る', async () => {
  const es = await PZ.unzip(await xlsx(PZ, [['月', '山田 太郎', '鈴木 花子'], ['4月', 1, 2], ['5月', 3, 4], ['山田 太郎さんの分', '', '']]));
  es.push({ name: 'xl/styles.xml', data: PZ.enc('<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><color theme="1"/><name val="游ゴシック"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>') });
  es.push({ name: 'xl/tables/table1.xml', data: PZ.enc('<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" name="T_当番" displayName="T_当番" ref="A1:C3"><autoFilter ref="A1:C3"/><tableColumns count="3"><tableColumn id="1" name="月"/><tableColumn id="2" name="山田 太郎"/><tableColumn id="3" name="鈴木 花子"/></tableColumns><tableStyleInfo name="TableStyleMedium2"/></table>') });
  set(es, 'xl/worksheets/_rels/sheet1.xml.rels', x => x.replace('</Relationships>', `<Relationship Id="rIdT" Type="${R}/table" Target="../tables/table1.xml"/></Relationships>`));
  set(es, 'xl/_rels/workbook.xml.rels', x => x.replace('</Relationships>', `<Relationship Id="rIdS" Type="${R}/styles" Target="styles.xml"/></Relationships>`));
  const src = es.map(e => ({ ...e }));
  const r = await convert(es, { mark: true, tweak: m => { for (const c of m.sheets[0].columns) c.action = 'keep'; } });
  const styles = get(r.out.entries, 'xl/styles.xml');
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)[1].match(/<xf\b[^>]*\/>/g);
  const fonts = /<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(styles)[1].match(/<font\b[^>]*>[\s\S]*?<\/font>/g);
  const xfOf = ref => xfs[+new RegExp(`<c r="${ref}"[^>]*\\ss="(\\d+)"`).exec(r.sheet)[1]];
  const fontOf = ref => fonts[+/fontId="(\d+)"/.exec(xfOf(ref))[1]];
  for (const ref of ['B1', 'C1']) {
    assert.match(xfOf(ref), /applyFill="1"/); assert.match(xfOf(ref), /applyFont="1"/);
    assert.match(fontOf(ref), /<color rgb="FF000000"\/>/, ref); assert.match(fontOf(ref), /<sz val="11"\/>/, '文字の大きさなどは元のまま');
  }
  assert.match(xfOf('A4'), /applyFill="1"/); assert.ok(!/applyFont/.test(xfOf('A4')), 'テーブルの見出し以外は文字の色を変えない');
  assert.match(styles, /<fonts count="2">/); assert.equal(fonts.length, 2);
  const plain = PZ.unmarkXlsx(r.out.entries, src, r.out.report);
  assert.equal(get(plain, 'xl/styles.xml'), get(src, 'xl/styles.xml'));
  assert.match(get(plain, 'xl/worksheets/sheet1.xml').match(/<c r="B1"[^>]*>/)[0], /\ss="0"/, '色を外すとスタイル番号も元に戻る');
});

test('配布 HTML：下に固定した帯に隠れない余白と、低い画面の詰め方が入っている', () => {
  const html = readFileSync(join(root, 'dist', 'pii-replacer.html'), 'utf8');
  assert.match(html, /html\{scroll-padding-bottom:calc\(var\(--foot\) \+ 28px\)\}/);
  assert.match(html, /@media \(max-height:720px\) and \(min-width:701px\)\{\.home\{padding-top:22px/);
});
const xfile = async (name, rows, fn) => { const es = await PZ.unzip(await xlsx(PZ, rows)); if (fn) fn(es); return { name, data: await PZ.zip(es) }; };
test('画面：番号の列のラベルと名前の列の件数は「要確認」にせず、そのまま保存できる', { skip }, async () => {
  const a = await open(); a.click('[data-a=go1]');
  await a.load([await xfile('名簿.xlsx', [['社員番号', '氏名', '所属'], ['A10001', '山田 太郎', '総務課'], ['A10002', '鈴木 花子', '営業課'], ['A10003', '佐藤 健一', '総務課'], ['合計', 3, '']], es => withValue(es, 'B5', 'COUNTA(B2:B4)', 3))]);
  a.click('[data-a=go2]'); await wait(400);
  assert.match(a.$('grid').textContent, /要確認 0件/);
  assert.equal(a.d.querySelectorAll('td.issue').length, 0);
  a.click('[data-a=go3]'); await wait(900);
  assert.equal(a.d.querySelectorAll('[data-a=resolve]').length, 0);
  const out = await PZ.unzip(await a.confirmAndSave());
  const sheet = get(out, 'xl/worksheets/sheet1.xml');
  assert.match(sheet, /<f>COUNTA\(B2:B4\)<\/f><v>3<\/v>/); assert.match(sheet, /合計/);
  assert.deepEqual(a.errors, []);
});
test('画面：元の値のまま「変更を反映」を押したら、ダイアログの中に理由を表示する', { skip }, async () => {
  const a = await open(); a.click('[data-a=go1]');
  await a.load([await xfile('名簿.xlsx', [['氏名', '所属'], ['山田 太郎', '総務課'], ['サンプル・エミ', '営業課'], ['佐藤 健一', '総務課']])]);
  a.click('[data-a=go2]'); await wait(400);
  assert.equal(a.d.querySelectorAll('td.issue').length, 1);
  a.click('td.issue [data-a=cell]');
  assert.equal(a.$('editErr').textContent, '');
  a.click('#dialog [data-a=apply]'); await wait(200);
  assert.equal(a.$('dialog').open, true, 'ダイアログは閉じない');
  assert.match(a.$('editErr').textContent, /元の値のままでは保存できません/);
  a.$('edited').value = '仮名 一'; a.$('edited').dispatchEvent(new a.w.Event('input', { bubbles: true }));
  assert.equal(a.$('editErr').textContent, '', '打ち直したら消す');
  a.click('#dialog [data-a=apply]'); await wait(400);
  assert.equal(a.d.querySelectorAll('td.issue').length, 0);
  assert.deepEqual(a.errors, []);
});

// ---------- Word：ファイルの場所（ユーザー名を含むフォルダのパス）を残さない ----------
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const HOME = 'C:\\Users\\kakuu.taro\\Documents\\架空課';
// Word が作る文書と同じように、設定の部品（settings.xml）とその関連付けを付ける
async function wordLike({ settings = '', settingsRels = '', docRels = '', paras = [run('報告者：山田 太郎')], extra = [] } = {}) {
  const es = await PZ.unzip(await docx(PZ, paras));
  es.push({ name: 'word/settings.xml', data: PZ.enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="${W}" xmlns:r="${R}"><w:zoom w:percent="100"/>${settings}<w:defaultTabStop w:val="840"/></w:settings>`) });
  es.push({ name: 'word/_rels/settings.xml.rels', data: PZ.enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${PR}">${settingsRels}</Relationships>`) });
  set(es, 'word/_rels/document.xml.rels', x => x.replace('</Relationships>', `<Relationship Id="rIdS" Type="${R}/settings" Target="settings.xml"/>${docRels}</Relationships>`));
  set(es, '[Content_Types].xml', x => x.replace('</Types>', '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>'));
  es.push(...extra);
  return es;
}
const noPath = out => { for (const e of out.entries) assert.ok(!/kakuu\.taro|架空課|C:\\|file:/.test(PZ.dec(e.data)), e.name + '：' + PZ.dec(e.data).slice(0, 300)); };
const xmlParser = new (new jsdom.JSDOM('').window.DOMParser)();
const wellFormed = out => { for (const e of out.entries) if (/\.(xml|rels)$/.test(e.name)) assert.equal(xmlParser.parseFromString(PZ.dec(e.data), 'application/xml').getElementsByTagName('parsererror').length, 0, e.name); };

test('Word：テンプレートの場所（attachedTemplate）を、設定と関連付けの両方から外す', async () => {
  const es = await wordLike({ settings: '<w:attachedTemplate r:id="rId1"/>', settingsRels: `<Relationship Id="rId1" Type="${R}/attachedTemplate" Target="file:///${HOME}\\架空テンプレート.dotx" TargetMode="External"/>` });
  const out = PZ.cleanOfficeParts(es);
  noPath(out); wellFormed(out);
  assert.ok(!/attachedTemplate/.test(get(out.entries, 'word/settings.xml') + get(out.entries, 'word/_rels/settings.xml.rels')));
  assert.match(get(out.entries, 'word/settings.xml'), /<w:zoom w:percent="100"\/><w:defaultTabStop w:val="840"\/>/, 'ほかの設定は残す');
  assert.equal(out.entries.length, es.length);
  assert.ok(out.notes.some(n => /ファイルの場所（フォルダのパス）の記録を 1 件削除/.test(n)), out.notes.join());
  assert.ok(!out.warnings.some(w => /外部ファイルやウェブへの参照|ファイルの場所/.test(w)), out.warnings.join());
});
test('Word：差し込み印刷のデータファイルの設定を外す（宛先の控えの部品も消す）', async () => {
  const es = await wordLike({
    settings: `<w:mailMerge><w:mainDocumentType w:val="formLetters"/><w:dataType w:val="textFile"/><w:query w:val="SELECT * FROM ${HOME}\\架空宛先.csv"/><w:dataSource r:id="rId1"/><w:odso><w:src r:id="rId2"/><w:recipientData r:id="rId3"/></w:odso></w:mailMerge>`,
    settingsRels: `<Relationship Id="rId1" Type="${R}/mailMergeSource" Target="file:///${HOME}\\架空宛先.csv" TargetMode="External"/><Relationship Id="rId2" Type="${R}/mailMergeSource" Target="file:///${HOME}\\架空宛先.csv" TargetMode="External"/><Relationship Id="rId3" Type="${R}/recipientData" Target="recipientData.xml"/>`,
    extra: [{ name: 'word/recipientData.xml', data: PZ.enc(`<w:recipients xmlns:w="${W}"><w:recipientData><w:uniqueTag w:val="山田 太郎"/></w:recipientData></w:recipients>`) }],
  });
  set(es, '[Content_Types].xml', x => x.replace('</Types>', '<Override PartName="/word/recipientData.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.mailMergeRecipientData+xml"/></Types>'));
  const out = PZ.cleanOfficeParts(es);
  noPath(out); wellFormed(out);
  assert.ok(!out.entries.some(e => /recipientData/.test(e.name)));
  for (const n of ['word/settings.xml', 'word/_rels/settings.xml.rels', '[Content_Types].xml']) assert.ok(!/mailMerge|recipientData/.test(get(out.entries, n)), n);
  assert.match(get(out.entries, 'word/settings.xml'), /<w:zoom w:percent="100"\/><w:defaultTabStop/);
  await PZ.loadDocx(await PZ.unzip(await PZ.zip(out.entries)));
});
test('Word：リンクした図はフォルダを消してファイル名だけにする。ウェブの図と文書内の部品はそのまま', async () => {
  const es = await wordLike({ docRels: `<Relationship Id="rId7" Type="${R}/image" Target="file:///${HOME}\\架空ロゴ.png" TargetMode="External"/><Relationship Id="rId8" Type="${R}/image" Target="https://example.invalid/logo.png" TargetMode="External"/><Relationship Id="rId9" Type="${R}/image" Target="\\\\kakuu-sv\\架空課\\図.png" TargetMode="External"/>` });
  const out = PZ.cleanOfficeParts(es), rels = get(out.entries, 'word/_rels/document.xml.rels');
  noPath(out); wellFormed(out);
  assert.match(rels, /Id="rId7" Type="[^"]*\/image" Target="架空ロゴ\.png" TargetMode="External"/);
  assert.match(rels, /Id="rId9" Type="[^"]*\/image" Target="図\.png" TargetMode="External"/); assert.ok(!/kakuu-sv/.test(rels));
  assert.match(rels, /Target="https:\/\/example\.invalid\/logo\.png"/); assert.match(rels, /Target="settings\.xml"/);
  assert.ok(out.warnings.some(w => /外部ファイルやウェブへの参照/.test(w)), '外部の図が残ることは今までどおり知らせる');
});
test('Word：場所が入った文書の変数（docVar）と、フィールドの式の中のフォルダを消す', async () => {
  const instr = t => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve">${t}</w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const dbl = HOME.replace(/\\/g, '\\\\');
  const es = await wordLike({
    settings: `<w:docVars><w:docVar w:name="保存先" w:val="${HOME}\\控え"/><w:docVar w:name="区分" w:val="社内"/></w:docVars>`,
    paras: [run('報告者：山田 太郎'), instr(` INCLUDEPICTURE "${dbl}\\\\架空 ロゴ.png" \\d `), instr(` INCLUDETEXT ${dbl}\\\\別紙.docx `), instr(' PAGE '), instr(' DATE \\@ "yyyy/M/d" '),
      `<w:fldSimple w:instr=" LINK Excel.Sheet.12 &quot;${dbl}\\\\架空集計.xlsx&quot; &quot;Sheet1!R1C1&quot; "><w:r><w:t>1</w:t></w:r></w:fldSimple>`],
  });
  const out = PZ.cleanOfficeParts(es), doc = get(out.entries, 'word/document.xml'), st = get(out.entries, 'word/settings.xml');
  noPath(out); wellFormed(out);
  assert.match(st, /<w:docVars><w:docVar w:name="区分" w:val="社内"\/><\/w:docVars>/, '場所の入っていない変数は残す');
  assert.ok(doc.includes('> INCLUDEPICTURE "架空 ロゴ.png" \\d <'), doc); assert.ok(doc.includes('> INCLUDETEXT 別紙.docx <'), doc);
  assert.ok(doc.includes('w:instr=" LINK Excel.Sheet.12 &quot;架空集計.xlsx&quot; &quot;Sheet1!R1C1&quot; "'), doc);
  assert.ok(doc.includes('> PAGE <') && doc.includes('> DATE \\@ "yyyy/M/d" <'), 'ほかのフィールドは変えない');
  // 変数が1つだけなら、入れ物ごと消す
  const one = PZ.cleanOfficeParts(await wordLike({ settings: `<w:docVars><w:docVar w:name="保存先" w:val="${HOME}\\控え"/></w:docVars>` }));
  assert.ok(!/docVar/.test(get(one.entries, 'word/settings.xml'))); noPath(one);
});
test('消しきれないフォルダのパス（本文に書かれたものなど）は「確認が必要」で知らせる。パスがなければ知らせない', async () => {
  const withPath = PZ.cleanOfficeParts(await wordLike({ paras: [run(`保存先は ${HOME}\\報告.docx です`)] }));
  assert.ok(withPath.warnings.some(w => /ファイルの場所/.test(w)), withPath.warnings.join());
  assert.match(get(withPath.entries, 'word/document.xml'), /kakuu\.taro/, '本文は書き換えない');
  const plain = PZ.cleanOfficeParts(await wordLike({ paras: [run('比率は 1:2 で、URL は https://example.invalid/a/b です。A:B\\C')] }));
  assert.ok(!plain.warnings.some(w => /ファイルの場所/.test(w)), plain.warnings.join());
  assert.equal(plain.notes.filter(n => /ファイルの場所/.test(n)).length, 0);
  const book = PZ.cleanOfficeParts(await PZ.unzip(await xlsx(PZ, roster)));
  assert.ok(!book.warnings.some(w => /ファイルの場所/.test(w)));
});