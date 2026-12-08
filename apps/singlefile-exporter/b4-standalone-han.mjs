import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { encodeB4Radix85 } from './b4-compression.mjs';

const STEM = './typography/b4-standalone-han';
const FAMILY = 'PhysForge B4 Standalone Han';
const POSTSCRIPT = 'PhysForgeB4StandaloneHan-Regular';
const OFL_SHA256 = '6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2';
const WEB_SHA256 = '28f83810e55c3bf35034e991c3c208dd63f1117413bcd29ea2502962e3f78f1e';
const UPSTREAM = '523d033d6cb47f4a80c58a35753646f5c3608a78';
const LIMIT = 55_360;
const HTML_LIMIT = 2_500_000;
const STYLE_ID = 'pf-b4-standalone-han-style';
const hash = b => createHash('sha256').update(b).digest('hex');
const read = ext => fs.readFileSync(new URL(STEM + ext, import.meta.url));
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Add the licensed B4 Han face before finalization so the existing lossless WOFF2 packer handles it. */
export function embedB4StandaloneHan(html) {
  assert.ok(html.includes('singlefile-shell') && html.includes('builder-mechanics-lab') && html.includes('sf-canvas'),
    'Only the generated B4 standalone shell may receive this font');
  assert.ok(!html.includes('<style id="' + STYLE_ID + '"'),
    'B4 standalone Han is already embedded');
  const pieces = html.split('</head>');
  assert.equal(pieces.length, 2, 'Expected exactly one generated head for B4 font insertion');

  const manifest = JSON.parse(read('.json').toString('utf8'));
  const font = read('.woff2'), license = read('.OFL.txt');
  assert.equal(manifest.model, 'builder-mechanics-lab');
  assert.equal(manifest.tier, 'core-and-visible-operation');
  assert.equal(manifest.cmapGlyphCount, 178);
  assert.equal(manifest.visibleOperationDelta.length, 20);
  assert.equal(manifest.family, FAMILY);
  assert.equal(manifest.postScriptName, POSTSCRIPT);
  assert.equal(manifest.rawMaxBytes, LIMIT);
  assert.equal(manifest.upstream.repository, 'notofonts/noto-cjk');
  assert.equal(manifest.upstream.commit, UPSTREAM);
  assert.equal(manifest.upstream.licenseSha256, OFL_SHA256);
  assert.ok(typeof manifest.upstream.copyright === 'string' && manifest.upstream.copyright.length > 0);
  assert.ok(font.length > 4096 && font.length <= LIMIT && font.subarray(0, 4).toString('ascii') === 'wOF2',
    'Standalone B4 approved WOFF2 or size limit is invalid');
  const fontSha = hash(font);
  assert.equal(manifest.woff2.bytes, font.length);
  assert.equal(manifest.woff2.sha256, fontSha);
  assert.notEqual(fontSha, WEB_SHA256, 'Do not embed the approved web/PWA font in standalone');
  assert.equal(manifest.licenseAsset.bytes, license.length);
  assert.equal(manifest.licenseAsset.sha256, OFL_SHA256);
  assert.equal(hash(license), OFL_SHA256, 'Standalone primary OFL bytes differ');

  const face = '@font-face{font-family:"' + FAMILY + '";src:url(data:font/woff2;base64,' +
    font.toString('base64') + ') format("woff2");font-style:normal;font-weight:400;font-display:swap}';
  const style = '<style id="' + STYLE_ID + '">' + face +
    '[data-testid="singlefile-shell"][data-model-id="builder-mechanics-lab"]{font-family:"' +
    FAMILY + '",system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}</style>';
  const provenance = '<meta name="pf-b4-standalone-han-sha256" content="' + fontSha + '">' +
    '<meta name="pf-b4-standalone-han-ofl-sha256" content="' + OFL_SHA256 + '">';
  // Primary OFL contains "--"; it cannot safely be copied into an HTML comment.
  // Escape it as inert text, retaining the distributable notice in this file.
  const notice = '<template id="pf-b4-standalone-han-notice"><span>' +
    escape(manifest.upstream.copyright) + ' Modified standalone SC subset: notofonts/noto-cjk@' +
    UPSTREAM + '.</span><pre id="pf-b4-standalone-han-ofl">' +
    escape(license.toString('utf8')) + '</pre></template>';
  const result = pieces[0] + style + provenance + notice + '</head>' + pieces[1];
  return result;
}

/** Apply the unchanged strict raw-file size gate only after B4 WOFF2 packaging. */
export function assertB4StandaloneHanHtmlLimit(html) {
  assert.ok(html.includes('<style id="' + STYLE_ID + '">'), 'B4 standalone Han selector was lost');
  assert.ok(html.includes('id="pf-b4-katex-woff2-style"'), 'B4 standalone WOFF2 finalizer did not run');
  assert.ok(html.includes('font-family:\\"' + FAMILY + '\\"'), 'Packed B4 standalone Han face was lost');
  const font = read('.woff2');
  const fontSha = hash(font);
  assert.ok(!html.includes('data:font/woff2;base64,' + font.toString('base64')),
    'B4 standalone Han remained base64-expanded instead of radix85-packed');
  assert.ok(html.includes('name="pf-b4-standalone-han-sha256" content="' + fontSha + '"'),
    'B4 standalone Han font provenance was lost');
  assert.ok(html.includes('name="pf-b4-standalone-han-ofl-sha256" content="' + OFL_SHA256 + '"'),
    'B4 standalone Han OFL provenance was lost');
  const license = read('.OFL.txt').toString('utf8');
  assert.ok(html.includes('<pre id="pf-b4-standalone-han-ofl">' + escape(license) + '</pre>'),
    'B4 standalone Han OFL notice bytes were lost');
  const bytes = Buffer.byteLength(html, 'utf8');
  assert.ok(bytes < HTML_LIMIT, 'B4 raw standalone HTML must be <2,500,000 bytes (got ' + bytes + ')');
  return html;
}

