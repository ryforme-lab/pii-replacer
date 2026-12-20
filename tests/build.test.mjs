import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './load.mjs';

test('1つのHTMLにまとまり、外部への読み込み・通信がない', () => {
  const r = spawnSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(join(root, 'dist', 'pii-replacer.html'), 'utf8');
  assert.ok(!/<(script|link|img|iframe)\b[^>]*\b(src|href)=["']?https?:/i.test(html), '外部のファイルを読み込まない');
  assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(html), '通信の処理がない');
  assert.match(html, /connect-src 'none'/, '通信を禁止する設定がある');
  assert.ok(!html.includes('@@'), '埋め込み忘れがない');
  const js = html.match(/<script>([\s\S]*)<\/script>/)[1];
  assert.doesNotThrow(() => new Function(js), 'JSとして読める');
  // 配布用のzipにも同じHTMLが入っている
  const z = readFileSync(join(root, 'dist', 'pii-replacer.zip'));
  assert.equal(z.readUInt32LE(0), 0x04034b50, 'zipの形');
  const nameLen = z.readUInt16LE(26), size = z.readUInt32LE(18);
  assert.equal(z.subarray(30, 30 + nameLen).toString('utf8'), 'pii-replacer.html');
  assert.equal(z.subarray(30 + nameLen, 30 + nameLen + size).toString('utf8'), html);
});

const built = () => readFileSync(join(root, 'dist', 'pii-replacer.html'), 'utf8');

test('ヘッダーに設定（歯車）と使い方があり、名前の対応表のボタンは最初は隠れている', () => {
  const html = built();
  assert.match(html, /data-a="settings"/);
  assert.match(html, /data-a="help"/);
  assert.match(html, /id="mapBtn"[^>]*hidden/);
  assert.match(html, /<input id="file" type="file" multiple/);
});

test('保存するのは設定だけ：読み込んだデータや対応表をブラウザに残さない', () => {
  const html = built();
  const js = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const writes = [...js.matchAll(/localStorage\.setItem\((.*?)\);/g)].map(m => m[1]);
  assert.deepEqual(writes, ['STORE,JSON.stringify(settingsObj())'], 'localStorage に書くのは設定の1か所だけ');
  assert.match(js, /function settingsObj\(\)\{return \{app:'pii-replacer',version:1,rules:PZ\.getRules\(\),presets:patterns\}\}/);
  assert.ok(!/sessionStorage|indexedDB|document\.cookie/.test(js), 'ほかの保存先を使わない');
  // 対応表は画面に出すだけで、ダウンロードの処理につながらない
  const map = js.slice(js.indexOf('function showMap('), js.indexOf('// ---------- 設定'));
  assert.ok(map.length > 100 && !/download\(|Blob|createObjectURL/.test(map));
});

test('MITライセンスの表示があり、外部のデザイン資産を同梱しない', () => {
  const html = built();
  assert.match(html, /MIT License/);
  assert.doesNotMatch(html, /fonts\.googleapis|@import/);
});

test('低い画面（1366×650など）でも下のボタンが隠れず、Wordのプレビューが潰れない', () => {
  const css = built().replace(/\s+/g, '');
  const low = css.match(/@media\(max-height:720px\)\{(.*?\})\}/);
  assert.ok(low, '高さで余白を詰める指定がある');
  assert.match(low[1], /\.screen\{min-height:420px/);
  assert.match(css, /\.screen\+\.actions\{position:sticky;bottom:0/, '下のボタンは画面の下に固定');
  assert.match(css, /\.splitt\{min-height:256px\}/, 'プレビューの高さを確保');
  assert.match(css, /\.cands\{flex:[^}]*min-height:0;overflow:auto\}/, '名前の候補は別にスクロール');
});
