// 変え方のパターン・変更箇所の色付け・プレビュー
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadPZ, seeded, fixture, textOf } from './load.mjs';

const PZ = loadPZ();
const TODAY = new Date(2026, 11, 20);
// XMLの文字参照（&#12345; など）を戻して、文字として探せるようにする
const plain = t => t.replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tmp = mkdtempSync(join(tmpdir(), 'pz-preset-'));
const hasPy = spawnSync('python3', ['-c', 'import openpyxl, docx'], { encoding: 'utf8' }).status === 0;
function py(script, file) {
  const r = spawnSync('python3', ['-I', '-c', script, file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

async function run(fx, key, extra = {}) {
  const entries = await PZ.unzip(fixture(fx));
  const model = await PZ.loadXlsx(entries);
  const preset = PZ.PRESETS[key];
  PZ.applyPreset(model, preset);
  const s = new PZ.Session(seeded(7));
  s.nameStyle = preset.nameStyle || 'fake';
  PZ.collectXlsxNames(model, s);
  const out = await PZ.processXlsx(entries, model, s, Object.assign({ otherCells: true, kinds: PZ.textKindsFor(preset), today: TODAY }, extra));
  return { entries, model, s, out, text: plain(textOf(PZ, out.entries)) };
}

test('どのパターンでも、置き換えたはずの値が保存したファイルに残らない', async () => {
  for (const key of Object.keys(PZ.PRESETS)) {
    const { s, out } = await run('sample_pii.xlsx', key);
    const lk = PZ.leakScan(out.entries, s);
    assert.equal(lk.length, 0, `${key}: ${JSON.stringify(lk)}`);
  }
});

test('パターンごとの中身：名前だけ／個人情報まとめて／AI分析向け／連絡先だけ／秘密情報だけ', async () => {
  const names = await run('sample_pii.xlsx', 'names');
  assert.ok(!names.text.includes('山田 太郎'));
  assert.ok(names.text.includes('090-1234-5678'), '名前だけ：電話はそのまま');
  assert.ok(!names.text.includes('Passw0rd!'), 'パスワードはどのパターンでも消す');

  const all = await run('sample_pii.xlsx', 'all');
  for (const v of ['090-1234-5678', 'taro.yamada@example.com', '本町1-2-3', '123-0001']) assert.ok(!all.text.includes(v), `all: ${v}`);
  assert.match(all.text, /user\d{4}@example\.jp/);

  const ai = await run('sample_pii.xlsx', 'ai');
  assert.ok(ai.text.includes('架空県青葉市'), 'AI分析向け：市区町村は残す');
  assert.ok(!ai.text.includes('本町'));
  assert.match(ai.text, /\d0代/, '生年月日は年代');

  const contact = await run('sample_pii.xlsx', 'contact');
  assert.ok(contact.text.includes('山田 太郎'), '連絡先だけ：名前は残す');
  assert.ok(!contact.text.includes('090-1234-5678'));

  const secrets = await run('sample_pii.xlsx', 'secrets');
  assert.ok(secrets.text.includes('山田 太郎') && secrets.text.includes('090-1234-5678'));
  assert.ok(!secrets.text.includes('Passw0rd!'));
});

test('名前を記号に：人物0001 の形・フリガナは消す', async () => {
  const { text, s } = await run('sample_pii.xlsx', 'code');
  assert.match(text, /人物0001/);
  assert.ok(!text.includes('ヤマダ タロウ'));
  assert.ok(s.codes.size >= 3);
});

test('外部公開向け：日付を年月までにする', async () => {
  const { model, out } = await run('sample_messy.xlsx', 'publish');
  const t = plain(textOf(PZ, out.entries));
  assert.equal(model.sheets[0].columns.find(c => c.header === '登録日').action, 'month');
  assert.ok(!t.includes('2026-04-15'));
  if (!hasPy) return;
  const f = join(tmp, 'publish.xlsx'); writeFileSync(f, await PZ.zip(out.entries));
  const v = py(`import sys, json, openpyxl
ws = openpyxl.load_workbook(sys.argv[1]).worksheets[0]
print(json.dumps([str(ws.cell(r, 4).value) for r in range(6, 9)]))`, f);
  for (const x of v) assert.doesNotMatch(x, /-(15|20|03)\b/, `日にちが残っている：${x}`);
});

test('パターンから文章の中の扱いを作る・自分のパターンを保存して読み直す', async () => {
  assert.equal(PZ.textKindsFor('names').phone, 'keep');
  assert.equal(PZ.textKindsFor('all').phone, 'dummy');
  assert.equal(PZ.textKindsFor('ai').address, 'city');
  assert.equal(PZ.textKindsFor('ai').birth, 'age');
  assert.equal(PZ.textKindsFor('code').name, 'code');
  assert.equal(PZ.textKindsFor('secrets').name, 'keep');
  assert.equal(PZ.textKindsFor('test').postal, 'clear', '行の入れ替えは文章の中では消す');

  const model = await PZ.loadXlsx(await PZ.unzip(fixture('sample_pii.xlsx')));
  PZ.applyPreset(model, PZ.PRESETS.names);
  for (const sh of model.sheets) for (const c of sh.columns) if (c.detected && c.role === 'phone') c.action = 'dummy';
  const p = PZ.presetFromModels([model], '電話もダミー', { nameStyle: 'fake', otherCells: true, kinds: PZ.textKindsFor('names') });
  const back = PZ.sanitizePreset(JSON.parse(JSON.stringify(p)));
  assert.equal(back.name, '電話もダミー');
  assert.equal(back.map.phone, 'dummy');
  const m2 = await PZ.loadXlsx(await PZ.unzip(fixture('sample_pii.xlsx')));
  PZ.applyPreset(m2, back);
  assert.equal(m2.sheets[0].columns.find(c => c.role === 'phone').action, 'dummy');
  assert.equal(m2.sheets[0].columns.find(c => c.role === 'full').action, 'fake');
});

test('Excelの色付け：変えたセルだけに塗りを付け、日付などの表示形式は保つ', async () => {
  const { out } = await run('sample_pii.xlsx', 'all', { mark: true });
  assert.ok(out.report.marked > 0);
  const plain = await run('sample_pii.xlsx', 'all', { mark: false });
  assert.equal(plain.out.report.marked || 0, 0);
  if (!hasPy) return;
  const f = join(tmp, 'mark.xlsx'); writeFileSync(f, await PZ.zip(out.entries));
  const src = join(tmp, 'src.xlsx'); writeFileSync(src, fixture('sample_pii.xlsx'));
  const r = py(`import sys, json, openpyxl
a = openpyxl.load_workbook(sys.argv[1]).worksheets[0]
b = openpyxl.load_workbook(sys.argv[1].replace('mark.xlsx', 'src.xlsx')).worksheets[0]
res = {'filledSame': [], 'unfilledChanged': [], 'header': [], 'fmt': []}
for row in a.iter_rows():
    for c in row:
        o = b[c.coordinate]
        filled = c.fill is not None and c.fill.fill_type == 'solid'
        if c.row == 1:
            if filled: res['header'].append(c.coordinate)
            continue
        if filled and c.value == o.value: res['filledSame'].append(c.coordinate)
        if not filled and c.value != o.value: res['unfilledChanged'].append(c.coordinate)
        if c.value == o.value and c.number_format != o.number_format: res['fmt'].append(c.coordinate)
print(json.dumps(res))`, f);
  assert.deepEqual(r.header, [], '見出しは塗らない');
  assert.deepEqual(r.filledSame, [], '変えていないセルは塗らない');
  assert.deepEqual(r.unfilledChanged, [], '変えたセルは全部塗る');
  assert.deepEqual(r.fmt, [], '表示形式は保つ');
});

test('Wordの色付け：置き換えた部分だけ蛍光ペンにし、前後の文字はそのまま', async () => {
  const entries = await PZ.unzip(fixture('sample_report.docx'));
  const model = PZ.loadDocx(entries);
  const s = new PZ.Session(seeded(4));
  const text = PZ.docxPlainText(model);
  const groups = PZ.groupCandidates(PZ.findCandidates(text, s, { surnames: true }));
  for (const g of groups) if (g.mei) s.addKnown(g);
  const out = PZ.convertWord(entries, s, { surnames: true, mark: true, kinds: PZ.textKindsFor('names') });
  assert.ok(out.marked > 0 && out.marked >= out.count, `${out.marked} / ${out.count}`);
  // 色を付けても文字は色なしと同じ
  const s2 = new PZ.Session(seeded(4)); for (const g of groups) if (g.mei) s2.addKnown(g);
  assert.equal(PZ.convertWord(entries, s2, { surnames: true, kinds: PZ.textKindsFor('names') }).after, out.after);
  if (!hasPy) return;
  const f = join(tmp, 'mark.docx'); writeFileSync(f, await PZ.zip(out.entries));
  const orig = text.replace(/[ \u3000]/g, '');
  const r = py(`import sys, json, docx
d = docx.Document(sys.argv[1])
runs = [(r.text, bool(r.font.highlight_color)) for p in d.paragraphs for r in p.runs if r.text]
print(json.dumps(runs, ensure_ascii=False))`, f);
  const strip = t => t.replace(/[ \u3000]/g, '');
  const hl = r.filter(x => x[1]).map(x => strip(x[0]));
  assert.ok(hl.length > 0);
  // 色の付いた部分は置き換えた文字（元の文章にない偽名）だけ
  // （名前が複数の文字飾りに分かれているときは偽名も分けて入るので、1文字だけの部分は比べない）
  for (const t of hl) if ([...t].length >= 2) assert.ok(!orig.includes(t), `元の文字に色が付いている：${t}`);
  // 色の付いていない部分に偽名は入っていない
  const fakes = [...s.persons.values()].filter(x => x.mei).map(x => x.sei + x.mei);
  for (const [t, on] of r) if (!on) for (const fk of fakes) assert.ok(!strip(t).includes(fk), `偽名に色が付いていない：${t}`);
});

test('色を外す：色付きの出力から塗りだけを外すと、文字も書式も色なしの出力と同じになる', async () => {
  const entries = await PZ.unzip(fixture('sample_pii.xlsx'));
  const model = await PZ.loadXlsx(entries);
  PZ.applyPreset(model, PZ.PRESETS.ai);
  const go = async mark => { const s = new PZ.Session(seeded(9)); PZ.collectXlsxNames(model, s); return PZ.processXlsx(entries, model, s, { otherCells: true, kinds: PZ.textKindsFor('ai'), today: TODAY, mark }); };
  const on = await go(true), off = await go(false);
  assert.ok(on.report.marked > 0 && on.report.styleBase.size > 0);
  const stripped = PZ.unmarkXlsx(on.entries, entries, on.report);
  // セルごとの値と書式番号（書式番号なし＝0）が同じ
  const cells = list => list.filter(e => /worksheets\/.*\.xml$/.test(e.name)).flatMap(e => PZ.parseSheet(PZ.dec(e.data)).flatMap(r => r.cells.map(c => `${r.r}:${c.col}:${c.s || 0}:${c.inner}`)));
  assert.deepEqual(cells(stripped), cells(off.entries));
  assert.notDeepEqual(cells(on.entries), cells(off.entries));
  const st = l => PZ.dec(l.find(e => e.name === 'xl/styles.xml').data);
  assert.equal(st(stripped), st(entries), '書式の一覧は元のまま');
});
