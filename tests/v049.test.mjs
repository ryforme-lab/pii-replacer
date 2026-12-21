// v0.4.9：社員番号の区切りを、同じ先頭の別の番号やシート名の空白に左右されずに判定する。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';
import { xlsx, docx, run } from './officegen.mjs';
import { open, wait, skip } from './ui-helper.mjs';

const PZ = loadPZ();
async function check(rows, sheet = '試験') {
  const entries = await PZ.unzip(await xlsx(PZ, [['社員番号', '備考'], ...rows], { sheet }));
  const model = await PZ.loadXlsx(entries);
  PZ.applyPreset(model, 'all');
  const s = new PZ.Session(seeded(9));
  PZ.reserveOriginals(model, s);
  const out = await PZ.processXlsx(entries, model, s, { kinds: PZ.textKindsFor('all'), otherCells: true });
  return PZ.leakScan(await PZ.unzip(await PZ.zip(out.entries)), s, null, { model });
}

test('長い候補の末尾が数字に続いても、同じ位置から始まる社員番号を見落とさない', async () => {
  for (const ids of [['482610', '4826101'], ['4826101', '482610']]) {
    const hits = await check([[ids[0], '控え482610 12件'], [ids[1], '控え４８２６１０　１２件']]);
    assert.deepEqual(Array.from(hits, h => h.cell), ['B2', 'B3']);
    assert.ok(hits.every(h => h.kind === 'id' && !h.soft && h.count === 1));
  }
});

test('長い伝票番号の一部はシート名でも備考でも警告しない', async () => {
  for (const label of ['伝票12348261099', '伝票 12348261099', '伝票　１２３４８２６１０９９']) {
    const hits = await check([['482610', label], ['773456', '済']], label);
    assert.equal(hits.length, 0, label);
  }
});

test('シート名の本当の一致は1回だけ検出し、場所の表示には番号を出さない', async () => {
  const hits = await check([['482610', '控え482610'], ['4826101', '済']], '控え ４８２　６１０ １２件');
  assert.equal(hits.length, 2);
  assert.ok(hits.some(h => h.area === 'シート名' && h.count === 1 && !h.soft));
  assert.ok(hits.some(h => h.cell === 'B2' && h.where.includes('1枚目のシート')));
  assert.ok(hits.every(h => !/[4４][8８]/.test(h.where)));
});

test('短い候補と長い候補が重なるときは、区切りが正しい最長の候補で重要度を決める', async () => {
  const hits = await check([['48261', '控え48261-02件'], ['482610', '控え48261-0件'], ['4826101', '控え4826101']]);
  assert.deepEqual(Array.from(hits, h => [h.cell, !!h.soft, h.count]),
    [['B2', true, 1], ['B3', false, 1], ['B4', false, 1]]);
});

test('Wordでも分割された番号の区切りを確認し、段落をまたいで数字をつなげない', async () => {
  const s = new PZ.Session(seeded(9));
  for (const id of ['A48261', 'A482611']) s.noteRemoved(id, 'id');
  const entries = await PZ.unzip(await docx(PZ, [run('控えａ４８') + run('２６１ 12件'), run('A48'), run('261')]));
  const hits = PZ.leakScan(entries, s);
  assert.deepEqual(Array.from(hits, h => [h.para, h.kind, !!h.soft]), [[1, 'id', false]]);
});

test('ダミーに含まれる番号だけを除外し、同じ段落の別の一致は残す', async () => {
  const s = new PZ.Session(seeded(9));
  s.noteRemoved('482610', 'id');
  s.dummy.set('i:Ａ７７３　４５６', 'Ａ４８２　６１０');
  const entries = await PZ.unzip(await docx(PZ, [run('İ Ａ４８２　６１０ 控え482 610')]));
  const hits = PZ.leakScan(entries, s);
  assert.deepEqual(Array.from(hits, h => [h.para, h.count]), [[1, 1]]);
});

test('画面：先頭が同じ番号の短いほうが残ると「修正が必要」になり、セルを直すと警告が消えて保存できる', { skip }, async () => {
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const ui = await open();
  await ui.load([{ name: '架空.xlsx', data: await xlsx(PZ, [['社員番号', '備考'], ['482610', '控え482610 12件'], ['4826101', '済']], { sheet: '試験' }) }]);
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
