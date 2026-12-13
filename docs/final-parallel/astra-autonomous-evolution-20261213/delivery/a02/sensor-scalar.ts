// Type-only import from the subject SDK. No model, plugin, registry or mixed fixture.
import type { ControlHandle, ParamValue } from '../packages/sim-sdk/src/index.js';
type Reading = 'hallCurrentA' | 'hallThicknessM' | 'flowDiameterM';
type Edit = ReturnType<ControlHandle['onDrag']>;
function finiteEdit(patch: Edit, key: Reading): number {
  if (!Object.hasOwn(patch, key)) throw new TypeError('missing '+key);
  const n: ParamValue | undefined = patch[key];
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new TypeError('not a finite '+key);
  return n;
}
const hallPatch: Edit={hallCurrentA:3,hallThicknessM:0.0005,carrierType:'electron'};
const flowPatch: Edit={flowDiameterM:0.2};
const current: number = finiteEdit(hallPatch, 'hallCurrentA');
const thickness: number = finiteEdit(hallPatch, 'hallThicknessM');
const diameter: number = finiteEdit(flowPatch, 'flowDiameterM');
if(current!==3||thickness!==0.0005||diameter!==.2)throw Error('readout');
const missing:Edit={}, inherited:Edit=Object.create({hallCurrentA:3});
const wrong:Edit[]=[missing,inherited,{hallCurrentA:'3'},{hallCurrentA:true},{hallCurrentA:NaN},{hallCurrentA:Infinity},{hallCurrentA:-Infinity}];
for(const bad of wrong){
  let rejected=false;
  try{finiteEdit(bad,'hallCurrentA');}catch(e){rejected=e instanceof TypeError;}
  if(!rejected)throw Error('accepted missing, inherited, coerced or nonfinite value');
}
if(finiteEdit({hallCurrentA:0},'hallCurrentA')!==0)throw Error('rejected exact zero');
console.log(JSON.stringify({current,thickness,diameter,negativeControls:wrong.length,zero:'accepted'}));
