// v0.4.6 の回帰テスト：全角・半角の違う番号の確認、確認の場所の名前に番号を出さないこととシート名そのものの確認、
// ファイルの取り消しや列の変更のあとに前の値を残さないこと、保存するときの最終的な名前、まとめて保存の名前と注意、
// 確認欄へ移動するボタンを、架空の値だけで確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPZ, seeded, root } from './load.mjs';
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

const one = (name, rows) => book({ sheets: [{ name, rows }] });
const fixHit = (r, cell) => r.hits.filter(x => x.cell === cell);

// ---------- ① 全角・半角 ----------
test('暗証番号：列は半角、ほかのセルに全角で残っていれば「修正が必要」', async () => {
  const r = await convert(one('一覧', [['氏名', '暗証番号', '備考'], ['山田 太郎', '4826', '控え４８２６'], ['鈴木 花子', '7733', '']]));
  const h = fixHit(r, 'C2');
  assert.equal(h.length, 1, JSON.stringify(r.hits)); assert.ok(!h[0].soft, '修正が必要');
  assert.ok(!h[0].where.includes('4826') && !h[0].where.includes('４８２６'));
  assert.ok(r.text.includes('控え４８２６'), '保存する内容は書き換えない（知らせるだけ）');
});

test('暗証番号：列が全角でほかが半角、全角と半角が混ざった形、先頭が0の番号も見つける', async () => {
  for (const [pin, note] of [['４８２６', '控え4826'], ['4826', '控え４8２6'], ['0482', '控え０４８２']]) {
    const r = await convert(one('一覧', [['氏名', '暗証番号', '備考'], ['山田 太郎', pin, note], ['鈴木 花子', '7733', '']]));
    const h = fixHit(r, 'C2');
    assert.equal(h.length, 1, pin + ' / ' + note + ' ' + JSON.stringify(r.hits)); assert.ok(!h[0].soft);
  }
});

test('暗証番号：先頭の0は、置き換えたあとの番号でも残る（形を変えない）', async () => {
  const r = await convert(one('一覧', [['氏名', '暗証番号'], ['山田 太郎', '0482'], ['鈴木 花子', '0077']]));
  assert.ok(!r.text.includes('>0482<'));
  assert.ok(!r.hits.some(x => !x.soft), JSON.stringify(r.hits));
});

test('社員番号：4〜5桁は全角でも「確認が必要」、6桁以上は全角でも「修正が必要」', async () => {
  const r5 = await convert(one('一覧', [['氏名', '社員番号', '備考'], ['山田 太郎', '48261', '控え４８２６１'], ['鈴木 花子', '77345', '']]));
  const h5 = fixHit(r5, 'C2'); assert.equal(h5.length, 1, JSON.stringify(r5.hits)); assert.equal(h5[0].soft, true);
  const r6 = await convert(one('一覧', [['氏名', '社員番号', '備考'], ['山田 太郎', '４８２６１３', '控え482613'], ['鈴木 花子', '773451', '']]));
  const h6 = fixHit(r6, 'C2'); assert.equal(h6.length, 1, JSON.stringify(r6.hits)); assert.ok(!h6[0].soft);
});

test('長い数字の並びの一部（全角を含む）では知らせない', async () => {
  const r = await convert(one('一覧', [['氏名', '社員番号', '暗証番号', '備考'], ['山田 太郎', '48261', '4826', '口座１２３４８２６１０'], ['鈴木 花子', '77345', '7733', '']]));
  assert.equal(fixHit(r, 'D2').length, 0, JSON.stringify(r.hits));
});

test('番号でない値（英字を含む合言葉など）は、全角・半角をそろえずに今までどおり比べる', () => {
  const s = new PZ.Session(seeded(1)); s.noteRemoved('Ab12cd', 'password');
  assert.equal(PZ.riskyText('控えAb12cd', s), true);
  assert.equal(PZ.riskyText('控えＡｂ１２ｃｄ', s), false, '英字を含む値は形をそろえない');
  s.noteRemoved('4826', 'secret');
  assert.equal(PZ.riskyText('控え４８２６', s), true, '数字だけの値は全角・半角をそろえて比べる');
});

