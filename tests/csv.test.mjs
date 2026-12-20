// CSV / TSV：文字コード・改行・引用符・先頭の0を保ったまま偽名化する（データはすべて架空）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded, fixture } from './load.mjs';

const PZ = loadPZ();
const REAL = ['山田', '太郎', '鈴木', '花子', '高橋', '一郎', 'ﾔﾏﾀﾞ', 'ｽｽﾞｷ', 'ﾀｶﾊｼ'];
const decode = (bytes, enc) => new TextDecoder(enc).decode(bytes);

async function run(file, key = 'all', name = file) {
  const { entries, model } = await PZ.loadCsv(fixture(file), name);
  const preset = PZ.PRESETS[key];
  PZ.applyPreset(model, preset);
  const s = new PZ.Session(seeded(5));
  s.nameStyle = preset.nameStyle || 'fake';
  PZ.collectXlsxNames(model, s);
  const out = await PZ.processXlsx(entries, model, s, { otherCells: true, kinds: PZ.textKindsFor(preset), today: new Date(2026, 11, 20) });
  const w = PZ.writeCsv(out.entries, model);
  return { model, s, out, w };
}
// 書き出した CSV をもう一度読み、行ごとの値の配列にする
async function readBack(bytes, name) {
  const { model } = await PZ.loadCsv(bytes, name);
  return { model, rows: model.csv.rows.map(r => r.fields.map(f => f.v)) };
}

test('Shift_JIS・CRLF の CSV を読み、列の種類を見分ける', async () => {
  const { model } = await PZ.loadCsv(fixture('sample_sjis.csv'), 'a.csv');
  assert.equal(model.csv.encoding, 'shift_jis');
  assert.equal(model.csv.bom, false);
  assert.equal(model.csv.delim, ',');
  const sh = model.sheets[0];
  assert.equal(sh.headerRow, 2);
  const roles = Object.fromEntries(sh.columns.map(c => [c.header, c.role]));
  assert.equal(roles['氏名'], 'full');
  assert.equal(roles['フリガナ'], 'kanaFull');
  assert.equal(roles['電話番号'], 'phone');
  assert.equal(roles['郵便番号'], 'postal');
});

test('Shift_JIS のまま書き出し、改行・引用符・先頭の0・変えない行を保つ', async () => {
  const src = fixture('sample_sjis.csv');
  const { w, s, out } = await run('sample_sjis.csv', 'names');
  assert.equal(w.unencodable, 0);
  const txt = decode(w.bytes, 'shift_jis');
  const orig = decode(src, 'shift_jis');
  // 改行はすべて CRLF のまま、末尾の改行もある
  assert.ok(!txt.replace(/\r\n/g, '').includes('\n'));
  assert.ok(txt.endsWith('\r\n'));
  // 1行目（タイトル）と見出しは1バイトも変わらない
  const firstTwo = t => t.split('\r\n').slice(0, 2).join('\r\n');
  assert.equal(firstTwo(txt), firstTwo(orig));
  const { model, rows } = await readBack(w.bytes, 'b.csv');
  assert.equal(model.csv.encoding, 'shift_jis');
  assert.equal(rows.length, 5);
  // 名前だけ変わり、電話・郵便番号・社員番号は先頭の0を含めてそのまま
  assert.equal(rows[2][4], '0455550001');
  assert.equal(rows[2][6], '00123');
  assert.equal(rows[3][4], '090-0555-0002');
  assert.equal(rows[4][6], '00789');
  assert.notEqual(rows[2][2], '山田 太郎');
  assert.match(rows[2][2], /^\S+ \S+$/);      // 半角スペース区切りのまま
  assert.match(rows[3][2], /^\S+　\S+$/);     // 全角スペース区切りのまま
  assert.match(rows[3][8], /^複数行の\r\nメモ "引用"$/); // 引用符の中の改行と "" を保つ
  assert.match(rows[2][8], /, ①$/);           // 引用符の中のカンマを保つ
  for (const r of rows.slice(2)) for (const v of r) for (const n of REAL) assert.ok(!v.includes(n), `${n} が残っている: ${v}`);
  assert.equal(PZ.leakScan(out.entries, s).length, 0);
});

