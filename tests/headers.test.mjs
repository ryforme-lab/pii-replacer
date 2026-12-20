// 見出しの形（セル内の改行、結合した2段の見出し）と、名前とフリガナが1つのセルに入った値
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded, fixture } from './load.mjs';

const PZ = loadPZ();
const ORIGINAL = ['山田', '太郎', 'ヤマダ', '鈴木', '花子', 'スズキ', '高橋', 'タカハシ', '小林', 'コバヤシ', '佐藤', 'サトウ', '森本', 'モリモト', '中村', '加藤', 'カトウ'];

async function load() {
  const entries = await PZ.unzip(fixture('sample_headers.xlsx'));
  return { entries, model: await PZ.loadXlsx(entries) };
}
const sheet = (model, name) => model.sheets.find(s => s.name === name);
const col = (sh, letter) => sh.columns.find(c => c.letter === letter);
const roles = sh => Object.fromEntries(sh.columns.map(c => [c.letter, c.role]));

async function run(key) {
  const { entries, model } = await load();
  const preset = PZ.PRESETS[key];
  PZ.applyPreset(model, preset);
  const s = new PZ.Session(seeded(3));
  s.nameStyle = preset.nameStyle || 'fake';
  PZ.collectXlsxNames(model, s);
  const out = await PZ.processXlsx(entries, model, s, { otherCells: true, kinds: PZ.textKindsFor(preset), today: new Date(2026, 11, 20) });
  const back = await PZ.loadXlsx(out.entries);
  const cell = (name, ref) => {
    const sh = back.sheets.find(x => x.name === name);
    for (const row of sh.rows) for (const c of row.cells) if (c.ref === ref) return PZ.cellText(c, back.shared);
    return '';
  };
  return { s, out, cell };
}

test('Excel の「_x000D_」（見出しの改行）を文字に戻して読む', async () => {
  const { model } = await load();
  const d = col(sheet(model, '改行見出し'), 'D');
  assert.equal(d.header, '連絡先／電話番号');
  assert.equal(d.role, 'phone');
});

test('セル内で改行した見出し：改行の後ろの言葉も拾い、名前とフリガナが同じセルなら名前として扱う', async () => {
  const { model } = await load();
  const sh = sheet(model, '改行見出し');
  assert.equal(sh.headerRow, 1);
  assert.deepEqual(roles(sh), { A: 'none', B: 'id', C: 'full', D: 'phone', E: 'full' });
  assert.equal(col(sh, 'B').header, '所属／社員番号');
  assert.equal(col(sh, 'C').header, '氏名（フリガナ）');
  assert.equal(col(sh, 'C').action, 'fake');
});

test('タイトル行の下の2段の見出し：結合した上の段と下の段を合わせて判定し、縦に結合した列も拾う', async () => {
  const { model } = await load();
  const sh = sheet(model, '2段見出し');
  assert.equal(sh.headerTop, 2);
  assert.equal(sh.headerRow, 3); // データは4行目から
  assert.deepEqual(roles(sh), { A: 'none', B: 'full', C: 'kanaFull', D: 'phone', E: 'email', F: 'org' });
  assert.equal(col(sh, 'A').header, 'No');
  assert.equal(col(sh, 'B').header, '社員／氏名');
  assert.equal(col(sh, 'F').header, '所属');
});

test('上の段に意味がある2段の見出し：「氏名」の下の姓・名、「フリガナ」の下の姓・名を見分ける', async () => {
  const { model } = await load();
  const sh = sheet(model, '2段見出し上が意味');
  assert.equal(sh.headerRow, 2); // 「姓」「名」の行はデータにしない
  assert.deepEqual(roles(sh), { A: 'sei', B: 'mei', C: 'kanaSei', D: 'kanaMei', E: 'phone', F: 'birth' });
  assert.equal(col(sh, 'B').header, '氏名／名');
});

test('結合した「氏名」の下にすぐデータがある1段の見出し：データを見出しにせず、左右を姓・名として扱う', async () => {
  const { model } = await load();
  const sh = sheet(model, '結合1段');
  assert.equal(sh.headerRow, 1);
  assert.deepEqual(roles(sh), { A: 'sei', B: 'mei', C: 'org' });
});

test('自分で見出し行を指定したときは、その行より下をデータとして扱う（上の結合は合わせて読む）', async () => {
  const { model } = await load();
  const sh = sheet(model, '2段見出し');
  PZ.reanalyzeSheet(sh, model.shared, 3);
  assert.equal(sh.headerRow, 3);
  assert.equal(col(sh, 'B').header, '社員／氏名');
  const sh3 = sheet(model, '2段見出し上が意味');
  PZ.reanalyzeSheet(sh3, model.shared, 1);
  assert.equal(sh3.headerRow, 1);
});

test('名前とフリガナが改行で1つのセルに入っていても、両方を同じ人の偽名にして改行を残す', async () => {
  const { s, out, cell } = await run('names');
  for (const ref of ['C2', 'C3', 'C4', 'E2', 'E3', 'E4']) {
    const v = cell('改行見出し', ref);
    assert.match(v, /\n/, ref);
    const [l1, l2] = v.split('\n');
    const [name, kana] = ref[0] === 'C' ? [l1, l2] : [l2, l1];
    assert.match(name, /^\p{Script=Han}+ \p{Script=Han}+$/u, `${ref}: ${v}`);
    assert.match(kana, /^\p{Script=Katakana}+ \p{Script=Katakana}+$/u, `${ref}: ${v}`);
  }
  // セルの中のフリガナは、同じセルの偽名の読み
  const kata = h => h.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const y = s.persons.get('山田太郎');
  assert.equal(cell('改行見出し', 'C2'), `${y.sei} ${y.mei}\n${kata(y.seiR)} ${kata(y.meiR)}`);
  // 同じ人なら名前とフリガナがそろう（2段見出しシートの名前とフリガナの列）
  const f = s.persons.get('小林直樹');
  assert.ok(f, '小林直樹 の偽名がある');
  assert.equal(cell('2段見出し', 'B4'), `${f.sei} ${f.mei}`);
  // 結合1段の姓・名は別の列のまま
  const p = s.persons.get('山田太郎');
  assert.equal(cell('結合1段', 'A2'), p.sei);
  assert.equal(cell('結合1段', 'B2'), p.mei);
  assert.equal(PZ.leakScan(out.entries, s).length, 0);
  for (const name of ['改行見出し', '2段見出し', '2段見出し上が意味', '結合1段']) {
    for (const ref of ['A2', 'B2', 'C2', 'D2', 'E2', 'A3', 'B3', 'C3', 'D3', 'E3', 'B4', 'C4', 'E4']) {
      const v = cell(name, ref);
      if (/^(No|社員|連絡先|所属|氏名|フリガナ|電話|メール|姓|名)$/.test(v)) continue;
      for (const o of ORIGINAL) assert.ok(!v.includes(o), `${name}!${ref} に元の「${o}」が残っている: ${v}`);
    }
  }
});

test('記号にするパターン：名前とフリガナのセルは記号1つになり、フリガナの行は消える', async () => {
  const { s, out, cell } = await run('code');
  assert.match(cell('改行見出し', 'C2'), /^人物\d{4}$/);
  assert.match(cell('改行見出し', 'E2'), /^人物\d{4}$/);
  assert.equal(PZ.leakScan(out.entries, s).length, 0);
});
