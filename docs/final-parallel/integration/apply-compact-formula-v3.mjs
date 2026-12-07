import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir='apps/web/src/components/';
const helper='docs/final-parallel/integration/compactFormulaLayout-v3.probe.ts';
fs.copyFileSync(helper,dir+'compactFormulaLayout-v3.probe.ts');
const file=dir+'KatexFormulaCard.tsx';let s=fs.readFileSync(file,'utf8');
function replace(a,b){assert.ok(s.includes(a),'missing patch anchor '+a);s=s.replace(a,b);}
replace("import katex from 'katex';","import katex from 'katex';\nimport { compactFormulaLines } from './compactFormulaLayout-v3.probe.js';");
replace("  highlightedId?: string;","  highlightedId?: string;\n  compactReflow?: boolean;");
replace("  highlightedId\n}) => {","  highlightedId,\n  compactReflow = false\n}) => {");
replace("baseHtml: renderLatex(item.latex),\n        subHtml: item.substitutedLatex ? renderLatex(item.substitutedLatex) : null","baseHtml: (compactReflow ? compactFormulaLines(item.latex) : [item.latex]).map(renderLatex),\n        subHtml: item.substitutedLatex ? (compactReflow ? compactFormulaLines(item.substitutedLatex) : [item.substitutedLatex]).map(renderLatex) : null");
replace("    [items]\n  );","    [items, compactReflow]\n  );");
replace('data-formula-id={item.id} data-highlighted=', 'data-formula-id={item.id} data-source-latex={compactReflow ? item.latex : undefined} data-source-substituted-latex={compactReflow ? item.substitutedLatex : undefined} data-highlighted=');
replace('          <div\n            className={\x60pf-katex-row overflow-x-auto \x24{compact ? \x27pf-right-formula text-slate-100\x27 : \x27text-sm\x27}\x60}\n            dangerouslySetInnerHTML={{ __html: item.baseHtml }}\n          />\n          {showSubstituted && item.subHtml && (\n            <div\n              className="pf-katex-row overflow-x-auto text-[11px] text-emerald-400/95"\n              dangerouslySetInnerHTML={{ __html: item.subHtml }}\n            />\n          )}', '          {item.baseHtml.map((html, i) => <div key={i}\n            className={\x60pf-katex-row overflow-x-auto \x24{compact ? \x27pf-right-formula text-slate-100\x27 : \x27text-sm\x27}\x60}\n            dangerouslySetInnerHTML={{ __html: html }}\n          />)}\n          {showSubstituted && item.subHtml && item.subHtml.map((html,i) => (\n            <div key={i}\n              className="pf-katex-row overflow-x-auto text-[11px] text-emerald-400/95"\n              dangerouslySetInnerHTML={{ __html: html }}\n            />\n          ))}');
fs.writeFileSync(file,s);
const control=dir+'RightControlPanel.tsx';let c=fs.readFileSync(control,'utf8');const anchor='<KatexFormulaCard items={telemetry.formulaItems} compact showSubstituted={showLiveSubstituted} />';assert.ok(c.includes(anchor));fs.writeFileSync(control,c.replace(anchor,'<KatexFormulaCard items={telemetry.formulaItems} compact compactReflow showSubstituted={showLiveSubstituted} />'));
fs.appendFileSync('apps/web/src/index.css','\n/* Experimental fixture only: enable KaTeX semantic line breaks in the workbench. */\n#root [data-testid="right-control-panel"] .pf-right-formula .katex { white-space: normal; }\n#root [data-testid="right-control-panel"] .pf-katex-row { padding-bottom: 7px; }\n@media (min-width:1000px) and (min-height:500px) and (orientation:landscape) { #root [data-testid="right-control-panel"] [data-testid="formula-card"] { margin-inline: calc(-6 * var(--pf-ref-unit)); padding-inline: calc(5 * var(--pf-ref-unit)); } }\n');

// Augment, never replace the existing strict browser assertions.
// Report the exact original source and computed row font for a separate
// source-token and minimum-readable-size check after the browser run.
const audit='scripts/visual-audit.mjs';
let a=fs.readFileSync(audit,'utf8');
const auditAnchor="id:item.dataset.formulaId,rows:";
const pos=a.indexOf(auditAnchor);assert.ok(pos>=0&&a.indexOf(auditAnchor,pos+1)===-1);
a=a.replace(auditAnchor,"id:item.dataset.formulaId,source:item.dataset.sourceLatex,substituted:item.dataset.sourceSubstitutedLatex,rows:");
const rowAnchor="rendered:!!n.querySelector('.katex')";
assert.ok(a.includes(rowAnchor));a=a.replace(rowAnchor,rowAnchor+",fontPx:parseFloat(getComputedStyle(n.querySelector('.katex')??n).fontSize)");
fs.writeFileSync(audit,a);

a=fs.readFileSync(audit,'utf8');
const resultAnchor="result.status=result.issues.length||errors.length||externalRequests.length?'FAIL':'PASS';";
assert.ok(a.includes(resultAnchor)&&a.indexOf(resultAnchor)===a.lastIndexOf(resultAnchor));
a=a.replace(resultAnchor,resultAnchor+"\n          const sampleKeys=new Set(['uniform-zero-field','uniform-parallel-only','fixed-rod-support-moment','fdtd-overlap-invalid','hohmann-geo-transfer','spring-initial-release','rlc-series-resonance-peak','grating-missing-order-3','circle-magnetic-focusing','cyclotron-classic-vs-rel']);\n          if(sampleKeys.has(preset)){\n            const sampleRows=card.locator('[data-formula-id] > .overflow-x-auto');\n            const checks=[];\n            for(let i=0;i<await sampleRows.count();i++){\n              const row=sampleRows.nth(i);await row.scrollIntoViewIfNeeded();\n              checks.push(await row.evaluate(n=>{\n                const b=n.getBoundingClientRect(),panel=n.closest('[data-testid=\"right-control-panel\"]'),r=panel.getBoundingClientRect(),scroll=n.closest('.pf-parameter-scroll');\n                return {visible:b.top>=Math.max(0,r.top)-1&&b.bottom<=Math.min(innerHeight,r.bottom)+1,width:b.width,scrollTop:scroll?.scrollTop??null};\n              }));\n            }\n            result.sampleReachability=checks;\n            if(checks.some(c=>!c.visible)){result.issues.push('sample formula row not reachable by real scroll');result.status='FAIL';}\n            await page.screenshot({path:path.join(OUT_DIR,model+'-'+preset+'-formula-sample-bottom.png')});\n            await card.getByTestId('btn-toggle-formula-values').scrollIntoViewIfNeeded();\n            await page.screenshot({path:path.join(OUT_DIR,model+'-'+preset+'-formula-sample-top.png')});\n          }\n");
fs.writeFileSync(audit,a);
