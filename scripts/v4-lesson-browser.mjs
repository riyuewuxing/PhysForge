import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { setTimeout as delay } from 'node:timers/promises';

const root = 'http://127.0.0.1:4173';
const artifacts = 'artifacts/lesson-impact';
await mkdir(artifacts, { recursive: true });
const server = spawn('pnpm', ['--filter', '@physforge/web', 'dev', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: 'inherit', detached: process.platform !== 'win32' });
let browser, page;
const errors = [], external = [];
try {
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) {
    if (server.exitCode !== null) throw new Error('Vite exited before startup');
    try { ready = (await fetch(root)).ok; } catch {}
    if (!ready) await delay(250);
  }
  assert(ready, 'Vite dev server did not start');
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith(root + '/')) external.push(request.url()); });
  await page.goto(root, { waitUntil: 'domcontentloaded' });
  const shell = page.getByTestId('app-shell');
  await shell.waitFor({ timeout: 60000 });
  const open = async () => {
    await page.keyboard.press('Control+k');
    await page.getByTestId('command-palette-modal').waitFor({ timeout: 30000 });
  };
  const close = async () => {
    await page.getByTestId('command-palette-modal').click({ position: { x: 5, y: 5 } });
    await page.getByTestId('command-palette-modal').waitFor({ state: 'hidden' });
  };
  const waitLesson = async (count) => {
    await page.waitForFunction(n => document.querySelector('[data-testid=vault-error]') ||
      (document.querySelectorAll('[data-testid=lesson-segment]').length === n &&
        document.querySelector('[data-testid=btn-lesson-append]')?.disabled === false), count, { timeout: 60000 });
    if (await page.getByTestId('vault-error').isVisible()) throw new Error(await page.getByTestId('vault-error').innerText());
    assert.equal(await page.getByTestId('lesson-segment').count(), count);
  };
  const firstModel = await shell.getAttribute('data-model-id');
  assert(firstModel, 'missing active model');
  await open();
  await page.getByTestId('btn-lesson-new').click();
  await waitLesson(1);
  assert.match(await page.getByTestId('vault-status').innerText(), /可重新打开/);
  const title = 'V4跨模型课件持久化验证';
  await page.getByTestId('lesson-title').fill(title);
  await page.getByTestId('btn-lesson-rename').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=vault-error]') || document.querySelector('[data-testid=lesson-draft-panel]')?.textContent.includes('版本 2'));
  if (await page.getByTestId('vault-error').isVisible()) throw new Error(await page.getByTestId('vault-error').innerText());
  await close();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await shell.waitFor({ timeout: 60000 });
  await open();
  await page.getByTestId('command-palette-input').fill(title);
  await page.getByTestId(/^palette-item-vault:lesson:/).filter({ hasText: title }).click({ timeout: 30000 });
  await waitLesson(1);
  assert.equal(await page.getByTestId('lesson-title').inputValue(), title);
  await page.getByTestId('command-palette-input').fill('mech-block-conveyor');
  await page.getByTestId('palette-item-model:mech-block-conveyor').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.getAttribute('data-model-id') === 'mech-block-conveyor');
  await open();
  await page.getByTestId('command-palette-input').fill(title);
  await page.getByTestId(/^palette-item-vault:lesson:/).filter({ hasText: title }).click({ timeout: 30000 });
  await waitLesson(1);
  await page.getByTestId('btn-lesson-append').click();
  await waitLesson(2);
  assert.match(await page.getByTestId('vault-status').innerText(), /可重新打开/);
  await page.screenshot({ path: artifacts + '/lesson-draft.png' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await shell.waitFor({ timeout: 60000 });
  const saved = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('physforge-workspace-vault-v2', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction('records', 'readonly').objectStore('records').getAll();
      read.onsuccess = () => { db.close(); resolve(read.result.find(r => r.kind === 'lesson')); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  }));
  assert.equal(saved?.title, title);
  assert.equal(saved?.payload.lesson.revision, 3);
  assert.deepEqual(saved?.payload.lesson.segments.map(s => s.scene.modelId), [firstModel, 'mech-block-conveyor']);
  assert.equal(new Set(saved.payload.lesson.segments.map(s => s.id)).size, 2);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  await writeFile(artifacts + '/result.json', JSON.stringify({ pass: true, title, modelIds: saved.payload.lesson.segments.map(s => s.scene.modelId), revision: 3, errors, external }, null, 2));
  console.log('V4_LESSON_BROWSER: PASS');
} catch (error) {
  if (page) await page.screenshot({ path: artifacts + '/failure.png' }).catch(() => {});
  await writeFile(artifacts + '/result.json', JSON.stringify({ pass: false, error: String(error), errors, external }, null, 2));
  throw error;
} finally {
  await browser?.close();
  if (server.pid && process.platform !== 'win32') { try { process.kill(-server.pid, 'SIGTERM'); } catch {} }
  else server.kill();
}
