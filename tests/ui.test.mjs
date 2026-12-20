// 画面の動きを jsdom で確かめる（jsdom がない環境では飛ばす）。データはすべて架空
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, fixture, textOf } from './load.mjs';
import { open, skip, wait } from './ui-helper.mjs';

const PZ = loadPZ();

test('サンプル：手順2に進み、名前の対応表は画面で見るだけ（保存のボタンがない）', { skip }, async () => {
  const ui = await open();
  assert.equal(ui.d.querySelector('h1').textContent, '何を置き換えますか？');
  assert.ok(ui.$('mapBtn').hidden, '最初は対応表のボタンを出さない');
  ui.click('[data-a="sample"]'); await wait(1200);
  assert.equal(ui.d.querySelector('h1').textContent, '置き換え方を選ぶ');
  assert.ok(!ui.$('mapBtn').hidden);
  ui.click('[data-a=map]');
  const dlg = ui.$('dialog');
  assert.ok(dlg.querySelectorAll('.mapbox tbody tr').length >= 10);
  assert.match(dlg.textContent, /保存やダウンロードはできません/);
  assert.ok([...dlg.querySelectorAll('button')].every(b => b.dataset.a === 'close'), 'ボタンは閉じるだけ');
  ui.click('#dialog [data-a=close]');
  // 最初に戻ると対応表は消える
  ui.click('[data-a=home]'); await wait(50);
  if (dlg.open) ui.click('#dialog [data-a=reset]');
  await wait(50);
  assert.ok(ui.$('mapBtn').hidden);
  assert.deepEqual(ui.errors, []);
});

test('複数ファイル：Excel・Word・CSV で同じ人は同じ偽名、読み込む順番に左右されない', { skip }, async () => {
  const run = async order => {
    const ui = await open({ seed: 11 });
    await ui.load(order);
    assert.equal(ui.d.querySelectorAll('.filelist li').length, 3);
    ui.click('[data-a=go2]'); await wait(1500);
    assert.equal(ui.$('fileSel').options.length, 3, 'プレビューのファイルを切り替えられる');
    return ui;
  };
  const a = await run(['sample_report.docx', 'sample_roster.xlsx', 'sample_utf8bom.csv']);
  const b = await run(['sample_utf8bom.csv', 'sample_roster.xlsx', 'sample_report.docx']);
  const ma = a.mapRows(), mb = b.mapRows();
  assert.ok(ma.length >= 8);
  assert.deepEqual(mb, ma, '読み込む順番を変えても名前の対応は同じ');
  // 保存したファイルを読み直して、鈴木 花子が3つとも同じ偽名になっていることを確かめる
  const fake = ma.find(r => r[0] === '鈴木 花子')[1].replace(' ', '');
  a.click('[data-a=go3]'); await wait(2000);
  const conf = a.$('confirmed'); conf.checked = true; a.change(conf);
  a.click('#save'); await wait(1200);
  const zipped = a.downloads.at(-1);
  assert.equal(zipped.name, '置換済み_まとめて.zip');
  const files = await PZ.unzip(new Uint8Array(await zipped.blob.arrayBuffer()));
  assert.deepEqual([...files.map(f => f.name)], ['置換済み_001.docx', '置換済み_002.xlsx', '置換済み_003.csv']);
  for (const f of files) {
    const text = f.name.endsWith('.csv') ? new TextDecoder().decode(f.data) : textOf(PZ, await PZ.unzip(f.data));
    assert.ok(text.replace(/[ 　]/g, '').includes(fake), f.name + ' に同じ偽名がある');
    assert.ok(!/鈴木[ 　]?花子/.test(text), f.name + ' に元の名前が残らない');
  }
  assert.deepEqual(a.errors, []);
});