// ---------- ② 確認の場所の名前 ----------
test('シート名に番号の列の番号が英字と続いて入っていても、場所の名前に出さず、シート名そのものを知らせる', async () => {
  const r = await convert(book({ sheets: [{ name: 'ID48261', rows: [['氏名', '社員番号', '備考'], ['山田 太郎', '48261', '控え48261'], ['鈴木 花子', '77345', '']] }] }));
  for (const h of r.hits) assert.ok(!h.where.includes('48261'), h.where);
  const sh = r.hits.filter(h => h.area === 'シート名');
  assert.equal(sh.length, 1, JSON.stringify(r.hits));
  assert.match(sh[0].where, /^1枚目のシートの名前/);
  assert.ok(r.hits.some(h => h.cell === 'C2'), 'セルの確認とセルへの移動は今までどおり');
});

test('シート名に全角で番号が入っていても知らせる', async () => {
  const r = await convert(book({ sheets: [{ name: '控え４８２６１', rows: [['氏名', '社員番号'], ['山田 太郎', '48261'], ['鈴木 花子', '77345']] }] }));
  const sh = r.hits.filter(h => h.area === 'シート名');
  assert.equal(sh.length, 1, JSON.stringify(r.hits));
  assert.ok(!sh[0].where.includes('４８２６１'));
});

// ---------- ③ 前の値を残さない ----------
test('対応表：今回の処理で使わなかった偽名・ダミー・記号は捨て、記号の番号は重ならない', () => {
  const s = new PZ.Session(seeded(3));
  s.beginRun(); const a = s.fakeFor('山田 太郎'); s.codeFor('山田 太郎'); s.codeFor('鈴木 花子'); s.dummyPhone('090-0000-1111'); s.noteShortId('48261'); s.endRun();
  s.beginRun(); assert.equal(s.fakeFor('山田 太郎'), a, '続けて使う名前の偽名は変わらない'); const c3 = s.codeFor('高橋 一郎'); s.endRun();
  assert.equal(s.shortIds.size, 0, '前の回の短い番号を残さない');
  assert.ok(![...s.persons.keys()].some(k => k.includes('鈴木')), '使わなかった名前は捨てる');
  assert.ok(![...s.codes.keys()].some(k => k.includes('鈴木')));
  assert.notEqual(c3, '人物0002', '捨てた記号の番号を使い回さない');
});

const ACT = (rows) => ({ name: '一覧', rows });
async function toStep2(ui, files) { await ui.load(files); ui.click('[data-a=go2]'); await wait(1500); }
const tick = (ui, el) => { el.checked = true; ui.change(el); };

test('画面：ファイルを取り消したあとは、そのファイルの番号でほかのファイルを確かめない', { skip }, async () => {
  const ui = await open();
  const ctl = { name: '番号表.xlsx', data: await PZ.zip(one('一覧', [['氏名', '社員番号'], ['山田 太郎', '48261'], ['鈴木 花子', '77345']])) };
  const amt = { name: '集計.xlsx', data: await PZ.zip(one('集計', [['項目', '金額'], ['会費', '合計48261円']])) };
  await toStep2(ui, [ctl, amt]); ui.click('[data-a=go3]'); await wait(2500);
  assert.match(ui.d.querySelector('main').textContent, /確認が必要/, '両方あるときは知らせる');
  ui.click('[data-a=go1]'); await wait(300);
  ui.click('[data-a=remove][data-i="0"]'); await wait(300);
  ui.click('[data-a=go2]'); await wait(1500); ui.click('[data-a=go3]'); await wait(2500);
  const main = ui.d.querySelector('main').textContent;
  assert.ok(!/番号の列の元の番号と同じ数字|このセルを確認|修正が必要/.test(main), main);
  assert.deepEqual(ui.errors, []);
});

test('画面：番号の列を「そのまま」にしたあとは、その列の番号でほかのセルを確かめない', { skip }, async () => {
  const ui = await open();
  await toStep2(ui, [{ name: '架空.xlsx', data: await PZ.zip(one('一覧', [['氏名', '社員番号', '備考'], ['山田 太郎', '48261', '控え48261'], ['鈴木 花子', '77345', '']])) }]);
  const sel = ui.d.querySelector('select[data-column="1"]'); assert.ok(sel);
  sel.value = 'keep'; ui.change(sel); await wait(1500);
  ui.click('[data-a=go3]'); await wait(2500);
  const main = ui.d.querySelector('main').textContent;
  assert.ok(!/番号の列の元の番号と同じ数字|このセルを確認|修正が必要/.test(main), main);
  assert.deepEqual(ui.errors, []);
});

