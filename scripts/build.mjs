// 1つのHTMLにまとめる：node scripts/build.mjs
// src/index.html の目印に、CSS・辞書・処理・サンプル・画面のJSを埋め込む。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));

// MIT License の条件どおり、配布する HTML の中にライセンス全文を入れる
const licenseComment = '/*!\n' + ('個人情報置き換えツール（pii-replacer） ' + pkg.version + '\n' + read('LICENSE')).replace(/\*\//g, '* /') + '*/\n';
const css = licenseComment + read('src/app.css');
const js = [read('src/dict.js'), read('src/core.js'), read('src/sample.js'), read('src/ui.js')].join('\n;\n');

// 埋め込んだ文字列で HTML が途中で閉じないようにする
if (/<\/script/i.test(js)) throw new Error('JS に </script が含まれています');
if (/<\/style/i.test(css)) throw new Error('CSS に </style が含まれています');
// 外部への通信が紛れ込んでいないか（オフラインで動かすため）
for (const [name, src] of [['css', css], ['js', js]]) {
  const bad = src.match(/@import|url\(\s*['"]?https?:|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/);
  if (bad) throw new Error(`${name} に外部通信の可能性がある記述があります: ${bad[0]}`);
}

let html = read('src/index.html');
const put = (mark, val) => { if (!html.includes(mark)) throw new Error(`目印 ${mark} がありません`); html = html.split(mark).join(val); };
put('/*@@CSS@@*/', css);
put('/*@@JS@@*/', js);
put('/*@@VERSION@@*/', pkg.version);

mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist', 'pii-replacer.html');
writeFileSync(out, html);
console.log(`dist/pii-replacer.html を作りました（${(Buffer.byteLength(html) / 1024).toFixed(0)} KB）`);

// 配布用にHTMLをzipでも出す（受け渡しの途中でHTMLがテキスト扱いになるのを防ぐ）。無圧縮の stored 形式で、外部ライブラリは使わない
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function storedZip(name, data) {
  const fname = Buffer.from(name, 'utf8');
  const crc = crc32(data);
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
  local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(fname.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(dosTime, 12); central.writeUInt16LE(dosDate, 14); central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(fname.length, 28);
  const cdOffset = 30 + fname.length + data.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + fname.length, 12); end.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, fname, data, central, fname, end]);
}
writeFileSync(join(root, 'dist', 'pii-replacer.zip'), storedZip('pii-replacer.html', Buffer.from(html, 'utf8')));
console.log('dist/pii-replacer.zip を作りました');
