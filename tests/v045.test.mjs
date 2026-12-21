// v0.4.5 の回帰テスト：番号の列の短い番号（4〜5文字）がほかの場所に残っていないかの確認、
// 手順3の「確認する」ボタンにシート名・ファイル名の電話番号などを出さないこと、
// 「修正が必要」が残るファイルの保存の扱い、ダミーの番号が元の番号と重ならないこと、
// 画面に出す名前の判定が呼び出しのあとに値を残さないこと、ヘッダーの書式の位置、細かな表示と開発用ファイルを、
// 架空の値だけで確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadPZ, seeded, root, PYTHON, PY_ENV } from './load.mjs';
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

// ---------- 短い番号 ----------
test('番号の列の5桁の番号がほかのセルに残っていれば「確認が必要」として知らせ、値は出さない', async () => {
  const head = ['氏名', '社員番号', '備考'], rows = [['山田 太郎', '48261', '控え48261'], ['鈴木 花子', '77345', '']];
  const r = await convert(book({ sheets: [{ name: '一覧', rows: [head, ...rows] }] }));
  const h = r.hits.filter(x => x.cell === 'C2');
  assert.equal(h.length, 1, JSON.stringify(r.hits));
  assert.equal(h[0].kind, 'id'); assert.equal(h[0].soft, true);
  assert.ok(!h[0].where.includes('48261'));
  assert.ok(!r.hits.some(x => /^B/.test(x.cell)), '列で置き換えた番号は残らない');
  assert.ok(!r.text.includes('>48261<'), '番号の列は置き換わる');
});

test('短い番号：数字の並びの一部（123482610 など）では知らせない。6桁の番号は今までどおり「修正が必要」', async () => {
  const r = await convert(book({ sheets: [{ name: '一覧', rows: [['氏名', '社員番号', '備考'], ['山田 太郎', '48261', '口座123482610'], ['鈴木 花子', '77345', '']] }] }));
  assert.ok(!r.hits.some(x => x.cell === 'C2' && x.soft), JSON.stringify(r.hits));
  const r6 = await convert(book({ sheets: [{ name: '一覧', rows: [['氏名', '社員番号', '備考'], ['山田 太郎', '482613', '控え482613'], ['鈴木 花子', '773451', '']] }] }));
  const h6 = r6.hits.filter(x => x.cell === 'C2');
  assert.equal(h6.length, 1); assert.ok(!h6[0].soft, '6桁は確認ではなく修正');
});

test('短い番号を「消す」にしても、ほかのセルに残っていれば知らせる', async () => {
  const entries = book({ sheets: [{ name: '一覧', rows: [['氏名', '社員番号', '備考'], ['山田 太郎', 'A4821', 'A4821 の控え'], ['鈴木 花子', 'A7734', '']] }] });
  const model = await PZ.loadXlsx(entries);
  PZ.applyPreset(model, 'all');
  for (const c of model.sheets[0].columns) if (c.role === 'id') c.action = 'clear';
  const s = new PZ.Session(seeded(5));
  PZ.collectXlsxNames(model, s, { textNames: true }); PZ.reserveOriginals(model, s);
  const out = await PZ.processXlsx(entries, model, s, { kinds: PZ.textKindsFor('all'), honorOnly: true, otherCells: true, today: new Date(2025, 0, 1) });
  const hits = PZ.leakScan(await PZ.unzip(await PZ.zip(out.entries)), s, null, { model });
  assert.ok(hits.some(x => x.cell === 'C2' && x.kind === 'id'), JSON.stringify(hits));
});

// ---------- ダミーの番号 ----------
test('ダミーの番号：決まった形にできない番号でも、元の番号（ID00001 など）と同じダミーにしない', () => {
  const s = new PZ.Session(seeded(2));
  for (const v of ['ABCD1234', 'ID00001', '00002']) s.reserve(v);
  const d = s.dummyId('ABCD1234');
  assert.notEqual(d, 'ID00001'); assert.notEqual(d, 'ID00002', '数字の部分が元の番号と同じものも使わない');
  const d2 = s.dummyId('XYZW9999');
  assert.notEqual(d2, d, '同じダミーを二度使わない');
});

