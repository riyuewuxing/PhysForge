import fs from 'node:fs';
import assert from 'node:assert/strict';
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
