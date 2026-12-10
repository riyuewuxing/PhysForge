import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {basePrefix,oppositeIndex,isAllowedRequest,startSubpathServer,launchBrowser} from './e2e-subpath-and-export.mjs';
const out='artifacts/p03-safe-export';fs.mkdirSync(out,{recursive:true});const distDir=path.resolve('apps/web/dist');
async function armHybrid(page) {
  await page.evaluate(() => {
    window.__PF_MORPH_RECEIPT={active:true,states:[],last:null,first:null};
  });
}
async function nativeHybridReceipt(page,name) {
  const probed=await page.evaluate(()=>{
    const r=window.__PF_MORPH_RECEIPT;
    r.active=false;return {states:r.states,first:r.first};
  });
  const interior=probed.states.filter(x=>x.progress>0&&x.progress<1&&x.width>0&&x.height>0);
  const receipt={states:probed.states,interior:interior.length,actualFrame:null};
  if(probed.first?.png){
    const bytes=Buffer.from(probed.first.png,'base64');
    assert.ok(bytes.length>4096);
    const namePNG=name+'-first-interior.png';
    fs.writeFileSync(out+'/'+namePNG,bytes);
    receipt.actualFrame={file:namePNG,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),
      progress:probed.first.progress,width:probed.first.width,height:probed.first.height};
  }
  fs.writeFileSync(out+'/'+name+'-hybrid.json',JSON.stringify(receipt,null,2)+'\n');
  assert.ok(interior.length>0&&receipt.actualFrame,name+' did not draw a real intermediate WebGL frame '+JSON.stringify(receipt.states));
  return receipt;
}

