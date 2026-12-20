// 検出の抜け（v0.4.2）：備考の文章の名前、住所の建物名・部屋番号、所属などの列の中の電話番号。すべて架空のデータ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded, textOf } from './load.mjs';
import { xlsx } from './officegen.mjs';

const PZ = loadPZ();
const ROWS = [
  ['氏名', '所属', '電話', '住所', '備考'],
  ['山田 太郎', '総務課', '090-0555-0101', '青葉市本町1-2-3 夢ビル501号室', '鈴木 花子さんから引継ぎ。連絡は090-5555-0102へ'],
  ['佐藤 一郎', '企画課（直通 090-0555-0777）', '090-0555-0103', '若葉市浜町2-3-4 ハイツ青空203', '自宅：青葉市中央町3-4-5 グリーンマンション1203号室、担当 高橋 二郎'],
  ['田中 三郎', '経理課', '090-0555-0104', '緑川市栄町5-6', '田中さんは来月から参加。中山道の資料は総務課長に確認'],
];
const plain = t => t.replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n));
async function run(key, rows = ROWS) {
  const entries = await PZ.unzip(await xlsx(PZ, rows));
  const model = await PZ.loadXlsx(entries);
  const preset = PZ.PRESETS[key];
  PZ.applyPreset(model, preset);
  const s = new PZ.Session(seeded(7)); s.nameStyle = preset.nameStyle || 'fake';
  PZ.collectXlsxNames(model, s, { textNames: PZ.textKindsFor(preset).name !== 'keep' });
  const out = await PZ.processXlsx(entries, model, s, { otherCells: true, kinds: PZ.textKindsFor(preset), today: new Date(2026, 11, 20) });
  const ws = plain(textOf(PZ, out.entries)).match(/<sheetData>.*<\/sheetData>/s)[0];
  const cells = ws.match(/<row[^>]*>.*?<\/row>/gs).slice(1).map(r => [...r.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(m => m[1]));
  return { s, out, cells, all: cells.flat().join('\n') };
}

test('備考などの文章にある姓名（「〇〇さん」「担当 〇〇」）も、名前の列の名前と同じく置き換える', async () => {
  for (const key of ['names', 'code', 'all', 'ai']) {
    const { all, cells } = await run(key);
    for (const n of ['鈴木 花子', '高橋 二郎', '山田', '田中']) assert.ok(!all.includes(n), `${key}: ${n} が残る`);
    assert.match(cells[2][cells[2].length - 1], /中山道の資料は総務課長に確認/, `${key}: 地名や役職は変えない`);
  }
  const { all } = await run('contact');
  assert.match(all, /鈴木 花子さんから引継ぎ/, '名前を残すパターンでは文章の名前も残す');
});

test('住所の後ろの建物名・部屋番号も、住所と一緒に消すか市区町村までにする', async () => {
  for (const key of ['all', 'ai']) {
    const { all } = await run(key);
    for (const b of ['夢ビル', '501', 'ハイツ青空', '203', 'グリーンマンション', '1203', '中央町']) assert.ok(!all.includes(b), `${key}: ${b} が残る`);
  }
  const s = new PZ.Session(seeded(1));
  const t = PZ.scrubText('住所：架空県青葉市本町１－２－３　夢ビル５０１号室、電話は後で', s, { address: 'city' });
  assert.equal(t, '住所：架空県青葉市、電話は後で', '全角でも、読点の後ろは消さない');
  assert.equal(PZ.scrubText('青葉市本町1-2-3 501号室です', s, { address: 'clear' }), '（削除）です');
});

test('所属・役職などの列が「そのまま」でも、中に書かれた電話番号などはパターンどおりに扱う', async () => {
  const all = await run('all');
  assert.match(all.cells[1][1], /^企画課（直通 \d{3}-\d{4}-\d{4}）$/);
  assert.ok(!all.all.includes('090-0555-0777'));
  assert.equal(all.cells[0][1], '総務課', '所属そのものは変えない');
  const contact = await run('contact');
  assert.equal(contact.cells[1][1], '企画課（直通 （削除））');
  const names = await run('names');
  assert.equal(names.cells[1][1], '企画課（直通 090-0555-0777）', '電話を残すパターンでは残す');
  assert.equal(PZ.leakScan(all.out.entries, all.s).length, 0);
});
