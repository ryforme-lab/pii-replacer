// 列の判定・値の判定・文章の中の個人情報の置き換え
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPZ, seeded, fixture } from './load.mjs';

const PZ = loadPZ();
const TODAY = new Date(2026, 11, 20);

test('見出しのキーワード：含む・完全一致・前方一致・後方一致・英単語', () => {
  assert.ok(PZ.kwTest('担当者氏名', '氏名'));
  assert.ok(PZ.kwTest('姓', '=姓'));
  assert.ok(!PZ.kwTest('姓名', '=姓'));
  assert.ok(PZ.kwTest('No.', '^No'));
  assert.ok(PZ.kwTest('管理番号', '番号$'));
  assert.ok(PZ.kwTest('E-mail Address', 'email') || PZ.kwTest('Email Address', 'email'));
  assert.ok(!PZ.kwTest('Thumbnail', 'mail'), '英字は単語として比べる');
});

test('見出しから列の中身を判定する（日本語・英語）', () => {
  const cases = {
    '氏名': 'full', '職員名': 'full', 'Name': 'full', '姓': 'sei', 'First Name': 'mei', 'フリガナ': 'kanaFull',
    '電話番号': 'phone', 'FAX': 'phone', 'Phone': 'phone', 'メールアドレス': 'email', 'E-mail': 'email',
    '郵便番号': 'postal', '住所': 'address', '生年月日': 'birth', 'Date of Birth': 'birth', '職員番号': 'id', 'Employee ID': 'id',
    'マイナンバー': 'mynumber', '口座番号': 'bank', 'カード番号': 'card', 'パスワード': 'secret', 'Password': 'secret', 'API Key': 'secret',
    '所属': 'org', '部・課': 'org', '役職': 'position', '性別': 'gender',
  };
  for (const [h, role] of Object.entries(cases)) assert.equal(PZ.headerRole(h), role, h);
  assert.notEqual(PZ.headerRole('会社名'), 'full', '会社名は人名ではない');
});

test('値の判定：メール・電話・郵便番号・住所・カード（Luhn）・マイナンバー（検査数字）・秘密情報', () => {
  assert.ok(PZ.isEmail('a.b@example.com')); assert.ok(!PZ.isEmail('a@b'));
  assert.ok(PZ.isPhone('090-0123-4567')); assert.ok(PZ.isPhone('090-1234-5678')); assert.ok(!PZ.isPhone('2026-12-20'));
  assert.ok(PZ.isPostal('123-0001'));
  assert.ok(PZ.isAddress('架空県青葉市本町1-2-3'));
  assert.ok(PZ.isCard('4111 1111 1111 1111')); assert.ok(!PZ.isCard('4111 1111 1111 1112'));
  assert.ok(PZ.isMyNumber('123456789018')); assert.ok(!PZ.isMyNumber('123456789012'));
  assert.ok(PZ.isSecretValue('-----BEGIN PRIVATE KEY-----'));
  assert.ok(PZ.isSecretValue('ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'));
  assert.ok(!PZ.isSecretValue('総務課'));
});

test('住所を市区町村までにする・生年月日を年代にする（和暦・シリアル値・1904年基準）', () => {
  assert.equal(PZ.cityOf('架空県青葉市本町1-2-3'), '架空県青葉市');
  assert.equal(PZ.cityOf('架空県青葉市本町1-1'), '架空県青葉市');
  assert.equal(PZ.ageBand('1985/4/2', false, false, TODAY), '40代');
  assert.equal(PZ.ageBand('昭和60年4月2日', false, false, TODAY), '40代');
  assert.equal(PZ.ageBand('平成13年1月15日', false, false, TODAY), '20代');
  assert.equal(PZ.ageBand('31139', true, false, TODAY), '40代'); // 1985-04-02
  assert.equal(PZ.ageBand(String(31139 - 1462), true, true, TODAY), '40代'); // 1904年基準でも同じ日
  assert.equal(PZ.ageBand('2020/1/1', false, false, TODAY), '10歳未満');
  assert.equal(PZ.ageBand('不明', false, false, TODAY), '');
});

test('ダミーの電話・メール・番号：同じ値には同じダミー、元の書き方を保つ', () => {
  const s = new PZ.Session(seeded(3));
  const p1 = s.dummyPhone('090-0123-4567');
  assert.match(p1, /^00\d-\d{4}-\d{4}$/, '00で始まる（実在しにくい）・区切りを保つ');
  assert.equal(s.dummyPhone('090-0123-4567'), p1);
  assert.match(s.dummyEmail('taro@example.org'), /^user\d{4}@example\.jp$/);
  const id = s.dummyId('A1001');
  assert.match(id, /^A\d{4}$/); assert.notEqual(id, 'A1001');
  assert.equal(s.dummyId('A1001'), id);
});