test('個人情報まとめての設定でも、番号は文字のまま（先頭の0を落とさない）', async () => {
  const { w, out, s } = await run('sample_sjis.csv', 'all');
  const { rows } = await readBack(w.bytes, 'b.csv');
  assert.match(rows[2][4], /^0\d{9}$/);   // 電話番号は桁と先頭の0を保ってダミーに
  assert.match(rows[2][6], /^\d{5}$/);    // 社員番号は5桁のまま
  assert.equal(PZ.leakScan(out.entries, s).length, 0);
});

test('UTF-8（BOM付き）・LF・末尾の改行なしをそのまま保つ', async () => {
  const src = fixture('sample_utf8bom.csv');
  const { w, model } = await run('sample_utf8bom.csv', 'names');
  assert.equal(model.csv.encoding, 'utf-8');
  assert.equal(model.csv.bom, true);
  assert.deepEqual(Array.from(w.bytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);
  const txt = decode(w.bytes, 'utf-8');
  assert.ok(!txt.includes('\r'));
  assert.ok(!txt.endsWith('\n'));
  assert.equal(txt.split('\n')[0], decode(src, 'utf-8').split('\n')[0]); // 見出しは同じ
  const { rows } = await readBack(w.bytes, 'b.csv');
  assert.equal(rows[2][8], '複数行の\nメモ "引用"'); // 引用符の中の改行（LF）
});

test('UTF-16 のタブ区切り（TSV）も同じ形式で書き出す', async () => {
  const { w, model, out, s } = await run('sample_utf16.tsv', 'names', 'c.tsv');
  assert.equal(model.csv.encoding, 'utf-16le');
  assert.equal(model.csv.delim, '\t');
  assert.deepEqual(Array.from(w.bytes.slice(0, 2)), [0xff, 0xfe]);
  const txt = decode(w.bytes, 'utf-16le');
  assert.ok(txt.split('\r\n')[1].split('\t').length === 9);
  assert.ok(!txt.includes('山田'));
  assert.equal(PZ.leakScan(out.entries, s).length, 0);
});

test('偽名の辞書の文字は、すべて Shift_JIS で書ける', () => {
  const kata = h => h.replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const all = [...PZ.SURNAMES, ...PZ.MALE, ...PZ.FEMALE].map(x => x.k + x.r + kata(x.r)).join('');
  const r = PZ.encodeText(all, 'shift_jis', false);
  assert.equal(r.bad, 0);
  assert.equal(decode(r.bytes, 'shift_jis'), all);
});

test('Shift_JIS で書けない文字は「?」にして数を知らせる', () => {
  const r = PZ.encodeText('山田😀', 'shift_jis', false);
  assert.equal(r.bad, 1);
  assert.equal(decode(r.bytes, 'shift_jis'), '山田?');
});

test('値の中の「_x000D_」という文字列をそのまま保つ', async () => {
  const txt = '氏名,備考\r\n山田 太郎,記号 _x000D_ のまま\r\n';
  const { entries, model } = await PZ.loadCsv(PZ.encodeText(txt, 'utf-8', false).bytes, 'd.csv');
  PZ.applyPreset(model, PZ.PRESETS.names);
  const s = new PZ.Session(seeded(1));
  PZ.collectXlsxNames(model, s);
  const out = await PZ.processXlsx(entries, model, s, { otherCells: true, kinds: PZ.textKindsFor(PZ.PRESETS.names), today: new Date(2026, 11, 20) });
  const t = decode(PZ.writeCsv(out.entries, model).bytes, 'utf-8');
  assert.ok(t.includes('記号 _x000D_ のまま'));
  assert.ok(!t.includes('山田'));
});

test('引用符・カンマ・改行を含む値の読み取り', () => {
  const rows = PZ.parseCsv('a,"b,c","d\r\ne","f""g"\r\nh,,i', ',');
  assert.equal(JSON.stringify(rows.map(r => r.fields.map(f => f.v))), JSON.stringify([['a', 'b,c', 'd\r\ne', 'f"g'], ['h', '', 'i']]));
  assert.equal(rows[0].eol, '\r\n');
  assert.equal(rows[1].eol, '');
});