// ---------- ④ 保存するときの最終的な名前 ----------
test('画面：「要修正_」を付けた名前が元のファイルと同じになるときは保存しない', { skip }, async () => {
  const ui = await open();
  const pin = one('一覧', [['氏名', '暗証番号', '備考'], ['山田 太郎', '4826', '控え4826'], ['鈴木 花子', '7733', '']]);
  await toStep2(ui, [{ name: '要修正_点検.xlsx', data: await PZ.zip(pin) }]); ui.click('[data-a=go3]'); await wait(2500);
  const fn = ui.$('filename0'); fn.value = '点検.xlsx'; fn.dispatchEvent(new ui.w.Event('input', { bubbles: true }));
  tick(ui, ui.$('confirmed')); tick(ui, ui.d.querySelector('[data-ack="0"]')); await wait(100);
  assert.equal(ui.$('save').disabled, false);
  ui.click('#save'); await wait(500);
  assert.equal(ui.downloads.length, 0, '元と同じ名前では保存しない');
  assert.match(fn.validationMessage, /元のファイルと同じ/);
  assert.deepEqual(ui.errors, []);
});

// ---------- ⑤ まとめて保存の名前 ----------
test('画面：まとめて保存に「修正が必要」のファイルを含めるときは名前を「要修正_まとめて.zip」にして注意を出す', { skip }, async () => {
  const ui = await open();
  const pin = one('一覧', [['氏名', '暗証番号', '備考'], ['山田 太郎', '4826', '控え4826'], ['鈴木 花子', '7733', '']]);
  const ok = one('一覧', [['氏名', '所属'], ['高橋 一郎', '総務課']]);
  await toStep2(ui, [{ name: '架空A.xlsx', data: await PZ.zip(pin) }, { name: '架空B.xlsx', data: await PZ.zip(ok) }]); ui.click('[data-a=go3]'); await wait(2500);
  tick(ui, ui.$('confirmed')); await wait(100);
  ui.click('#save'); await wait(1000);
  assert.equal(ui.downloads.at(-1).name, '置換済み_まとめて.zip');
  assert.ok(!ui.$('dialog').textContent.includes('このZIPには'));
  ui.click('#dialog [data-a=close]');
  tick(ui, ui.d.querySelector('[data-ack="0"]')); await wait(100);
  ui.click('#save'); await wait(1000);
  assert.equal(ui.downloads.at(-1).name, '要修正_まとめて.zip');
  assert.ok(ui.$('dialog').textContent.includes('このZIPには、修正が必要なファイルが含まれています。内容を確認し、修正が終わるまで共有しないでください。'));
  assert.deepEqual(ui.errors, []);
});

// ---------- ⑥ 確認欄へ移動 ----------
test('画面：「確認欄へ移動」は確認欄に移って目立たせるが、チェックは入れない', { skip }, async () => {
  const ui = await open();
  const pin = one('一覧', [['氏名', '暗証番号', '備考'], ['山田 太郎', '4826', '控え4826'], ['鈴木 花子', '7733', '']]);
  await toStep2(ui, [{ name: '架空.xlsx', data: await PZ.zip(pin) }]); ui.click('[data-a=go3]'); await wait(2500);
  ui.click('#saveHint [data-a=toCheck]'); await wait(50);
  const c = ui.$('confirmed');
  assert.equal(ui.d.activeElement, c); assert.equal(c.checked, false);
  assert.ok(c.closest('label').classList.contains('flash'));
  tick(ui, c); await wait(100);
  const go = ui.d.querySelector('#saveHint [data-a=toCheck]'); assert.ok(go, '確認用の欄へ移動するボタン');
  assert.equal(go.dataset.t, 'ack0');
  go.click(); await wait(50);
  const ack = ui.d.querySelector('[data-ack="0"]');
  assert.equal(ui.d.activeElement, ack); assert.equal(ack.checked, false, '確認用の欄にもチェックは入れない');
  assert.equal(ui.$('save').disabled, true);
  assert.deepEqual(ui.errors, []);
});

test('目立たせる指定と、低い画面（1366×650・768×650）で操作の行を画面の下に留める指定', () => {
  const css = readFileSync(join(root, 'src', 'app.css'), 'utf8');
  assert.match(css, /\.check\.flash\{outline:3px solid/);
  assert.match(css, /@media\(max-width:950px\),\(max-height:760px\)/, '高さ650はこの指定に入る');
});

test('開発用ファイル：Python は -X utf8 を付けて呼ぶ（Windows で Office のファイルを読み直す）', () => {
  for (const f of ['files.test.mjs', 'presets.test.mjs'])
    assert.match(readFileSync(join(root, 'tests', f), 'utf8'), /\['-I', '-X', 'utf8', '-c'/, f);
});
