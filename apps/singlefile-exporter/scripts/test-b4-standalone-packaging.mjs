import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { encodeB4Radix85, finalizeB4Html } from '../b4-compression.mjs';
import { assertB4StandaloneHanHtmlLimit, embedB4StandaloneHan } from '../b4-standalone-han.mjs';

const alphabet = '!#%()*+,-.0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~';
const decode85 = (encoded, byteLength) => {
  assert.equal(encoded.length, 5 * Math.ceil(byteLength / 4));
  const digits = new Int16Array(128).fill(-1);
  for (let i = 0; i < alphabet.length; i++) digits[alphabet.charCodeAt(i)] = i;
  const bytes = new Uint8Array(byteLength);
  let written = 0;
  for (let i = 0; i < encoded.length; i += 5) {
    let value = 0;
    for (let j = 0; j < 5; j++) {
      const digit = digits[encoded.charCodeAt(i + j)];
      assert.ok(digit >= 0, 'only the B4 radix85 alphabet is allowed');
      value = value * 85 + digit;
    }
    assert.ok(value <= 0xffffffff, 'radix85 group stays within 32 bits');
    const count = Math.min(4, byteLength - written);
    if (count < 4) assert.equal(value % (2 ** (8 * (4 - count))), 0, 'canonical radix85 tail');
    for (let j = 0; j < count; j++) bytes[written++] = (value >>> (24 - 8 * j)) & 0xff;
  }
  return Buffer.from(bytes);
};
const hash = value => createHash('sha256').update(value).digest('hex');
const font = fs.readFileSync(new URL('../typography/b4-standalone-han.woff2', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(new URL('../typography/b4-standalone-han.json', import.meta.url), 'utf8'));
assert.equal(hash(font), manifest.woff2.sha256);
assert.equal(font.length, manifest.woff2.bytes);
assert.equal(font.length, 55_360);

const katexFaces = Array.from({ length: 20 }, (_, index) => {
  const fakeWoff2 = Buffer.from([0x77, 0x4f, 0x46, 0x32, index, 0, 1, 2]).toString('base64');
  return '@font-face{font-family:KaTeX_Test_' + index +
    ';src:url(data:font/woff2;base64,' + fakeWoff2 + ')format("woff2"),' +
    'url(data:font/woff;base64,' + fakeWoff2 + ')format("woff"),' +
    'url(data:font/ttf;base64,' + fakeWoff2 + ')format("truetype");' +
    'font-style:normal;font-weight:400}';
}).join('');
const generatedShell = '<!doctype html><html><head><style>' + katexFaces +
  '</style></head><body><main data-testid="singlefile-shell" data-model-id="builder-mechanics-lab" class="sf-canvas"></main></body></html>';

const staged = embedB4StandaloneHan(generatedShell);
assert.ok(staged.includes('data:font/woff2;base64,' + font.toString('base64')),
  'the original font is staged for the B4-only finalizer');
const finalized = finalizeB4Html(staged);
const checked = assertB4StandaloneHanHtmlLimit(finalized);
assert.ok(Buffer.byteLength(checked, 'utf8') < Buffer.byteLength(staged, 'utf8'), 'the B4 finalizer reduces this synthetic fixture');
assert.ok(!checked.includes('data:font/woff2;base64,' + font.toString('base64')),
  'the full standalone font is not left base64-expanded');
assert.ok(checked.includes('<pre id="pf-b4-standalone-han-ofl">'),
  'the distributable OFL remains in the standalone document');

const rowsMatch = /const rows=(\[[\s\S]*?\]);\nconst css=/.exec(checked);
assert.ok(rowsMatch, 'the existing synchronous B4 WOFF2 unpacker contains its rows');
const rows = JSON.parse(rowsMatch[1]);
const hanRows = rows.filter(([prefix]) => prefix.includes('font-family:"PhysForge B4 Standalone Han"'));
assert.equal(hanRows.length, 1, 'exactly one approved B4 standalone font is packed');
const [prefix, encoded, byteLength, suffix] = hanRows[0];
assert.ok(prefix.startsWith('@font-face{font-family:"PhysForge B4 Standalone Han";src:url(data:font/woff2;base64,'));
assert.ok(suffix.endsWith(') format("woff2");font-style:normal;font-weight:400;font-display:swap}'));
const recoveredFont = decode85(encoded, byteLength);
assert.deepEqual(recoveredFont, font, 'the packed WOFF2 recovers byte-for-byte');
assert.equal(hash(recoveredFont), manifest.woff2.sha256);
assert.equal(encoded, encodeB4Radix85(font), 'the shared B4 encoder produced the row');
assert.equal(encoded.length, 69_200);
assert.equal(Buffer.from(font).toString('base64').length - encoded.length, 4_616,
  'the raw font payload saves 4,616 HTML bytes before fixed row overhead');

const exporter = fs.readFileSync(new URL('../export.mjs', import.meta.url), 'utf8');
assert.ok(exporter.includes(
  'assertB4StandaloneHanHtmlLimit(finalizeB4Html(embedB4StandaloneHan(builtHtml)))'),
  'the B4-only export path packs before applying the same strict HTML-size gate');

console.log(JSON.stringify({
  scope: 'synthetic B4 font-packaging contract only; not a full standalone build',
  woff2Sha256: manifest.woff2.sha256,
  oflSha256: manifest.licenseAsset.sha256,
  fontBytes: font.length,
  base64Chars: Buffer.from(font).toString('base64').length,
  radix85Chars: encoded.length,
  expectedPayloadSavingBytes: 4_616,
  strictHtmlLimitBytes: 2_500_000,
  fullB4Export: 'NOT_RUN'
}, null, 2));
