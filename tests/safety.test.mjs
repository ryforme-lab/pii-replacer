// 安全性の確認（高1〜高9）。架空のファイルを画面で処理し、保存したファイルを読み直して確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, textOf } from './load.mjs';
import { open, skip, wait } from './ui-helper.mjs';
import { docx, xlsx, run } from './officegen.mjs';

const PZ = loadPZ();
const bytes = async p => Buffer.from(await p);
const utf8 = s => new TextEncoder().encode(s);

// 読み込み → （置き換え方を選ぶ）→ 要確認のセルを空欄にして解決 → 保存。保存したバイト列と画面の文を返す
async function flow(files, { mode, resolve = false } = {}) {
  const ui = await open();
  await ui.load(files); ui.click('[data-a=go2]'); await wait(1200);
  if (mode) { ui.click(`[data-a=mode][data-mode=${mode}]`); await wait(900); }
  const flag = Number((ui.$('flag')?.textContent.match(/\d+/) || [0])[0]);
  const flagged = [];
  if (flag && resolve) {
    ui.click('[data-a=flag]'); await wait(300);
    for (let k = 0; k < 10; k++) {
      const c = ui.d.querySelector('td.issue button[data-a=cell]'); if (!c) break;
      flagged.push(c.textContent); c.click(); await wait(30);
      ui.$('edited').value = ''; ui.click('#dialog [data-a=apply]'); await wait(800);
    }
  }
  const filename = () => ui.$('filename0')?.value;
  ui.click('[data-a=go3]'); await wait(1500);
  const main = ui.d.querySelector('main').textContent.replace(/\s+/g, ' ');
  const canSave = !!ui.$('confirmed');
  const out = canSave ? await ui.confirmAndSave() : null;
  assert.deepEqual(ui.errors, []);
  return { ui, flag, flagged, main, out, canSave, filename: filename() };
}
const officeText = async out => textOf(PZ, await PZ.unzip(out));

test('高1・高4・高5・高8・高9：Word の秘密情報・メールのリンク・文書情報を消し、既定の名前で保存する', { skip }, async () => {
  const word = await bytes(docx(PZ, [
    run('出席者：山田 太郎'),
    '<w:r><w:t>APIキー：</w:t><w:br/><w:t>SAMPLEKEY_fake_123</w:t></w:r>',
    run('パスワード：Blue Sky Sample'),
    '<w:hyperlink r:id="rId9">' + run('連絡はこちら') + '</w:hyperlink>',
  ], { rId9: 'mailto:yamada.taro@example.com' }));
  const r = await flow([{ name: '架空メモ.docx', data: word }]);
  assert.match(r.filename, /^置換済み_001(\.docx)?$/, '高9：既定の名前');
  assert.equal(r.ui.downloads.at(-1).name, '置換済み_001.docx');
  const t = await officeText(r.out);
  assert.ok(!t.includes('SAMPLEKEY_fake_123'), '高1：改行の後のAPIキーも消す');
  assert.ok(!/Blue|Sky|Sample/.test(t), '高8：空白を含むパスワードを全部消す');
  assert.ok(!/mailto|example\.com/.test(t), '高4：メールのリンク先を消す');
  assert.ok(t.includes('連絡はこちら'), 'リンクの表示文字は残す');
  assert.ok(!t.includes('架空 作成者') && !t.includes('架空の名簿'), '高5：作成者・タイトルを消す');
  assert.ok(!t.includes('山田'), '名前を置き換える');
  assert.match(r.main, /文書プロパティを削除しました/);
});

test('高4・高5・高6・高8：Excel のリンクと文書情報を消し、数式だけの名前・半角カナの名前は要確認にする', { skip }, async () => {
  const book = await bytes(xlsx(PZ, [
    ['氏名', 'メール', '備考'],
    ['山田 太郎', 'yamada.taro@example.com', 'パスワード：Blue Sky Sample'],
    ['鈴木 花子', 'suzuki@example.com', ''],
    [{ f: '"高橋"&" 一郎"' }, '', ''],
    ['ﾔﾏﾀﾞ ﾀﾛｳ', '', ''],
    ['山田太郎（代理）', '', ''],
  ], { links: { B2: 'mailto:yamada.taro@example.com' }, drawing: true }));
  // 要確認のセルが残っている間は保存できない
  const blocked = await flow([{ name: '架空名簿.xlsx', data: book }], { mode: 'all' });
  assert.equal(blocked.flag, 2);
  assert.ok(!blocked.canSave, '要確認が残っていると保存できない');
  assert.match(blocked.main, /自動で置き換えられなかったセルがあります/);
  // 要確認を解決すると保存でき、読み直しても元の値が残らない
  const r = await flow([{ name: '架空名簿.xlsx', data: book }], { mode: 'all', resolve: true });
  assert.deepEqual(r.flagged.map(x => x.trim()), ['（数式・計算結果なし）', 'ﾔﾏﾀﾞ ﾀﾛｳ'], '高5の数式だけの名前と高6の半角カナ');
  const t = await officeText(r.out);
  assert.ok(!/mailto|example\.com/.test(t), '高4：リンク先とメールを消す');
  assert.ok(!/<hyperlinks/.test(t), 'リンクの参照元も外す');
  assert.ok(!t.includes('架空 作成者'), '高5：作成者を消す');
  assert.ok(!/Blue|Sky|Sample/.test(t), '高8');
  assert.ok(!/山田|鈴木|高橋|ﾔﾏﾀﾞ/.test(t), '名前が残らない');
  assert.match(t, /（代理）/, '「（代理）」の付いた名前も置き換え、付け足しの文字は残す');
  assert.match(r.main, /シート名に名前が入っていれば/, '高5：シート名の注意');
  assert.match(r.main, /図形やグラフの文字/, '高5：図形の注意');
});

