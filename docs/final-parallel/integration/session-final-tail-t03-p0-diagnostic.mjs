import fs from 'node:fs';import assert from 'node:assert/strict';
const p='scripts/visual-audit.mjs',s=fs.readFileSync(p,'utf8');
const start='    // The hero layout must use the reclaimed space for the real coil, not';
const end="    const e10Path = path.join(OUT_DIR, 'P0_GOLD_E10_fullscreen_3d_1024x576.png');";
assert.equal(s.split(start).length,2);assert.equal(s.split(end).length,2);
let a=s.indexOf(start),b=s.indexOf(end,a);
const original=s.slice(a,b);
const debug=String.raw`    } catch(error) {
      const diagnostic=await page.evaluate(()=>{
        const find=id=>document.querySelector('[data-testid="'+id+'"]');
        const rect=id=>find(id)?.getBoundingClientRect().toJSON();
        const stage=find('three-stage-container'),card=find('fullscreen-formula');
        return {stage:rect('three-stage-container'),title:rect('fullscreen-title'),legend:rect('e10-legend-stack'),card:rect('fullscreen-formula'),controls:rect('fullscreen-controls'),axis:rect('three-axis-widget'),scrollWidth:card?.scrollWidth,clientWidth:card?.clientWidth,canvasWidth:stage?.querySelector('canvas')?.clientWidth,canvasHeight:stage?.querySelector('canvas')?.clientHeight,bounds:JSON.parse(stage?.dataset.e10SolenoidBounds??'null'),formula:!!card?.querySelector('[data-formula-id="local-helical-motion"] .katex'),readout:!!card?.querySelector('[data-readout-id="biot-savart-lorentz"] .katex'),katexErrors:card?.querySelectorAll('.katex-error').length};
      });
      fs.writeFileSync(path.join(OUT_DIR,'P0_E10_actual_failure.json'),JSON.stringify(diagnostic,null,2));
      await page.screenshot({path:path.join(OUT_DIR,'P0_E10_actual_failure.png')});
      throw error;
    }
`;
fs.writeFileSync(p,s.slice(0,a)+'    try {\n'+original+debug+s.slice(b));
