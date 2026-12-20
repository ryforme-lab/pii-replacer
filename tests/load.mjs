// core.js をブラウザと同じ形（グローバルの PZ）で読み込むためのテスト用ヘルパー
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// jsdom は開発用の依存（npm install で入る）。別の場所に入れている場合は JSDOM_DIR でその node_modules を指す
function findJsdom() {
  const tries = [join(root, 'package.json')];
  if (process.env.JSDOM_DIR) tries.push(join(process.env.JSDOM_DIR, '..', 'package.json'));
  for (const t of tries) { try { return createRequire(t)('jsdom'); } catch { /* 次を試す */ } }
  return null;
}
export const jsdom = findJsdom();
const xmlWin = jsdom ? new jsdom.JSDOM('').window : null;

export function loadPZ() {
  const ctx = { console, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, Math, Date };
  if (xmlWin) { ctx.DOMParser = xmlWin.DOMParser; ctx.XMLSerializer = xmlWin.XMLSerializer; }
  vm.createContext(ctx);
  const src = ['src/dict.js', 'src/core.js'].map(p => readFileSync(join(root, p), 'utf8')).join('\n;\n');
  vm.runInContext(src + '\n;globalThis.PZ = PZ;', ctx, { filename: 'core.js' });
  return ctx.PZ;
}
// 毎回同じ結果になる乱数（テストを安定させるため）
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const fixture = name => readFileSync(join(root, 'tests', 'fixtures', name));
export const textOf = (PZ, entries) => entries.filter(e => /\.xml$/.test(e.name)).map(e => PZ.dec(e.data)).join('\n');
// Office ファイルを読み直す確認用の Python：Windows では python、ほかでは python3 のことが多い。出力は UTF-8 にそろえる
import { spawnSync } from 'node:child_process';
export const PY_ENV = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
export const PYTHON = (() => {
  for (const cmd of [process.env.PYTHON, 'python3', 'python'].filter(Boolean)) {
    const r = spawnSync(cmd, ['-c', 'import openpyxl, docx'], { encoding: 'utf8', env: PY_ENV });
    if (r.status === 0) return cmd;
  }
  return null;
})();
