import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded } from './load.mjs';

const PZ = loadPZ();

test('辞書：姓・名に重複がなく、よみがひらがな', () => {
  for (const list of [PZ.SURNAMES, PZ.MALE, PZ.FEMALE]) {
    const keys = list.map(x => x.k);
    assert.equal(new Set(keys).size, keys.length, '重複がある');
    for (const x of list) assert.match(x.r, /^[ぁ-ゖー]+$/, `${x.k} のよみ`);
  }
  assert.ok(PZ.SURNAMES.length >= 280);
  assert.ok(PZ.MALE.length + PZ.FEMALE.length >= 340);
  const female = new Set(PZ.FEMALE.map(x => x.k));
  assert.equal(PZ.MALE.filter(x => female.has(x.k)).length, 0, '男女両方にある名がある');
});

test('名前の解釈：空白の種類を覚える・名前でないものは弾く', () => {
  assert.deepEqual({ ...PZ.parseName('山田 太郎') }, { sei: '山田', mei: '太郎', sep: ' ', key: '山田太郎', dict: true });
  assert.equal(PZ.parseName('鈴木\u3000花子').sep, '\u3000');
  const p = PZ.parseName('高橋一郎');
  assert.equal(p.sei, '高橋'); assert.equal(p.mei, '一郎'); assert.equal(p.sep, '');
  for (const v of ['総務課', '情報セキュリティ研修', '2026-05-10', '課長', '青葉市在住', '']) assert.equal(PZ.parseName(v), null, v);
  // 名前によく使う字を誤って弾かない
  for (const v of ['田中 美咲', '中村 誠', '村上 春香', '前田 健', '日高 守']) assert.ok(PZ.parseName(v), v);
});

test('同じ人には同じ偽名・姓は重ならない・元の名前とかぶらない', () => {
  const s = new PZ.Session(seeded(7));
  s.addKnown({ sei: '佐藤', mei: '一郎', key: '佐藤一郎' });
  const a = s.fakeFor('山田', '太郎', 'm');
  assert.equal(s.fakeFor('山田', '太郎', 'm'), a);
  const b = s.fakeFor('鈴木', '花子', 'f');
  assert.notEqual(a.sei, b.sei);
  assert.notEqual(a.sei, '佐藤', '元データにある姓を偽名に使わない');
  // 同じ元の姓は同じ偽の姓（家族などのつながりを保つ）
  assert.equal(s.fakeFor('山田', '花子', 'f').sei, a.sei);
  // 性別の指定どおり
  assert.ok(PZ.MALE.some(x => x.k === a.mei));
  assert.ok(PZ.FEMALE.some(x => x.k === b.mei));
});

test('文章の置き換え：空白を保つ・名字だけも・地名は巻き込まない', () => {
  const s = new PZ.Session(seeded(3));
  s.addKnown({ sei: '山田', mei: '太郎', key: '山田太郎' });
  const m = PZ.buildMatcher(s.known, {});
  const out = PZ.replaceText('山田 太郎、山田\u3000太郎、山田太郎。山田さんへ。中山道。', m, s);
  const f = s.persons.get('山田太郎');
  assert.equal(out, `${f.sei} ${f.mei}、${f.sei}\u3000${f.mei}、${f.sei}${f.mei}。${f.sei}さんへ。中山道。`);
  // 敬称つきのときだけ
  const m2 = PZ.buildMatcher(s.known, { honorOnly: true });
  assert.equal(PZ.replaceText('山田と山田課長', m2, s), `山田と${f.sei}課長`);
});

test('候補探し：手がかり（様・担当：）と辞書、誤検出しにくい', () => {
  const s = new PZ.Session(seeded(1));
  const text = '森本 由紀様から連絡。担当者：田中 美咲。会場は中山道沿い。総務課長が出席。佐々木翔も同席。';
  const g = PZ.groupCandidates(PZ.findCandidates(text, s));
  const keys = g.map(x => x.key);
  for (const k of ['森本由紀', '田中美咲', '佐々木翔']) assert.ok(keys.includes(k), k);
  for (const k of ['中山道', '総務課長', '総務']) assert.ok(!keys.includes(k), k);
});

test('カナの書き方（全角・半角・ひらがな、空白）を合わせる', () => {
  assert.equal(PZ.kanaStyle('ヤマダ タロウ'), 'kata');
  assert.equal(PZ.kanaStyle('ﾔﾏﾀﾞ'), 'half');
  assert.equal(PZ.kanaStyle('やまだ'), 'hira');
  assert.equal(PZ.renderKana('さとう', 'kata'), 'サトウ');
  assert.equal(PZ.renderKana('さとう', 'half'), 'ｻﾄｳ');
  assert.equal(PZ.renderKana('じゅんぺい', 'half'), 'ｼﾞｭﾝﾍﾟｲ');
});

test('zip：書き出して読み直すと同じ中身', async () => {
  const entries = [{ name: 'a.txt', data: PZ.enc('こんにちは') }, { name: 'フォルダ/b.xml', data: PZ.enc('<x>' + 'あ'.repeat(5000) + '</x>') }];
  const back = await PZ.unzip(await PZ.zip(entries));
  assert.deepEqual(Array.from(back, e => e.name), entries.map(e => e.name));
  assert.equal(PZ.dec(back[1].data), PZ.dec(entries[1].data));
  assert.equal(PZ.crc32(PZ.enc('123456789')) >>> 0, 0xcbf43926);
});
