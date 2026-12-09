import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const out = path.resolve(process.env.DOT_N01_OUTPUT_DIR || 'artifacts/dot-direct-n01-short-visible-r21');
const reportPath = path.resolve(process.env.DOT_N01_FILE_PREFLIGHT_PATH || path.join(out, 'file-preflight.json'));
const fixture = path.join(out, 'native-file-url-probe.html');
const marker = `physforge-native-file-probe-${process.env.GITHUB_SHA || 'local'}`;
fs.mkdirSync(out, {recursive: true});
fs.writeFileSync(fixture, `<!doctype html><meta charset="utf-8"><title>${marker}</title><main id="probe">${marker}</main>`);

const report = {
  status: 'RUNNER_BROWSER_UNAVAILABLE',
  evidence: 'The public runner did not complete the native file:// marker check; the N01 candidate file was not opened.',
  protocol: 'file://',
  browser: null,
  markerMatched: false,
  error: null
};
let browser;
try {
  browser = await launchBrowser();
  report.browser = {engine: 'Chromium', version: browser.version()};
  const context = await browser.newContext({viewport: {width: 390, height: 640}, offline: true, serviceWorkers: 'block'});
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(fixture).href, {waitUntil: 'load'});
    const observed = await page.locator('#probe').textContent();
    report.markerMatched = observed === marker && new URL(page.url()).protocol === 'file:';
    if (report.markerMatched) {
      report.status = 'NATIVE_FILE_URL_ALLOWED';
      report.evidence = 'The same default Playwright Chromium runtime loaded an offline local file:// fixture and matched its unique page marker without launch flags or browser policy changes.';
      if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'DOT_N01_TEST_FILE=1\n');
    } else {
      report.status = 'NATIVE_FILE_URL_MARKER_MISMATCH';
      report.error = `Loaded page did not match expected marker; observed protocol=${new URL(page.url()).protocol}.`;
    }
  } finally {
    await context.close();
  }
} catch (error) {
  report.status = 'NATIVE_FILE_URL_BLOCKED_OR_UNAVAILABLE';
  report.error = String(error?.stack ?? error).slice(0, 2400);
} finally {
  await browser?.close();
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
}

console.log(JSON.stringify({status: report.status, browser: report.browser, markerMatched: report.markerMatched, error: report.error}));