async function auditV3Morph(page, origin, screenshot) {
  const cases = [['E10','em-3d-magnetic-fields','finite-solenoid-3d'],['E04','em-induction-double-rod','single-rod-battery-drive']];
  const report = [];
  for (const [code, id, preset] of cases) {
    const url = new URL(origin);
    url.searchParams.set('model', id);url.searchParams.set('preset',preset);
    await page.goto(url.toString(), { waitUntil: 'networkidle' });
    await page.waitForFunction(modelId => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId, id, { timeout: 20000 });
    const enter = page.getByTestId('btn-fullscreen-speech');
    if (await enter.isVisible()) await enter.click();
    const toggle = page.getByTestId('btn-view-3d-fullscreen');
    await toggle.waitFor({ state: 'visible' });
    if ((await toggle.textContent())?.includes('3D 空间')) await toggle.click();
    const spatial = page.getByTestId('three-stage-container');
    await spatial.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => Number(document.querySelector('[data-testid="three-stage-container"]')?.getAttribute('data-morph-t') ?? 'NaN') === 0, null, { timeout: 15000 });
    if (screenshot) await screenshot(code + '_3d');
    // Record the actual draw before the real input, rather than waiting
    // until after Playwright's click promise resolves on the busy runner.
    await armHybrid(page);
    await toggle.click();
    await spatial.waitFor({ state: 'detached', timeout: 15000 });
    await page.getByTestId('simulation-canvas').waitFor({ state: 'visible' });
    const flatten=await nativeHybridReceipt(page,code+'_3d-to-flat');
    if (screenshot) await screenshot(code + '_flat');
    await armHybrid(page);
    await toggle.click();
    await spatial.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => Number(document.querySelector('[data-testid="three-stage-container"]')?.getAttribute('data-morph-t') ?? 'NaN') === 0, null, { timeout: 15000 });
    const raise=await nativeHybridReceipt(page,code+'_flat-to-3d');
    await toggle.click();
    await spatial.waitFor({ state: 'detached', timeout: 15000 });
    await page.getByTestId('simulation-canvas').waitFor({ state: 'visible' });
    report.push({ model: id, intermediateMorph: true, flatCanvas: true, roundTrip: true,flatten,raise });
  }
  return report;
}

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('apps/web/dist/index.html 不存在，请先运行 VITE_BASE_PATH=/PhysForge/ pnpm build');
  }

  const { server, origin } = await startSubpathServer();
  let browser;
  const consoleErrors = [];
  const pageErrors = [];
  const failedResponses = [];
  const externalRequests = [];

  try {
    const rootLeakResponse = await fetch(origin + oppositeIndex);
    if (rootLeakResponse.status !== 404) {
      throw new Error(`Opposite base path ${oppositeIndex} must be rejected with 404, received ${rootLeakResponse.status}`);
    }

    browser = await launchBrowser();
    // This pass validates subpath routing and exports; service-worker lifecycle is exercised separately from the static preview server.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
    await context.route('**/*',r=>{const u=r.request().url();return isAllowedRequest(u,origin)?r.continue():(externalRequests.push(u),r.abort())});
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
    });
    page.on('request', (request) => {
      const requestUrl = request.url();
      if (!isAllowedRequest(requestUrl, origin)) {
        externalRequests.push(requestUrl);
      }
    });

    await page.addInitScript(() => {
      window.__CAPTURED_BLOBS = [];
      for(const api of [window.WebGL2RenderingContext, window.WebGLRenderingContext]){
        if(!api)continue;
        for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
          const original=api.prototype[key];
          if(typeof original!=='function')continue;
          api.prototype[key]=function(...args){
            const result=Reflect.apply(original,this,args);
            const receipt=window.__PF_MORPH_RECEIPT;
            if(!receipt?.active)return result;
            const canvas=this.canvas,stage=canvas.closest?.('[data-testid="three-stage-container"]');
            const progress=Number(stage?.dataset.morphT);
            if(!stage||!Number.isFinite(progress)||progress===receipt.last||
              this.getParameter(this.FRAMEBUFFER_BINDING)!==null)return result;
            receipt.last=progress;
            const r={progress,width:this.drawingBufferWidth,height:this.drawingBufferHeight,at:performance.now()};
            receipt.states.push(r);
            if(progress>0&&progress<1&&!receipt.first){
              receipt.first=r;
              // The microtask executes after the complete real draw call stack,
              // not on a half-painted mesh and not on a simulated CSS frame.
              queueMicrotask(()=>{
                if(canvas.isConnected&&canvas.width===r.width&&canvas.height===r.height){
                  receipt.first={...r,png:canvas.toDataURL('image/png').split(',')[1]};
                }
              });
            }
            return result;
          };
        }
      }
      const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
      const rows=[];
      window.__PF_LIFECYCLE=rows;
      EventTarget.prototype.addEventListener=function(type,listener,...options){
        if(this===window&&(type==='pagehide'||type==='unload'))rows.push({type,listener,active:true,stack:new Error().stack});
        return Reflect.apply(add,this,[type,listener,...options]);
      };
      EventTarget.prototype.removeEventListener=function(type,listener,...options){
        if(this===window&&(type==='pagehide'||type==='unload'))for(const row of rows)if(row.type===type&&row.listener===listener)row.active=false;
        return Reflect.apply(remove,this,[type,listener,...options]);
      };
      const createObjectURL = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (value) => {
        if (value instanceof Blob) window.__CAPTURED_BLOBS.push(value);
        return createObjectURL(value);
      };
    });

    const initialResponse=await page.goto(`${origin}${basePrefix}?model=em-induction-double-rod&preset=single-rod-battery-drive`, { waitUntil: 'networkidle' });
    if(initialResponse?.headers()['permissions-policy']!=='unload=()')throw new Error('Explicit unload deny policy missing');
    await page.waitForSelector('[data-testid="simulation-canvas"]', { timeout: 15000 });
    // Start the fixed-step loop so the canvas produces advancing frames in headless browsers.
    await page.getByTestId('btn-play-pause').click();
    await page.waitForTimeout(500);
    const frames=await page.evaluate(()=>new Promise(ok=>{const times=[],cut=performance.now();function sample(t){times.push(t);if(times.length>=120||t-cut>10000)ok(times);else requestAnimationFrame(sample)}requestAnimationFrame(sample)}));
    const dt=frames.slice(1).map((t,i)=>t-frames[i]).sort((a,b)=>a-b);if(dt.length<30||dt.some(n=>!Number.isFinite(n)||n<=0))throw Error('Missing true animation samples');
    const perf={samples:frames.length,spanMs:frames.at(-1)-frames[0],medianDtMs:dt[Math.floor(dt.length*.5)],p95DtMs:dt[Math.floor(dt.length*.95)],maxDtMs:dt.at(-1),environment:'headless public runner, not physical GPU/iPad/projector'};

    const directRecorderCheck = await page.evaluate(async () => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error('未找到主 Canvas');
      const candidates = ['video/webm', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', '']
        .filter((candidate) => !candidate || MediaRecorder.isTypeSupported(candidate));
      if (candidates.length === 0) throw new Error('浏览器不支持 WebM MediaRecorder');

      let lastResult = null;
      for (const mimeType of candidates) {
        const stream = canvas.captureStream(30);
        const chunks = [];
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        const videoTrack = stream.getVideoTracks()[0];
        let dataEvents = 0;
        recorder.ondataavailable = (event) => {
          dataEvents++;
          if (event.data.size > 0) chunks.push(event.data);
        };
        const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
        recorder.start(100);
        if (videoTrack && typeof videoTrack.requestFrame === 'function') videoTrack.requestFrame();
        await new Promise((resolve) => setTimeout(resolve, 800));
        if (recorder.state === 'recording') {
          if (videoTrack && typeof videoTrack.requestFrame === 'function') videoTrack.requestFrame();
          recorder.requestData();
        }
        recorder.stop();
        await stopped;
        for (const track of stream.getTracks()) track.stop();

        const blob = new Blob(chunks, { type: mimeType || recorder.mimeType || 'video/webm' });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        lastResult = {
          size: blob.size,
          mimeType: mimeType || recorder.mimeType || 'default',
          isEbml: bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3,
          dataEvents,
          track: videoTrack ? {
            kind: videoTrack.kind,
            readyState: videoTrack.readyState,
            muted: videoTrack.muted,
            width: videoTrack.getSettings().width,
            height: videoTrack.getSettings().height,
            supportsRequestFrame: typeof videoTrack.requestFrame === 'function'
          } : null,
          canvas: { width: canvas.width, height: canvas.height, pixels: canvas.toDataURL().length }
        };
        if (lastResult.size > 0 && lastResult.isEbml) return lastResult;
      }
      return lastResult;
    });
    if (directRecorderCheck.size <= 0 || !directRecorderCheck.isEbml) {
      throw new Error(`Canvas WebM 非空/EBML 校验失败: ${JSON.stringify(directRecorderCheck)}`);
    }

    await page.getByTestId('btn-export-studio').click();
    await page.waitForSelector('[data-testid="export-studio-drawer"]');
    await page.getByTestId('tab-export-media').click();

    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-strobe-composite').click();
    const pngDownload = await pngDownloadPromise;
    if (!pngDownload.suggestedFilename().endsWith('.png')) {
      throw new Error(`频闪导出文件扩展名错误: ${pngDownload.suggestedFilename()}`);
    }
    const pngCheck = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type === 'image/png');
      if (!blob) return { found: false, size: 0, signature: [] };
      return {
        found: true,
        size: blob.size,
        signature: [...new Uint8Array(await blob.slice(0, 4).arrayBuffer())]
      };
    });
    if (!pngCheck.found || pngCheck.size <= 500 || pngCheck.signature.join(',') !== '137,80,78,71') {
      throw new Error(`频闪 PNG 魔数/大小校验失败: ${JSON.stringify(pngCheck)}`);
    }

    await page.getByTestId('btn-toggle-webm-record').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="btn-toggle-webm-record"]')?.textContent?.includes('停止'));
    await page.waitForTimeout(800);
    const webmDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-toggle-webm-record').click();
    const webmDownload = await webmDownloadPromise;
    if (!webmDownload.suggestedFilename().endsWith('.webm')) {
      throw new Error(`WebM 录屏导出扩展名错误: ${webmDownload.suggestedFilename()}`);
    }
    const webmCheck = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type.startsWith('video/webm'));
      if (!blob) return { found: false, size: 0, type: '', isEbml: false };
      const bytes = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
      return {
        found: true,
        size: blob.size,
        type: blob.type,
        isEbml: bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
      };
    });
    if (!webmCheck.found || webmCheck.size <= 0 || !webmCheck.isEbml) {
      throw new Error(`导出工坊 WebM Blob 为空或缺少 EBML 头: ${JSON.stringify(webmCheck)}`);
    }

    await page.getByTestId('tab-export-svg').click();
    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-download-svg').click();
    const svgDownload = await svgDownloadPromise;
    const svgText = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type.startsWith('image/svg+xml'));
      return blob ? blob.text() : null;
    });
    if (!svgDownload.suggestedFilename().endsWith('.svg')) throw new Error(`SVG export filename is ${svgDownload.suggestedFilename()}`);
    if (typeof svgText !== 'string' || !svgText.includes('<svg') || !svgText.includes('</svg>')) {
      throw new Error('SVG 导出内容缺失或无效');
    }

    await page.getByTestId('tab-export-tikz').click();
    const tikzDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-download-tikz').click();
    const tikzDownload = await tikzDownloadPromise;
    const tikzText = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type.startsWith('text/plain'));
      return blob ? blob.text() : null;
    });
    if (!tikzDownload.suggestedFilename().endsWith('.tex')) throw new Error(`TikZ export filename is ${tikzDownload.suggestedFilename()}`);
    if (typeof tikzText !== 'string' || !tikzText.includes('\\begin{tikzpicture}') || !tikzText.includes('\\end{tikzpicture}')) {
      throw new Error('TikZ 导出内容缺失或无效');
    }

    await page.getByTestId('btn-close-export-studio').click();

    // Regression: the tools popup must not obscure the annotation toolbar.
    const lifecycleBefore=await page.evaluate(()=>window.__PF_LIFECYCLE.length);
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-annotation').click();
    const annotation = page.getByTestId('excalidraw-overlay');
    await annotation.waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForFunction(before=>window.__PF_LIFECYCLE.slice(before).some(row=>row.type==='pagehide'&&row.active),lifecycleBefore);
    const lifecycleAfter=await page.evaluate(before=>window.__PF_LIFECYCLE.slice(before).map(({type,active,stack})=>({type,active,stack})),lifecycleBefore);
    if(lifecycleAfter.some(row=>row.type==='unload'))throw new Error('Deprecated unload registered during annotation mount');
    // Dispatch the lifecycle callback, then verify the actual editor/export still works.
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})));
    await page.getByTestId('tools-menu').waitFor({ state: 'detached' });
    if (await page.getByTestId('btn-tools-menu').getAttribute('aria-expanded') !== 'false') {
      throw new Error('Annotation opened without closing the tools popup');
    }
    const annotationExport = annotation.getByTestId('export-annotated-png');
    const [annotationDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      annotationExport.click({ timeout: 30000 })
    ]);
    const annotationPng = fs.readFileSync(await annotationDownload.path());
    if (!annotationDownload.suggestedFilename().endsWith('-annotated.png') ||
        annotationPng.length <= 500 ||
        !annotationPng.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      throw new Error('Annotation export did not produce an actual PNG');
    }
    await annotation.getByRole('button', { name: '退出板书', exact: true }).click();
    await annotation.waitFor({ state: 'detached' });
    await page.waitForFunction(before=>window.__PF_LIFECYCLE.slice(before).every(row=>!row.active),lifecycleBefore);
    console.log('ANNOTATION_LIFECYCLE: PASS',JSON.stringify(lifecycleAfter));
    if (await page.getByTestId('tools-menu').count()) throw new Error('Annotation exit restored the obscuring tools popup');
    console.log('ANNOTATION_MENU_EXPORT: PASS', { pngBytes: annotationPng.length });
    const objects=[];for(const [key,download] of [['strobe',pngDownload],['recording',webmDownload],['diagram',svgDownload],['typeset',tikzDownload],['annotation',annotationDownload]]){const name=key+'-'+path.basename(download.suggestedFilename());await download.saveAs(path.join(out,name));const b=fs.readFileSync(path.join(out,name));objects.push({key,name,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});}
    const s=async(name)=>{await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});};
    const morph=await auditV3Morph(page,origin+basePrefix,s);assert.equal(morph.length,2);
    assert.deepEqual(consoleErrors,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(failedResponses,[]);assert.deepEqual(externalRequests,[]);
    const report={status:'PASS_SCOPED_REAL_EXPORTS_AND_HYBRID_CAMERA',source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,basePrefix,objects,morph,perf,directRecorderCheck,pngCheck,webmCheck,lifecycleAfter,externalRequests};
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));await context.close();
  }finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}}
await main();