test('Wordの名前の候補：チェックを外すと置き換えず、手入力した名前は置き換える', { skip }, async () => {
  const ui = await open();
  await ui.load(['sample_report.docx']);
  ui.click('[data-a=go2]'); await wait(1200);
  const conv = () => ui.$('converted').textContent;
  assert.ok(ui.$('cands'), 'Wordのプレビューの近くに名前の候補がある');
  const box = [...ui.d.querySelectorAll('[data-cand]')].find(x => x.dataset.cand.startsWith('佐々木'));
  assert.ok(box && box.checked);
  assert.ok(!conv().includes('佐々木'));
  box.checked = false; ui.change(box); await wait(600);
  assert.ok(conv().includes('佐々木 翔'), '外した名前はそのまま');
  // 見落とした名前を手で追加する（「中山道」は地名のまま、人名だけ追加）
  ui.$('addName').value = '森本 由紀'; ui.click('[data-a=addName]'); await wait(600);
  assert.ok([...ui.d.querySelectorAll('.candlist li')].some(li => li.textContent.includes('森本') && li.textContent.includes('手入力')) ||
            [...ui.d.querySelectorAll('.candlist li')].some(li => li.textContent.includes('森本')));
  assert.ok(!conv().includes('森本'));
  assert.ok(conv().includes('中山道'));
  // 手順3では、外した名前について注意を出す
  ui.click('[data-a=go3]'); await wait(1500);
  assert.match(ui.d.querySelector('main').textContent, /置き換えないことにした名前の候補があります（佐々木 翔）/);
  assert.deepEqual(ui.errors, []);
});

test('設定：パターンとキーワードだけを保存し、名前は保存しない。書き出しも設定だけ', { skip }, async () => {
  const ui = await open();
  ui.click('[data-a="sample"]'); await wait(1200);
  ui.click('[data-a=settings]');
  assert.ok(ui.d.querySelectorAll('.rules textarea').length >= 10);
  ui.$('patName').value = '架空パターン'; ui.click('[data-a=savePattern]'); await wait(50);
  const stored = ui.w.localStorage.getItem('pz-settings-v1');
  const j = JSON.parse(stored);
  assert.deepEqual(Object.keys(j).sort(), ['app', 'presets', 'rules', 'version']);
  assert.equal(j.presets[0].name, '架空パターン');
  for (const name of ['山田', '鈴木', '早川', 'さとう']) assert.ok(!stored.includes(name), '名前を保存しない：' + name);
  ui.click('[data-a=exportSettings]');
  const out = ui.downloads.at(-1);
  assert.equal(out.name, '個人情報置き換えツール_設定.json');
  assert.equal(await out.blob.text(), JSON.stringify(j, null, 2));
  // キーワードを変えて保存すると判定し直す
  ui.$('rule-name').value += '\n架空見出し';
  ui.click('[data-a=saveRules]'); await wait(800);
  assert.ok(JSON.parse(ui.w.localStorage.getItem('pz-settings-v1')).rules.name.includes('架空見出し'));
  ui.click('[data-a=resetSettings]'); await wait(800);
  assert.ok(!JSON.parse(ui.w.localStorage.getItem('pz-settings-v1')).rules.name.includes('架空見出し'));
  assert.equal(JSON.parse(ui.w.localStorage.getItem('pz-settings-v1')).presets.length, 1, '初めの設定に戻してもパターンは残る');
  // ほかの置き換え方（組み込み）も設定から選べる
  ui.click('[data-a=useBuiltin][data-k=test]'); await wait(1200);
  assert.ok(!ui.$('dialog').open);
  assert.equal(ui.d.querySelector('h1').textContent, '置き換え方を選ぶ');
  assert.ok(!ui.d.querySelector('.presets .selected'), '4つのボタンはどれも選ばれていない状態になる');
  assert.match(ui.d.querySelector('.own')?.textContent || '', /テストデータを作る/);
  assert.deepEqual(ui.errors, []);
});

test('色付け：手順3のチェックで切り替え、CSVだけのときは選べない', { skip }, async () => {
  const ui = await open();
  await ui.load(['sample_roster.xlsx']);
  ui.click('[data-a=go2]'); await wait(1200);
  ui.click('[data-a=go3]'); await wait(1500);
  assert.ok(ui.$('markOpt').checked, '最初は色を付ける');
  const save = async () => { const c = ui.$('confirmed'); c.checked = true; ui.change(c); ui.click('#save'); await wait(800);
    return PZ.unzip(new Uint8Array(await ui.downloads.at(-1).blob.arrayBuffer())); };
  const colored = await save();
  const styles = e => PZ.dec(e.find(x => x.name === 'xl/styles.xml').data);
  ui.$('markOpt').checked = false; ui.change(ui.$('markOpt')); await wait(1500);
  assert.ok(!ui.$('markOpt').checked);
  const plain = await save();
  const orig = await PZ.unzip(fixture('sample_roster.xlsx'));
  assert.notEqual(styles(colored), styles(orig), '色付きは書式に塗りを足す');
  assert.equal(styles(plain), styles(orig), '色なしは元の書式のまま');
  // CSV だけのとき
  const ui2 = await open();
  await ui2.load(['sample_utf8bom.csv']);
  ui2.click('[data-a=go2]'); await wait(1000);
  ui2.click('[data-a=go3]'); await wait(1000);
  assert.ok(ui2.$('markOpt').disabled);
  assert.match(ui2.$('markOpt').closest('label').textContent, /CSVには色を付けられません/);
});

