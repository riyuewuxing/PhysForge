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
  const waitRevision = async (revision) => {
    await page.waitForFunction(n => document.querySelector('[data-testid=vault-error]') ||
      (document.querySelector('[data-testid=lesson-draft-panel]')?.textContent.includes('版本 ' + n) &&
        document.querySelector('[data-testid=btn-lesson-append]')?.disabled === false), revision, { timeout: 60000 });
    if (await page.getByTestId('vault-error').isVisible()) throw new Error(await page.getByTestId('vault-error').innerText());
  };
  await page.getByTestId('lesson-select-1').click();
  await page.getByTestId('btn-beat-capture').click();
  await waitRevision(4);
  const publicCaption = '公开字幕：第二实验';
  const privateNotes = '教师专用提词-不应在主屏显示';
  await page.getByLabel('公开字幕').fill(publicCaption);
  await page.getByLabel('教师私密提词').fill(privateNotes);
  await page.getByTestId('btn-beat-save').click();
  await waitRevision(5);
  await page.getByTestId('btn-beat-capture').click();
  await waitRevision(6);
  await page.getByTestId('btn-segment-up').click();
  await waitRevision(7);
  assert.match(await page.getByTestId('lesson-select-0').innerText(), /mech-block-conveyor/);
  await page.getByTestId('btn-lesson-undo').click();
  await waitRevision(8);
  assert.match(await page.getByTestId('lesson-select-1').innerText(), /mech-block-conveyor/);
  await page.getByTestId('btn-lesson-redo').click();
  await waitRevision(9);
  assert.match(await page.getByTestId('lesson-select-0').innerText(), /mech-block-conveyor/);
  await page.getByTestId('btn-lesson-undo').click();
  await waitRevision(10);
  await page.getByTestId('btn-segment-copy').click();
  await waitRevision(11);
  assert.equal(await page.getByTestId('lesson-segment').count(), 3);
  await page.getByTestId('lesson-select-2').click();
  await page.getByTestId('btn-segment-delete').click();
  await waitRevision(12);
  assert.equal(await page.getByTestId('lesson-segment').count(), 2);
  await page.getByTestId('lesson-select-1').click();
  await page.getByLabel('教师私密提词').scrollIntoViewIfNeeded();
  await page.screenshot({ path: artifacts + '/lesson-editor.png' });
  await page.getByTestId('btn-segment-preview').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=lesson-stage-progress]')?.textContent.includes('单实验预览') &&
    document.querySelector('[data-testid=story-progress]')?.textContent === '1/2');
  assert.equal(await shell.getAttribute('data-model-id'), 'mech-block-conveyor');
  assert.equal(await page.getByTestId('story-caption').innerText(), publicCaption);
  assert.equal(await page.getByText(privateNotes, { exact: true }).count(), 0);
  assert.equal(await page.getByTestId('btn-story-prev').isDisabled(), true);
  await page.getByTestId('btn-story-next').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=story-progress]')?.textContent === '2/2');
  assert.equal(await page.getByTestId('btn-story-next').isDisabled(), true);
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.getAttribute('data-app-mode') === 'studio');
  assert.equal(await shell.getAttribute('data-model-id'), 'mech-block-conveyor');
  await open();
  await page.getByTestId('command-palette-input').fill(title);
  await page.getByTestId(/^palette-item-vault:lesson:/).filter({ hasText: title }).click({ timeout: 30000 });
  await waitRevision(12);
  await page.getByTestId('btn-lesson-present').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=lesson-stage-progress]')?.textContent.includes('实验 1/2') &&
    document.querySelector('[data-testid=story-progress]')?.textContent === '1/1');
  assert.equal(await shell.getAttribute('data-model-id'), firstModel);
  await page.screenshot({ path: artifacts + '/lesson-stage-first.png' });
  const popupPromise = page.waitForEvent('popup');
  await page.getByTestId('btn-presenter').click();
  const presenter = await popupPromise;
  presenter.on('pageerror', error => errors.push(error.message));
  presenter.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith(root + '/')) external.push(request.url()); });
  await presenter.getByTestId('presenter-connection').filter({ hasText: '主屏已连接' }).waitFor({ timeout: 60000 });
  await presenter.getByTestId('presenter-next').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=lesson-stage-progress]')?.textContent.includes('实验 2/2') &&
    document.querySelector('[data-testid=story-progress]')?.textContent === '1/2');
  assert.equal(await shell.getAttribute('data-model-id'), 'mech-block-conveyor');
  assert.equal(await page.getByTestId('story-caption').innerText(), publicCaption);
  await presenter.getByTestId('presenter-notes').filter({ hasText: privateNotes }).waitFor({ timeout: 30000 });
  assert.equal(await page.getByText(privateNotes, { exact: true }).count(), 0);
  await page.screenshot({ path: artifacts + '/lesson-stage-second.png' });
  await presenter.screenshot({ path: artifacts + '/lesson-presenter.png' });
  await presenter.getByTestId('presenter-next').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=story-progress]')?.textContent === '2/2');
  await presenter.waitForFunction(() => document.querySelector('[data-testid=presenter-beat]')?.textContent.startsWith('2/2'));
  await presenter.getByTestId('presenter-prev').click();
  await presenter.waitForFunction(() => document.querySelector('[data-testid=presenter-beat]')?.textContent.startsWith('1/2'));
  await presenter.getByTestId('presenter-prev').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=lesson-stage-progress]')?.textContent.includes('实验 1/2') &&
    document.querySelector('[data-testid=story-progress]')?.textContent === '1/1');
  assert.equal(await shell.getAttribute('data-model-id'), firstModel);
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.getAttribute('data-app-mode') === 'studio');
  assert.equal(await shell.getAttribute('data-model-id'), 'mech-block-conveyor');
  await presenter.close();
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
  assert.equal(saved?.payload.lesson.revision, 12);
  assert.equal(saved?.payload.lesson.segments[1].deck.beats[0].speakerNotes, privateNotes);
  assert.equal(saved?.payload.lesson.segments[1].deck.beats.length, 2);
  assert.deepEqual(saved?.payload.lesson.segments.map(s => s.scene.modelId), [firstModel, 'mech-block-conveyor']);
  assert.equal(new Set(saved.payload.lesson.segments.map(s => s.id)).size, 2);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  await writeFile(artifacts + '/result.json', JSON.stringify({ pass: true, title, modelIds: saved.payload.lesson.segments.map(s => s.scene.modelId), revision: 12, editor: 'PASS', crossModelPresentation: 'PASS', previewIsolation: 'PASS', privateNotesOnPresenterOnly: true, errors, external }, null, 2));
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
