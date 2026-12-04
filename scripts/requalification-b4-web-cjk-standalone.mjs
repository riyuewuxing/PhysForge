// Packaging proof only: one real B4 export, no browser, no stand-alone CJK verdict.
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const LIMIT = 2_500_000;
const MODEL = 'builder-mechanics-lab';
const OUTPUT = MODEL + '.html';
const FAMILY = 'PhysForge B4 Classroom Han';
const POSTSCRIPT = 'PhysForgeB4ClassroomHan-Regular';
const PROHIBITED = [FAMILY, POSTSCRIPT, 'physforge-b4-classroom-han', 'b4-classroom-han.css'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function checkStandaloneHtml(bytes, approvedWebFont) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length < LIMIT, 'B4 uncompressed HTML must be < 2,500,000 bytes');
  assert.ok(Buffer.isBuffer(approvedWebFont) && approvedWebFont.subarray(0,4).toString('ascii') === 'wOF2',
    'approved web comparison file is not a WOFF2');
  const html = bytes.toString('utf8');
  const expectedWebFont = hash(approvedWebFont);
  assert.ok(html.includes('PhysForge 独立课堂教学切片') &&
    html.includes('singlefile-shell') && html.includes(MODEL) && html.includes('sf-canvas'),
    'missing the real B4 standalone shell/model markers');
  assert.ok(PROHIBITED.every(s => !html.toLowerCase().includes(s.toLowerCase())),
    'web-only font family, file or notice escaped into standalone');
  assert.ok(bytes.indexOf(approvedWebFont) < 0 && !html.includes(approvedWebFont.toString('base64')),
    'approved web font bytes are directly embedded in standalone');

  const cssBlocks = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(m => m[1]);
  const faces = cssBlocks.flatMap(css => [...css.matchAll(/@font-face\s*\{([^{}]+)\}/gi)].map(m => m[1]));
  assert.ok(faces.length > 0, 'missing expected inline KaTeX font inventory');
  const embedded = new Map();
  for (const face of faces) {
    const sources = [...face.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)"'\s]+))\s*\)/gi)];
    assert.ok(sources.length > 0, 'standalone font rule has no auditable inline source');
    for (const [_, dq, sq, plain] of sources) {
      const src = dq ?? sq ?? plain;
      const data = /^data:(?:font\/[a-z0-9.+-]+|application\/(?:font-woff2?|x-font-ttf|octet-stream));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(src);
      assert.ok(data, 'a standalone font depends on a non-embedded, non-auditable URL');
      const payload = Buffer.from(data[1], 'base64');
      assert.equal(payload.toString('base64'), data[1], 'noncanonical inline font base64');
      const digest = hash(payload);
      assert.notEqual(digest, expectedWebFont, 'approved web WOFF2 is embedded in a standalone CSS font');
      embedded.set(digest, { bytes: payload.length, sha256: digest, magic: payload.subarray(0,4).toString('hex') });
    }
  }
  assert.ok(embedded.size > 0, 'expected embedded KaTeX font bytes missing');
  return {
    bytes: bytes.length, gzipBytes: gzipSync(bytes).length, htmlSha256: hash(bytes),
    capacityStandards: { limitExclusiveBytes: LIMIT, maxAdditionalBytes: LIMIT - 1 - bytes.length },
    inlineFaceRules: faces.length, inlineDistinctFonts: embedded.size,
    inlineFonts: [...embedded.values()].sort((a,b) => a.sha256.localeCompare(b.sha256)),
    approvedWebFontExcluded: true,
  };
}

function main() {
  const [evidenceArg] = process.argv.slice(2);
  assert.ok(evidenceArg && process.argv.length === 3, 'Usage: node verifier.mjs OUTPUT_EVIDENCE_DIR');
  const evidence = path.resolve(evidenceArg);
  fs.mkdirSync(evidence, { recursive: true });
  const report = {
    schemaVersion: 1, model: MODEL, preset: null, result: 'INCOMPLETE',
    scope: 'Exact B4 standalone packaging only',
    standaloneCjkPositive: 'NOT_RUN', fileUrlBrowser: 'NOT_RUN',
    run: process.env.GITHUB_RUN_ID ?? null, workflowSource: process.env.GITHUB_SHA ?? null,
  };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-b4-standalone-'));
  const target = path.join(tmp, OUTPUT);
  try {
    const exact = process.env.PHYSFORGE_PRODUCT_SHA ?? '';
    const pin = process.env.PHYSFORGE_CJK_WOFF2_SHA256 ?? '';
    assert.match(exact, /^[0-9a-f]{40}$/, 'expected complete production revision');
    assert.match(pin, /^[0-9a-f]{64}$/, 'expected approved web WOFF2 SHA-256');
    const head = execFileSync('git', ['rev-parse','HEAD'], { encoding: 'utf8' }).trim();
    assert.equal(head, exact, 'production worktree is not pinned');
    execFileSync('git', ['diff','--exit-code','HEAD','--']);
    report.product = head;
    report.verifierSha256 = hash(fs.readFileSync(fileURLToPath(import.meta.url)));
    const exporter = 'apps/singlefile-exporter/export.mjs';
    report.exporterSha256 = hash(fs.readFileSync(exporter));
    const approved = fs.readFileSync('apps/web/src/fonts/physforge-b4-classroom-han.woff2');
    assert.equal(hash(approved), pin, 'approved source WOFF2 changed');
    report.approvedWebWoff2Sha256 = pin;
    const args = [exporter, '--model', MODEL, '--out', target];
    report.exportCommand = ['node', exporter, '--model', MODEL, '--out', '<fresh temp>/' + OUTPUT];
    const built = spawnSync(process.execPath, args, {
      encoding: 'utf8', timeout: 150_000, maxBuffer: 2 * 1024 * 1024,
    });
    report.exportExitCode = built.status;
    if (built.status !== 0) {
      throw new Error('Exact exporter rejected or could not build B4: ' +
        [built.error?.message, built.stderr, built.stdout].filter(Boolean).join('\n').trim().slice(-3600));
    }
    assert.ok(fs.lstatSync(target).isFile(), 'real exporter did not create a regular HTML file');
    const bytes = fs.readFileSync(target);
    report.observedHtml = { bytes: bytes.length, sha256: hash(bytes) };
    Object.assign(report, checkStandaloneHtml(bytes, approved));
    // Preserve the exact approved bytes, not a re-serialization or a browser substitute.
    fs.copyFileSync(target, path.join(evidence, OUTPUT));
    report.original = OUTPUT;
    report.result = 'PACKAGING_ONLY_PASS';
  } catch (err) {
    report.result = 'PACKAGING_FAILED_NOT_COUNTABLE';
    report.error = String(err.message ?? err);
    process.exitCode = 1;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.writeFileSync(path.join(evidence, 'standalone-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({
      model: report.model, product: report.product, result: report.result,
      htmlSha256: report.htmlSha256, bytes: report.bytes,
      standaloneCjkPositive: report.standaloneCjkPositive, error: report.error,
    }));
  }
}

if (process.argv[1] && import.meta.url.startsWith('file:') &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