test('高3：電話番号が別の列の文中にもあると、列の順番にかかわらず知らせる', { skip }, async () => {
  for (const order of [['氏名', '電話', '所属'], ['氏名', '所属', '電話']]) {
    const rows = [{ 氏名: '山田 太郎', 電話: '090-0555-0101', 所属: '総務課（090-0555-0101）' }, { 氏名: '鈴木 花子', 電話: '090-0555-0102', 所属: '企画課' }];
    const csv = order.join(',') + '\n' + rows.map(x => order.map(k => x[k]).join(',')).join('\n') + '\n';
    const r = await flow([{ name: '架空連絡先.csv', data: utf8(csv) }], { mode: 'all' });
    const out = new TextDecoder().decode(r.out);
    const left = out.includes('090-0555-0101');
    assert.ok(!left || /置き換えたはずの元の値が、保存するファイルの中にまだ/.test(r.main), order.join('・') + '：残るなら必ず知らせる');
    assert.ok(!out.includes('090-0555-0102'), '電話の列は置き換える');
  }
});

test('高7：見出しのないCSVも全員を置き換え、引用符の中のタブがあってもカンマ区切りと判断する', { skip }, async () => {
  let r = await flow([{ name: '架空.csv', data: utf8('山田 太郎,0120555001,総務課\n鈴木 花子,0120555002,企画課\n高橋 一郎,0120555003,情報課\n') }]);
  let out = new TextDecoder().decode(r.out);
  assert.equal(out.split('\n').filter(Boolean).length, 3, '1行目もデータとして残す');
  assert.ok(!/山田|鈴木|高橋/.test(out), '3人とも置き換える');
  r = await flow([{ name: '架空タブ.csv', data: utf8('番号,氏名,備考\n1,山田 太郎,"A\tB"\n2,鈴木 花子,"C\tD"\n') }]);
  out = new TextDecoder().decode(r.out);
  assert.match(out, /^番号,氏名,備考\n1,[^,]+,"A\tB"\n2,[^,]+,"C\tD"\n$/, 'カンマ区切りのまま');
  assert.ok(!/山田|鈴木/.test(out));
});

test('画面でも、CSVの備考の姓名と所属の列の中の電話番号を置き換えて保存する', { skip }, async () => {
  const csv = utf8('氏名,所属,電話,備考\r\n山田 太郎,企画課（直通 090-0555-0777）,090-0555-0101,鈴木 花子さんから引継ぎ\r\n');
  const ui = await open();
  await ui.load([{ name: '架空の名簿.csv', data: csv }]); ui.click('[data-a=go2]'); await wait(1200);
  ui.click('[data-a=mode][data-mode=all]'); await wait(900);
  ui.click('[data-a=go3]'); await wait(1500);
  const out = new TextDecoder().decode(await ui.confirmAndSave());
  for (const v of ['山田', '鈴木 花子', '090-0555-0777', '090-0555-0101']) assert.ok(!out.includes(v), v + ' が残る');
  assert.match(out, /企画課（直通 \d{3}-\d{4}-\d{4}）/);
  assert.deepEqual(ui.errors, []);
});

test('残っている値は、保存画面にシート・セル・列名つきで場所を出す（名前は画面だけ）', { skip }, async () => {
  const csv = '氏名,担当者,電話\n山田 太郎,鈴木 花子,090-0555-0101\n鈴木 花子,山田 太郎,090-0555-0102\n';
  const ui = await open();
  await ui.load([{ name: '架空担当.csv', data: utf8(csv) }]); ui.click('[data-a=go2]'); await wait(1200);
  const sel = [...ui.d.querySelectorAll('select[data-column]')].find(s => /担当者/.test(s.getAttribute('aria-label')));
  assert.ok(sel, '担当者の列の選択がある');
  sel.value = 'keep'; ui.change(sel); await wait(900);
  ui.click('[data-a=go3]'); await wait(1500);
  const main = ui.d.querySelector('main').textContent.replace(/\s+/g, ' ');
  assert.match(main, /修正が必要.*置き換えたはずの元の値が、まだ 2 か所に残っています/);
  assert.match(main, /残っている場所（2か所）/);
  assert.match(main, /B2（担当者・そのままにした列）：鈴木 花子（名前）/);
  assert.match(main, /B3（担当者・そのままにした列）：山田 太郎（名前）/);
  assert.match(main, /「そのまま」にした列（「.+」シートの「担当者」列）に同じ値があります/);
  assert.equal(ui.d.querySelectorAll('[data-a=jump]').length, 2, 'セルごとに「このセルを確認」がある');
  assert.deepEqual(ui.errors, []);
});
