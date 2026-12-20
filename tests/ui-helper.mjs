// 画面のテスト用の共通部品。jsdom で dist/pii-replacer.html を開き、クリックや保存を再現する
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, jsdom, seeded, fixture } from './load.mjs';

export const skip = jsdom ? false : 'jsdom がないため画面のテストを飛ばします';
export const wait = ms => new Promise(r => setTimeout(r, ms));

export async function open({ seed = 7 } = {}) {
  const { JSDOM, VirtualConsole } = jsdom;
  const html = readFileSync(join(root, 'dist', 'pii-replacer.html'), 'utf8');
  const errors = [], downloads = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://localhost/', virtualConsole: vc,
    beforeParse(w) {
      for (const k of ['CompressionStream', 'DecompressionStream', 'Response', 'TextEncoder', 'TextDecoder', 'Blob', 'File']) w[k] = globalThis[k];
      w.Math.random = seeded(seed);
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
      w.confirm = () => true;
      w.scrollTo = () => {};
      w.URL.createObjectURL = b => { downloads.push({ blob: b }); return 'blob:test'; };
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () { downloads.at(-1).name = this.download; };
    },
  });
  const w = dom.window, d = w.document;
  const $ = id => d.getElementById(id);
  const click = sel => { const b = d.querySelector(sel); assert.ok(b, sel + ' がある'); b.click(); };
  const change = el => el.dispatchEvent(new w.Event('change', { bubbles: true }));
  // names：fixtures のファイル名、または {name, data} の組
  const load = async names => {
    const input = $('file');
    const files = names.map(n => typeof n === 'string' ? new w.File([fixture(n)], n) : new w.File([n.data], n.name));
    Object.defineProperty(input, 'files', { configurable: true, value: files });
    change(input); await wait(800);
  };
  const mapRows = () => { click('[data-a=map]'); const rows = [...d.querySelectorAll('.mapbox tbody tr')].map(r => [...r.cells].map(c => c.textContent)); click('#dialog [data-a=close]'); return rows; };
  const saved = async () => new Uint8Array(await downloads.at(-1).blob.arrayBuffer());
  const confirmAndSave = async () => { const c = $('confirmed'); assert.ok(c, '保存の確認がある'); c.checked = true; change(c); click('#save'); await wait(800); return saved(); };
  await wait(50);
  return { saved, confirmAndSave, w, d, $, click, change, load, mapRows, errors, downloads };
}

