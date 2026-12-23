// v0.4.14：「担当：」などの後ろの偽名に「様」「氏」などが付いていても、残った名前として知らせないことを確かめる。データはすべて架空
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ } from './load.mjs';
import { xlsx, docx, run } from './officegen.mjs';
import { open, skip, wait } from './ui-helper.mjs';

const PZ = loadPZ();
const HONOR = ['様', '氏', '殿', '君', 'さん', 'さま', 'くん', 'ちゃん'];
const session = () => { const s = new PZ.Session(); s.persons.set('山田太郎', { sei: '小島', mei: '由美' }); return s; };

test('見出しの後ろの偽名は、どの敬称が付いても知らせない', () => {
  const find = PZ.makeLeftNameFinder(session());
  for (const label of ['担当：', '担当者: ', '氏名：', '報告者：総務課 ']) for (const name of ['小島由美', '小島 由美', '小島　由美', '小島']) for (const h of ['', ...HONOR, '様宛', '様分'])
    assert.deepEqual([...find(label + name + h)], [], label + name + h);
});
test('置き換えないと決めた名前と、名簿にある名前（別の確認で数える）も、敬称付きで知らせない', () => {
  const s = new PZ.Session(); s.addKnown({ key: '早乙女麗香', sei: '早乙女', mei: '麗香' });
  const find = PZ.makeLeftNameFinder(s, new Set(['綾小路隼']));
  for (const h of HONOR) for (const n of ['綾小路隼', '綾小路 隼', '早乙女麗香']) assert.deepEqual([...find(`担当：${n}${h}`)], [], n + h);
});
test('偽名と同じ文書でも、本当に残った名前は今までどおり知らせる', () => {
  const find = PZ.makeLeftNameFinder(session());
  for (const [t, want] of [['担当：東雲千鶴様', '東雲千鶴'], ['担当者：東雲 千鶴氏', '東雲 千鶴'], ['担当者：綾小路 隼', '綾小路 隼'], ['東雲 千鶴さん', '東雲 千鶴'], ['担当：小島由美様、報告者：東雲千鶴様', '東雲千鶴'], ['担当：小島君江', '小島君江'], ['担当：綾小路 隼、小島由美様', '綾小路 隼']])
    assert.deepEqual([...find(t)], [want], t);
  for (const t of ['担当：営業課長', '担当者：総務部長', '担当：経理課長様', '担当：総務課様']) assert.deepEqual([...find(t)], [], t);
});

test('名前の代わりに付けた記号（人物0001）は、見出しの後ろでも知らせない', () => {
  const find = PZ.makeLeftNameFinder(session());
  for (const t of ['担当：人物0001様', '担当者：人物0012', '氏名：総務課 人物0003さん']) assert.deepEqual([...find(t)], [], t);
  assert.deepEqual([...find('担当：人物0001様、報告者：東雲千鶴')], ['東雲千鶴']);
});

const TEXT = '担当：山田太郎様\n担当者：鈴木 花子氏\n連絡者：佐藤健一殿';
test('画面：貼り付けのサンプルと敬称付きの担当者で、どの置き換え方でも誤って知らせない', { skip }, async () => {
  const a = await open();
  [...a.d.querySelectorAll('button')].find(b => /文章を貼り付ける/.test(b.textContent)).click(); await wait(200);
  a.click('[data-a=example]'); await wait(500);
  assert.match(a.$('original').value, /担当：山田太郎様/);
  assert.match(a.$('pasteNote').textContent, /^自動検出には見落としがあります/);
  const put = async t => { a.$('original').value = t; a.$('original').dispatchEvent(new a.w.Event('input', { bubbles: true })); await wait(500); return a.$('pasteNote').textContent; };
  for (const mode of ['ai', 'names', 'code', 'all']) {
    a.click(`[data-mode=${mode}]`); await wait(300);
    assert.equal(a.d.querySelector(`[data-mode=${mode}]`).getAttribute('aria-pressed'), 'true');
    assert.match(await put(TEXT), /^自動検出には見落としがあります/, mode);
    assert.match(a.$('converted').textContent, /担当：.+様/);
    assert.ok(!/山田|鈴木|佐藤/.test(a.$('converted').textContent), mode);
  }
  assert.match(await put(TEXT + '\n担当：東雲千鶴様'), /^名前らしい文字が残っています：東雲千鶴。/);
  assert.deepEqual(a.errors, []);
});
for (const [kind, name, make] of [
  ['Word', '記録.docx', () => docx(PZ, TEXT.split('\n').map(t => run(t)))],
  ['Excel', '名簿.xlsx', () => xlsx(PZ, [['氏名', '備考'], ...TEXT.split('\n').map((t, i) => [['山田 太郎', '鈴木 花子', '佐藤 健一'][i], t])])],
]) test(`画面：${kind} の「担当：（名前）様」を置き換えたあと、偽名を残りとして知らせない`, { skip }, async () => {
  const a = await open();
  await a.load([{ name, data: await make() }]);
  a.click('[data-a=go2]'); await wait(600); a.click('[data-a=go3]'); await wait(1200);
  assert.ok(!/名前らしい文字/.test(a.$('main').textContent), a.$('main').textContent);
  assert.deepEqual(a.errors, []);
});