test('ローマ字の名前も偽名にする', () => {
  assert.equal(PZ.toRomaji('やまだ'), 'yamada');
  const s = new PZ.Session(seeded(2));
  const f = PZ.latinFake('Taro Yamada', s, '');
  assert.match(f, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.notEqual(f, 'Taro Yamada');
  assert.equal(PZ.latinFake('Taro Yamada', s, ''), f, '同じ人には同じ偽名');
  assert.match(PZ.latinFake('YAMADA Taro', s, ''), /^[A-Z]+ [A-Z][a-z]+$/, '大文字の姓・順番を保つ');
});

const SAMPLE = '担当の連絡先：090-0123-4567、taro@example.org。〒123-0001 架空県青葉市本町1-2-3。社員番号：12345。生年月日：昭和60年4月2日。口座番号：1234567。'
  + 'マイナンバー 123456789018、カード 4111 1111 1111 1111。password: Passw0rd!。会議は青葉市で行います。予算は12,000円、日付は2026年4月1日。';

test('文章の中：種類ごとに置き換える・関係ない数字や地名はそのまま', () => {
  const s = new PZ.Session(seeded(1));
  const all = { phone: 'dummy', email: 'dummy', postal: 'clear', address: 'clear', birth: 'clear', id: 'dummy', mynumber: 'clear', card: 'clear', bank: 'clear', secret: 'clear' };
  const out = PZ.scrubText(SAMPLE, s, all, { today: TODAY });
  for (const real of ['090-0123-4567', 'taro@example.org', '123-0001', '本町', '12345', '昭和60年', '1234567', '123456789018', '4111 1111', 'Passw0rd!'])
    assert.ok(!out.includes(real), `${real} が残っている：${out}`);
  assert.match(out, /社員番号：\S+。/, 'ラベルとコロンは残す');
  assert.match(out, /user\d{4}@example\.jp/);
  for (const keep of ['会議は青葉市で行います', '12,000円', '2026年4月1日']) assert.ok(out.includes(keep), `${keep} は残す：${out}`);

  const ai = PZ.scrubText(SAMPLE, new PZ.Session(seeded(1)), Object.assign({}, all, { address: 'city', birth: 'age' }), { today: TODAY });
  assert.ok(ai.includes('架空県青葉市'), ai); assert.ok(!ai.includes('本町'), ai);
  assert.ok(ai.includes('生年月日：40代'), ai);

  const onlySecret = PZ.scrubText(SAMPLE, new PZ.Session(seeded(1)), { secret: 'clear' }, { today: TODAY });
  assert.ok(!onlySecret.includes('Passw0rd!')); assert.ok(onlySecret.includes('090-0123-4567'), '電話はそのまま');
});

test('文章の中：利用者が追加した見出しのキーワード（車両番号）も「：」の後ろを番号として扱う', () => {
  const s = new PZ.Session(seeded(1));
  assert.ok(PZ.scrubText('車両番号：12-34', s, { id: 'dummy' }, {}).includes('12-34'), '初めの設定では番号扱いしない');
  const rules = PZ.getRules(); rules.id = rules.id.concat(['車両番号']);
  PZ.setRules(rules);
  try {
    assert.equal(PZ.headerRole('車両番号'), 'id');
    assert.ok(!PZ.scrubText('車両番号：12-34', s, { id: 'dummy' }, {}).includes('12-34'));
  } finally { PZ.setRules(null); }
  assert.notEqual(PZ.headerRole('車両番号'), 'id', '初めの設定に戻る');
});

test('検出の設定：形の正しくないJSONは受け付けない・正しいものは整える', () => {
  assert.throws(() => PZ.sanitizeRules({ rules: { name: 'abc' } }));
  const r = PZ.sanitizeRules({ rules: { name: ['氏名', '  ', '氏名'] } });
  assert.deepEqual([...r.name], ['氏名']);
  assert.throws(() => PZ.sanitizePreset({ name: '', map: {} }));
});

test('表になっていないシート：説明文の下の見出しを見つけ、メモだけのシートは「表が見つからない」にする', async () => {
  const model = await PZ.loadXlsx(await PZ.unzip(fixture('sample_messy.xlsx')));
  const [a, b] = model.sheets;
  assert.equal(a.headerRow, 5);
  assert.equal(a.noTable, false);
  assert.equal(a.columns.find(c => c.header === '氏名').role, 'full');
  assert.equal(a.columns.find(c => c.header === '所属').role, 'org');
  assert.equal(b.noTable, true);
  assert.ok(b.columns.every(c => c.action === 'keep'));
  // 表のある普通のシートは影響を受けない
  const roster = await PZ.loadXlsx(await PZ.unzip(fixture('sample_roster.xlsx')));
  assert.ok(roster.sheets.every(sh => !sh.noTable));
});
