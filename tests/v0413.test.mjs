// v0.4.13：ピボットテーブルを更新した人の名前、Excel のリンク画像・外部ブックのフォルダを残さないこと、
// 敬称の前などに残った名前らしい文字を「確認が必要」で知らせることを確かめる。データはすべて架空
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPZ, root } from './load.mjs';
import { xlsx, docx, run } from './officegen.mjs';
import { open, skip, wait } from './ui-helper.mjs';

const PZ = loadPZ();
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
const get = (es, n) => PZ.dec(es.find(x => x.name === n).data);
const book = async (extra = []) => [...await PZ.unzip(await xlsx(PZ, [['氏名', '件数'], ['山田 太郎', 1]])), ...extra.map(([name, x]) => ({ name, data: PZ.enc(x) }))];
const rels = list => `<Relationships xmlns="${PR}">${list.map(([type, target, mode], i) => `<Relationship Id="rId${i + 1}" Type="${R}/${type}" Target="${target}"${mode === '' ? '' : ' TargetMode="External"'}/>`).join('')}</Relationships>`;

test('ピボットテーブルを最後に更新した人の名前（refreshedBy）を外す。ほかの設定は残す', async () => {
  const def = a => `<pivotCacheDefinition xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}" r:id="rId1" refreshedBy="${a}" refreshedDate="46000.5" recordCount="1"><cacheSource type="worksheet"><worksheetSource ref="A1:B2" sheet="名簿"/></cacheSource></pivotCacheDefinition>`;
  const es = await book([['xl/pivotCache/pivotCacheDefinition1.xml', def('KAKUU Taro')], ['xl/pivotCache/pivotCacheDefinition2.xml', def('架空 &amp; 太郎')]]);
  const out = PZ.cleanOfficeParts(es);
  for (const n of [1, 2]) {
    const x = get(out.entries, `xl/pivotCache/pivotCacheDefinition${n}.xml`);
    assert.ok(!/refreshedBy|KAKUU|架空/.test(x), x);
    assert.match(x, /r:id="rId1" refreshedDate="46000\.5" recordCount="1"><cacheSource type="worksheet">/);
  }
  assert.ok(out.notes.some(n => /最後に更新した人の名前を 2 件/.test(n)), out.notes.join());
  assert.ok(!PZ.cleanOfficeParts(await book()).notes.some(n => /更新した人|ファイルの場所/.test(n)), 'なければ知らせない');
});