// ---------- 画面に出す名前の判定 ----------
test('画面に出す名前の判定：呼び出しのあとに見つけた値を残さない', () => {
  assert.equal(PZ.riskyText('連絡' + TEL1), true);
  assert.equal(PZ.riskyText('控え 0000-1111'), false, '前の呼び出しで見つけた番号を覚えていない');
  for (let i = 0; i < 200; i++) PZ.riskyText(`連絡090-0000-${String(i).padStart(4, '0')}`);
  assert.equal(PZ.riskyText('控え 0000-0150'), false);
  const s = new PZ.Session(seeded(1)); s.noteShortId('48261');
  assert.equal(PZ.riskyText('名簿48261', s), true, '短い番号はその回の対応表で見る');
  assert.equal(PZ.riskyText('名簿48261'), false);
});

// ---------- ヘッダー ----------
test('ヘッダー：書式の記号（&B など）を元と同じ文字の位置に残す', async () => {
  const extra = `<headerFooter><oddHeader>&amp;L電話 090-0000-&amp;B1111&amp;B&amp;C架空の名簿</oddHeader></headerFooter>`;
  const r = await convert(book({ sheets: [{ name: '名簿', rows: [HEAD, ...ROWS], extra }] }));
  const hf = unesc(r.part('xl/worksheets/sheet1.xml').match(/<oddHeader>(.*)<\/oddHeader>/)[1]);
  const m = hf.match(/^&L(.*)&B(.*)&B&C架空の名簿$/);
  assert.ok(m, hf);
  assert.equal(m[1].length, '電話 090-0000-'.length, '&B の前の文字数が変わらない');
  assert.equal(m[2].length, 4);
  noSecrets(hf.replace(/&[LCRB]/g, ''));
});

// ---------- 画面 ----------
const PIN = { name: '一覧', rows: [['氏名', '暗証番号', '備考'], ['山田 太郎', '4826', '控え4826'], ['鈴木 花子', '7733', '']] };
const OK = { name: '一覧', rows: [['氏名', '所属'], ['高橋 一郎', '総務課']] };
async function toStep3(ui, files) {
  await ui.load(files); ui.click('[data-a=go2]'); await wait(1500);
  ui.click('[data-a=go3]'); await wait(2500);
}
const tick = (ui, el) => { el.checked = true; ui.change(el); };

test('手順3：「確認する」のボタンに、シート名やファイル名に入った電話番号を出さない', { skip }, async () => {
  const sheet = { name: '連絡_' + TEL1, rows: [['氏名', 'フリガナ'], ['カナダ ミライ', 'カナダ ミライ'], ['☆架空☆（代理）', 'カクウ']] };
  const ui = await open();
  await toStep3(ui, [{ name: `連絡${TEL2}.xlsx`, data: await PZ.zip(book({ sheets: [sheet] })) }, { name: '架空.xlsx', data: await PZ.zip(book({ sheets: [OK] })) }]);
  const main = ui.d.querySelector('main').textContent;
  for (const v of [TEL1, '0000-1111']) assert.ok(!main.includes(v), v + ' が画面に出ている');
  const btns = [...ui.d.querySelectorAll('[data-a=resolve]')].map(b => b.textContent);
  assert.equal(btns.length, 1, '置き換えられなかったセルがある');
  assert.match(btns[0], /1件目のファイル の 1枚目のシート/);
  assert.ok(!btns[0].includes('0000-2222'));
  assert.deepEqual(ui.errors, []);
});

test('「修正が必要」が残るファイルは、確認用として保存する欄にチェックするまで保存できず、名前の先頭に「要修正_」が付く', { skip }, async () => {
  const ui = await open();
  await toStep3(ui, [{ name: '架空.xlsx', data: await PZ.zip(book({ sheets: [PIN] })) }]);
  const main = ui.d.querySelector('main').textContent;
  assert.match(main, /修正が必要/);
  assert.ok(!main.includes('4826'), '値は出さない');
  tick(ui, ui.$('confirmed')); await wait(100);
  assert.equal(ui.$('save').disabled, true, '確認欄だけでは保存できない');
  ui.click('#save'); await wait(300);
  assert.equal(ui.downloads.length, 0);
  const ack = ui.d.querySelector('[data-ack="0"]'); assert.ok(ack, '確認用として保存する欄がある');
  tick(ui, ack); await wait(100);
  assert.equal(ui.$('save').disabled, false);
  ui.click('#save'); await wait(800);
  assert.equal(ui.downloads.length, 1);
  assert.match(ui.downloads[0].name, /^要修正_/);
  assert.deepEqual(ui.errors, []);
});

