// v0.4.8 の回帰テスト：番号の列の値（社員番号など）に半角・全角の空白が入っていても、
// 登録した番号と同じ扱いで残りを見つけることを、架空の値だけで確かめる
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

const one = (name, rows) => book({ sheets: [{ name, rows }] });
const fixHit = (r, cell) => r.hits.filter(x => x.cell === cell);


// ---------- 空白の入った番号 ----------
const SP_ROWS = [
  ['社員番号', '備考'],
  ['482 610', '控え482 610'],
  ['A48 261', '控えA48 261'],
  ['715530', '控え715 530'],
  ['306118', '控え３０６　１１８'],
  ['B52274', '控えｂ　５２２７４'],
];

test('社員番号に半角・全角の空白が入っていても残りを見つけ、「修正が必要」にする', async () => {
  const r = await convert(one('試験', SP_ROWS));
  for (const ref of ['B2', 'B3', 'B4', 'B5', 'B6']) {
    const h = fixHit(r, ref);
    assert.equal(h.length, 1, ref + ' ' + JSON.stringify(r.hits));
    assert.equal(h[0].kind, 'id', ref); assert.ok(!h[0].soft, ref);
    assert.ok(h[0].sheetPath && h[0].cell === ref, ref);
  }
  assert.ok(r.hits.every(h => !/482|48 261|715|306|５２２|52274/i.test(h.where)), '警告に元の番号を出さない');
  assert.ok(r.text.includes('控え３０６　１１８'), '保存する文字は変えない');
});

test('残っていた番号を直して読み直すと、警告が消える', async () => {
  const r = await convert(one('試験', SP_ROWS));
  const fixed = [];
  for (const e of await PZ.unzip(await PZ.zip(r.out.entries))) {
    if (!/sheet\d+\.xml$/.test(e.name)) { fixed.push(e); continue; }
    let x = PZ.dec(e.data);
    for (const v of ['控え482 610', '控えA48 261', '控え715 530', '控え３０６　１１８', '控えｂ　５２２７４']) x = x.split(esc(v)).join('控え（削除）');
    fixed.push({ name: e.name, data: PZ.enc(x) });
  }
  const again = PZ.leakScan(fixed, r.s, null, { model: r.model });
  assert.equal(again.filter(h => h.kind === 'id').length, 0, JSON.stringify(again));
});

test('空白で区切った別の数字の後ろの社員番号は見つけ、空白のない長い数字の一部は数えない', async () => {
  const r = await convert(one('試験', [
    ['社員番号', '備考'],
    ['482610', '第1 482610'],
    ['773451', '伝票12773451'],
    ['661204', '控え 1661 204'],
    ['559013', '控え 5590 137'],
  ]));
  assert.equal(fixHit(r, 'B2').length, 1, JSON.stringify(r.hits));
  assert.equal(fixHit(r, 'B3').length, 0, '数字が直接続く長い並びの一部は数えない');
  assert.equal(fixHit(r, 'B4').length, 0, '空白の前の数字が直接続く場合は数えない');
  assert.equal(fixHit(r, 'B5').length, 0, '空白の後ろの数字が番号の途中で続く場合は数えない');
});

test('空白の入った番号でも、先頭の0の区別と4〜5文字の「確認が必要」は変わらない', async () => {
  const r = await convert(one('試験', [['社員番号', '備考'], ['048 261', '控え48 261'], ['48 26', '合計 48 26 件'], ['51 37', ''], ['004 821', '控え０　０４８２１']]));
  assert.equal(fixHit(r, 'B2').length, 0, '先頭の0を区別する');
  assert.equal(fixHit(r, 'B3')[0]?.soft, true, '4〜5文字は「確認が必要」');
  assert.equal(fixHit(r, 'B5').length, 1); assert.ok(!fixHit(r, 'B5')[0].soft);
});

test('別々のセルの数字はつなげて調べない', async () => {
  const r = await convert(one('試験', [['社員番号', '備考', 'メモ'], ['482610', '控え482', '610'], ['773451', '', '']]));
  assert.equal(r.hits.filter(h => h.kind === 'id').length, 0, JSON.stringify(r.hits));
});

test('空白の扱いを、英字を含むパスワードには使わない', async () => {
  const r = await convert(one('試験', [['パスワード', '備考'], ['Ab12345', '控えAb 12345'], ['Cd56678', '控えCd56678']]));
  assert.equal(fixHit(r, 'B2').length, 0); assert.equal(fixHit(r, 'B3').length, 1);
});

test('画面：空白の入った番号が残ると「修正が必要」になり、「このセルを確認」から直すと警告が消えて保存できる', { skip }, async () => {
  const ui = await open();
  await ui.load([{ name: '架空.xlsx', data: await PZ.zip(one('試験', [['社員番号', '備考'], ['482 610', '控え482 610'], ['773499', '済']])) }]);
  ui.click('[data-a=go2]'); await wait(1500);
  ui.click('[data-a=go3]'); await wait(2000);
  let main = ui.d.querySelector('main').textContent.replace(/\s+/g, ' ');
  assert.match(main, /修正が必要/);
  assert.ok(!/482 ?610/.test(main), '画面に元の番号を出さない');
  const jumps = [...ui.d.querySelectorAll('[data-a=jump]')];
  assert.equal(jumps.length, 1);
  jumps[0].click(); await wait(300);
  const btn = ui.d.querySelector('td.target button[data-a=cell]');
  assert.ok(btn, '該当セルに戻る');
  btn.click(); await wait(50);
  ui.$('edited').value = '控え'; ui.click('#dialog [data-a=apply]'); await wait(800);
  ui.click('[data-a=go3]'); await wait(2000);
  main = ui.d.querySelector('main').textContent.replace(/\s+/g, ' ');
  assert.ok(!/修正が必要/.test(main), main);
  const out = await ui.confirmAndSave();
  assert.ok(out, '保存できる');
  const back = await PZ.unzip(out);
  const xml = back.filter(e => /\.xml$/.test(e.name)).map(e => unesc(PZ.dec(e.data)).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))).join('\n');
  assert.ok(!/482 ?610/.test(xml), '保存したファイルに元の番号が残らない');
  assert.deepEqual(ui.errors, []);
});