test('Excel のリンク画像・外部ブックは、どの書き方のフォルダも消してファイル名だけにする', async () => {
  const link = [['externalLinkPath', 'file:///C:\\Users\\kakuu.taro\\架空課\\別冊.xlsx'], ['externalLinkPath', '/Users/kakuu.taro/Documents/別冊2.xlsx'], ['externalLinkPath', '架空課/別冊3.xlsx'],
    ['externalLinkPath', '..\\架空課\\別冊4.xlsx'], ['externalLinkPath', '別冊5.xlsx'], ['externalLinkPath', 'file:///\\\\kakuu-sv\\架空課\\$&amp;別冊6.xlsx'], ['externalLinkPath', 'https://example.invalid/a/b.xlsx']];
  const es = await book([['xl/drawings/_rels/drawing9.xml.rels', rels([['image', 'file:///C:\\Users\\kakuu.taro\\架空課\\ロゴ.png'], ['image', '../media/image1.png', '']])], ['xl/externalLinks/_rels/externalLink1.xml.rels', rels(link)]]);
  const out = PZ.cleanOfficeParts(es);
  for (const e of out.entries) assert.ok(!/kakuu|架空課|file:|Users/.test(PZ.dec(e.data)), e.name);
  const target = n => [...get(out.entries, n).matchAll(/Target="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(target('xl/drawings/_rels/drawing9.xml.rels'), ['ロゴ.png', '../media/image1.png'], 'ブックの中の画像は変えない');
  assert.deepEqual(target('xl/externalLinks/_rels/externalLink1.xml.rels'), ['別冊.xlsx', '別冊2.xlsx', '別冊3.xlsx', '別冊4.xlsx', '別冊5.xlsx', '$&amp;別冊6.xlsx', 'https://example.invalid/a/b.xlsx']);
  assert.ok(out.notes.some(n => /ファイルの場所（フォルダのパス）の記録を 6 件削除/.test(n)), out.notes.join());
  assert.ok(!out.warnings.some(w => /ファイルの場所/.test(w)), 'パスが残っているとは知らせない');
  assert.ok(out.warnings.some(w => /外部ファイルやウェブへの参照/.test(w)), 'リンクがあることは今までどおり知らせる');
});

test('敬称の前や「担当者：」の後ろに残った、辞書にない名前を見つける', () => {
  const find = PZ.makeLeftNameFinder(new PZ.Session());
  for (const [t, want] of [['東雲 千鶴さんより報告', '東雲 千鶴'], ['東雲千鶴様', '東雲千鶴'], ['担当者：綾小路 隼', '綾小路 隼'], ['氏名： 早乙女 麗香', '早乙女 麗香'], ['総務課 東雲さん', '東雲'], ['長谷部氏と', '長谷部'], ['鷹取 しんのすけくん', '鷹取 しんのすけ'], ['担当者：東雲 千鶴さん', '東雲 千鶴']])
    assert.deepEqual([...find(t)], [want], t);
});
test('敬称が付く普通の言葉や、部署・会社は名前として知らせない', () => {
  const find = PZ.makeLeftNameFinder(new PZ.Session());
  for (const t of ['お客様', '皆様', '関係各位様', 'ご担当者様', '患者さん', '看護師さん', 'お母さん', 'ご主人様', '製品仕様', '同様に', '様々な様子と様式', '多様な模様', '宮殿と沈殿', '殿堂', '氏名：未定', '担当：総務課', '担当者：別紙参照', '摂氏20度', '諸君', '総務部長様', '八百屋さん', '株式会社架空様', '会議 みなさん', '氏名\n東雲'])
    assert.deepEqual([...find(t)], [], t);
});
test('付けた偽名と、置き換えないと決めた名前は知らせない', () => {
  const s = new PZ.Session(); s.addKnown({ key: '東雲千鶴', sei: '東雲', mei: '千鶴' });
  const p = { sei: '架橋', mei: '空子' }; s.persons.set('東雲千鶴', p);
  const find = PZ.makeLeftNameFinder(s);
  for (const t of [`${p.sei} ${p.mei}さん`, `総務課${p.sei}${p.mei}様`, `${p.sei}さん`, `担当者：${p.sei} ${p.mei}`]) assert.deepEqual([...find(t)], [], t);
  assert.deepEqual([...PZ.makeLeftNameFinder(new PZ.Session(), new Set(['綾小路隼']))('綾小路 隼さん')], []);
});

test('画面：Word だけを読み込んだとき、残った名前の場所を「確認が必要」で知らせ、名前を追加すると消える', { skip }, async () => {
  const a = await open();
  await a.load([{ name: '記録.docx', data: await docx(PZ, [run('東雲 千鶴さんより報告があった。'), run('担当者：綾小路 隼'), run('お客様と山田 太郎さんが出席')]) }]);
  a.click('[data-a=go2]'); await wait(600); a.click('[data-a=go3]'); await wait(1200);
  const main = a.$('main').textContent;
  assert.match(main, /名前らしい文字が 2 か所残っています/); assert.match(main, /第1段落：東雲 千鶴（名前）/); assert.match(main, /第2段落：綾小路 隼（名前）/);
  assert.ok(!/修正が必要/.test(main)); assert.ok(!/名簿にある名字や読みと同じ文字/.test(main));
  a.click('[data-a=go2]'); await wait(600);
  for (const n of ['東雲 千鶴', '綾小路 隼']) { a.$('addName').value = n; a.click('[data-a=addName]'); await wait(500); }
  a.click('[data-a=go3]'); await wait(1200);
  assert.ok(!/名前らしい文字/.test(a.$('main').textContent));
  const doc = get(await PZ.unzip(await a.confirmAndSave()), 'word/document.xml');
  assert.ok(!/東雲|千鶴|綾小路|山田/.test(doc)); assert.deepEqual(a.errors, []);
});
test('画面：Excel の備考に残った名前はセルの場所を示す。名前を残す置き換え方では知らせない', { skip }, async () => {
  const a = await open();
  await a.load([{ name: '名簿.xlsx', data: await xlsx(PZ, [['氏名', '備考'], ['山田 太郎', '東雲 千鶴さんへ連絡'], ['鈴木 花子', 'お客様対応']]) }]);
  a.click('[data-a=go2]'); await wait(600); a.click('[data-a=go3]'); await wait(1200);
  const li = [...a.d.querySelectorAll('.leaklist li')];
  assert.equal(li.length, 1); assert.match(li[0].textContent, /「名簿」シート B2（備考）：東雲 千鶴（名前）.*このセルを確認/);
  assert.deepEqual(a.errors, []);
  const s = new PZ.Session(), es = await PZ.unzip(await docx(PZ, [run('東雲 千鶴さん')]));
  assert.equal(PZ.leakScan(es, s).length, 0); assert.equal(PZ.leakScan(es, s, null, { honor: true }).length, 1);
});
test('画面：貼り付けでは、残った名前をコピーの前に知らせる', { skip }, async () => {
  const a = await open();
  [...a.d.querySelectorAll('button')].find(b => /文章を貼り付ける/.test(b.textContent)).click(); await wait(200);
  const put = async t => { a.$('original').value = t; a.$('original').dispatchEvent(new a.w.Event('input', { bubbles: true })); await wait(500); return a.$('pasteNote').textContent; };
  assert.match(await put('東雲 千鶴さんと山田 太郎さんが出席'), /^名前らしい文字が残っています：東雲 千鶴。/);
  assert.match(await put('山田 太郎さんが出席'), /^自動検出には見落としがあります/);
});
test('README に入手の手順と、辞書にない名前の扱いがある', () => {
  const t = readFileSync(join(root, 'README.md'), 'utf8');
  assert.ok(t.indexOf('## 入手方法') > 0 && t.indexOf('## 入手方法') < t.indexOf('## 使い方'));
  assert.match(t, /\(dist\/pii-replacer\.zip\)/); assert.match(t, /「すべて展開」/);
  assert.ok(!t.includes('敬称やよくある名前から探します'));
});