test('まとめて保存（zip）：「修正が必要」が残るファイルは含めず、確認用として保存する欄にチェックすると「要修正_」を付けて含める', { skip }, async () => {
  const ui = await open();
  await toStep3(ui, [{ name: '架空A.xlsx', data: await PZ.zip(book({ sheets: [PIN] })) }, { name: '架空B.xlsx', data: await PZ.zip(book({ sheets: [OK] })) }]);
  tick(ui, ui.$('confirmed')); await wait(100);
  assert.equal(ui.$('save0').disabled, true); assert.equal(ui.$('save1').disabled, false);
  assert.match(ui.$('saveHint').textContent, /まとめて保存に含めません/);
  ui.click('#save'); await wait(1000);
  let names = (await PZ.unzip(await ui.saved())).map(e => e.name);
  assert.equal(names.length, 1, names.join(','));
  assert.ok(!names.some(n => /^要修正_/.test(n)), names.join(','));
  tick(ui, ui.d.querySelector('[data-ack="0"]')); await wait(100);
  ui.click('#save'); await wait(1000);
  names = (await PZ.unzip(await ui.saved())).map(e => e.name);
  assert.equal(names.length, 2, names.join(','));
  assert.equal(names.filter(n => /^要修正_/.test(n)).length, 1, names.join(','));
  assert.deepEqual(ui.errors, []);
});

test('手順3：短い番号が残っているときは「確認が必要」で、保存は止めない', { skip }, async () => {
  const ui = await open();
  await toStep3(ui, [{ name: '架空.xlsx', data: await PZ.zip(book({ sheets: [{ name: '一覧', rows: [['氏名', '社員番号', '備考'], ['山田 太郎', '48261', '控え48261'], ['鈴木 花子', '77345', '']] }] })) }]);
  const main = ui.d.querySelector('main').textContent;
  assert.match(main, /確認が必要/); assert.ok(!/修正が必要/.test(main), main);
  assert.ok(!main.includes('48261'));
  tick(ui, ui.$('confirmed')); await wait(100);
  assert.equal(ui.$('save').disabled, false);
  assert.deepEqual(ui.errors, []);
});

// ---------- 表示と開発用ファイル ----------
test('保存ボタンの横の説明と、低い画面で操作の行を画面の下に留める指定', () => {
  const ui = readFileSync(join(root, 'src', 'ui.js'), 'utf8'), css = readFileSync(join(root, 'src', 'app.css'), 'utf8');
  assert.ok(ui.includes('保存するには内容の確認が必要です。'), 'v0.4.6 から、確認欄へ移動するボタンを添えた案内にした');
  assert.ok(!ui.includes('下の確認欄'));
  assert.match(css, /@media\(max-width:950px\),\(max-height:760px\)/);
});

test('開発用ファイル：テスト用の csv・tsv は改行を変えない。Python は Windows でも呼べる。市外局番のある架空の番号を使わない', () => {
  const ga = readFileSync(join(root, '.gitattributes'), 'utf8');
  assert.match(ga, /tests\/fixtures\/\*\.csv -text/); assert.match(ga, /tests\/fixtures\/\*\.tsv -text/);
  assert.ok(PYTHON === null || typeof PYTHON === 'string'); assert.equal(PY_ENV.PYTHONUTF8, '1');
  assert.match(readFileSync(join(root, 'tests', 'load.mjs'), 'utf8'), /'python3', 'python'/, 'python3 がなければ python を使う');
  assert.ok(!readFileSync(join(root, 'tests', 'make_fixtures.py'), 'utf8').includes('0455550001'));
  assert.ok(existsSync(join(root, 'tests', 'fixtures', 'sample_sjis.csv')));
});