test('Wordの名前の候補：チェックを外した名前は、そのWordファイルでだけ置き換えない', { skip }, async () => {
  const { docx, run } = await import('./officegen.mjs');
  const make = async t => Buffer.from(await docx(PZ, [run(t)]));
  const ui = await open();
  await ui.load([{ name: '架空①.docx', data: await make('出席者：山田 太郎、鈴木 花子') }, { name: '架空②.docx', data: await make('担当：山田 太郎') }]);
  ui.click('[data-a=go2]'); await wait(1200);
  const conv = () => ui.$('converted').textContent;
  const show = async i => { const sel = ui.$('fileSel'); sel.value = String(i); ui.change(sel); await wait(400); };
  await show(0);
  assert.ok(!conv().includes('山田'));
  const box = [...ui.d.querySelectorAll('[data-cand]')].find(x => x.dataset.cand === '山田太郎');
  box.checked = false; ui.change(box); await wait(800);
  assert.ok(conv().includes('山田 太郎'), '①では残す');
  assert.ok(!conv().includes('鈴木'), 'ほかの名前は置き換えたまま');
  await show(1);
  assert.ok(!conv().includes('山田'), '②では置き換える');
  assert.ok([...ui.d.querySelectorAll('[data-cand]')].find(x => x.dataset.cand === '山田太郎').checked, '②のチェックは付いたまま');
  // 保存したファイルでも同じ。注意は①だけに出る
  ui.click('[data-a=go3]'); await wait(1500);
  assert.match(ui.$('checks0').textContent, /置き換えないことにした名前の候補があります（山田 太郎）/);
  assert.doesNotMatch(ui.$('checks1').textContent, /置き換えないことにした/);
  const c = ui.$('confirmed'); c.checked = true; ui.change(c);
  ui.click('#save'); await wait(1200);
  const files = await PZ.unzip(await ui.saved());
  const texts = await Promise.all([...files].map(async f => textOf(PZ, await PZ.unzip(f.data))));
  assert.match(texts[0], /山田 太郎/);
  assert.doesNotMatch(texts[1], /山田/);
  assert.deepEqual(ui.errors, []);
});

test('複数ファイルの保存画面：20件でもファイルごとに1行で、注意が必要なファイルだけ開く', { skip }, async () => {
  const { docx, run } = await import('./officegen.mjs');
  const ui = await open();
  const csvs = Array.from({ length: 19 }, (_, i) => ({ name: `架空${String(i + 1).padStart(2, '0')}.csv`, data: new TextEncoder().encode(`氏名,電話\n${['佐藤','高橋','田中','伊藤','渡辺'][i%5]} ${['一郎','二郎','三郎','四郎'][i%4]},090-0555-01${String(i).padStart(2, '0')}\n`) }));
  const word = { name: '架空メモ.docx', data: Buffer.from(await docx(PZ, [run('出席者：山田 太郎')])) };
  await ui.load([word, ...csvs]);
  ui.click('[data-a=go2]'); await wait(3000);
  const box = [...ui.d.querySelectorAll('[data-cand]')].find(x => x.dataset.cand === '山田太郎');
  box.checked = false; ui.change(box); await wait(3000);
  ui.click('[data-a=go3]'); await wait(6000);
  const cards = [...ui.d.querySelectorAll('details.filecard')];
  assert.equal(cards.length, 20);
  for (const c of cards) assert.match(c.querySelector('summary').textContent, /チェック完了|確認が必要（\d+件）|修正が必要（\d+か所）|保存できません/, '1行の要約');
  assert.ok(cards[0].open, '外した名前があるWordは開く');
  assert.deepEqual(cards.slice(1).filter(c => c.open).map(c => c.querySelector('summary').textContent), [], 'ほかは閉じている');
  assert.deepEqual(ui.errors, []);
});
