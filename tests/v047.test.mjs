// v0.4.7 の回帰テスト：暗証番号の前に PIN が付いた形、番号の列の値（社員番号など）の英字の全角・半角と
// 大文字・小文字、ハイフンの有無、確認の場所の名前、長い数字の一部、英字を含むパスワードとの区別を、架空の値だけで確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';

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


// ---------- 暗証番号 ----------
test('暗証番号の前に PIN が続けて書かれていても見つけ、「修正が必要」にする', async () => {
  const r = await convert(one('試験', [['暗証番号', '備考'], ['4826', 'PIN４８２６'], ['7734', 'pin4826'], ['6001', 'ＰＩＮ４8２6'], ['8290', 'PIN148269']]));
  for (const ref of ['B2', 'B3', 'B4']) {
    const h = fixHit(r, ref);
    assert.equal(h.length, 1, ref); assert.equal(h[0].kind, 'secret'); assert.ok(!h[0].soft);
  }
  assert.equal(fixHit(r, 'B5').length, 0, '長い数字の一部は数えない');
});

// ---------- 番号の列の値 ----------
test('英字付きの社員番号は英数字の全角・半角をそろえて調べ、シート名と列名には番号を出さない', async () => {
  const r = await convert(one('A４８２６１', [['社員番号', '備考Ａ４８２６１'], ['A48261', '控えＡ４８２６１'], ['B4826', '控えB４８２６']]));
  assert.equal(fixHit(r, 'B2').length, 1); assert.ok(!fixHit(r, 'B2')[0].soft);
  assert.equal(fixHit(r, 'B3')[0]?.soft, true, '4〜5文字は「確認が必要」');
  assert.equal(r.hits.filter(h => h.area === 'シート名').length, 1);
  assert.ok(r.hits.every(h => !/[4４][8８][2２][6６]/.test(h.where)));
  assert.equal(PZ.riskyText('一覧Ａ４８２６１', r.s), true);
  assert.ok(r.text.includes('控えＡ４８２６１'), '保存する文字は変えない');
});

test('英字の大文字・小文字が違っても同じ社員番号として見つける', async () => {
  const r = await convert(one('試験', [['社員番号', '備考'], ['A48261', '控えa48261'], ['b77345', '控えＢ７７３４５'], ['C11223', '']]));
  assert.equal(fixHit(r, 'B2').length, 1); assert.ok(!fixHit(r, 'B2')[0].soft);
  assert.equal(fixHit(r, 'B3').length, 1); assert.ok(!fixHit(r, 'B3')[0].soft);
});

test('社員番号のハイフンの有無と先頭の0を扱い、長い数字の一部は数えない', async () => {
  const r = await convert(one('試験', [['社員番号', '備考'], ['048-261', '控え０４８２６１'], ['582610', '控え５８２－６１０'], ['883421', '伝票１２３５８２６１０９９'], ['775566', '控え48261']]));
  assert.equal(fixHit(r, 'B2').length, 1); assert.equal(fixHit(r, 'B3').length, 1);
  assert.equal(fixHit(r, 'B4').length, 0); assert.equal(fixHit(r, 'B5').length, 0);
});

test('前にハイフンでつないだ数字があっても、社員番号そのものが残っていれば見つける', async () => {
  const r = await convert(one('試験', [['社員番号', '備考'], ['482610', '第1-482610'], ['773451', '控え12773451']]));
  assert.equal(fixHit(r, 'B2').length, 1, JSON.stringify(r.hits));
  assert.equal(fixHit(r, 'B3').length, 0, '数字が直接続く長い並びの一部は数えない');
});

test('ハイフンを除くと5文字になる社員番号は「確認が必要」（金額などの一部のことがあるため）', async () => {
  const r = await convert(one('試験', [['社員番号', '備考'], ['48-261', '合計48261円'], ['77-345', '']]));
  const h = fixHit(r, 'B2');
  assert.equal(h.length, 1); assert.equal(h[0].soft, true);
});

test('社員番号の表記ゆれの扱いを、英字を含むパスワードには使わない', async () => {
  const r = await convert(one('試験', [['パスワード', '備考'], ['Ab12345', '控えAb１２３４５'], ['Cd56678', '控えAb12345']]));
  assert.equal(fixHit(r, 'B2').length, 0); assert.equal(fixHit(r, 'B3').length, 1);
});
