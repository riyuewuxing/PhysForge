// This isolated test is mounted next to the two exact engine blobs, never shipped.
import {it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {magnetic3dPresets} from './presets.js';
import {em3dMagneticFieldsPlugin as plugin} from './plugin.js';
import * as before from './r6-engine.js';
import * as now from './engine.js';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
it('all shipped 3D references, 30 s, identical 240 Hz values, ordered state, events and entire trail',()=>{
  const out={product:process.env.PF_UI_PRODUCT,prior:process.env.PF_OLD,source:process.env.GITHUB_SHA,rows:[],cpu:[]};
  expect(magnetic3dPresets).toHaveLength(9);
  const h=1/240;
  for (const row of magnetic3dPresets) {
    const p=resolvePluginParams(plugin.paramSchema,row.params);
    let a=before.createInitialState(p),b=now.createInitialState(p);
    expect(isDeepStrictEqual(a,b)).toBe(true);
    const digest=createHash('sha256');
    const left=before.getMagneticDisplayFieldLines(p),right=now.getMagneticDisplayFieldLines(p);
    expect(isDeepStrictEqual(left,right)).toBe(true);
    let maxSpeedError=0;
    for (let i=1;i<=7200;i++){
      const aa=before.stepMagnetic3d(a,p,h),bb=now.stepMagnetic3d(b,p,h);
      if (!isDeepStrictEqual(aa,bb)||aa.halt||bb.halt) throw Error(row.id+' quantum '+i);
      a=aa.nextState;b=bb.nextState;
      maxSpeedError=Math.max(maxSpeedError,Math.abs(Math.hypot(b.velocity.x,b.velocity.y,b.velocity.z)-b.speed0));
      digest.update(JSON.stringify([b.position,b.velocity,b.t,b.bAtParticle,b.lorentzForce,b.trail.length,b.events]));
    }
    expect(Math.abs(b.t-30)).toBeLessThan(1e-10);
    expect(maxSpeedError).toBeLessThan(1e-9);
    out.rows.push({id:row.id,quanta:7200,t:b.t,visibleFieldLines:left.length,maxSpeedError,digest:digest.digest('hex')});
  }
  const p=resolvePluginParams(plugin.paramSchema,magnetic3dPresets.find(v=>v.id==='finite-solenoid-3d')!.params);
  for (const which of ['before','now','now','before','now','before','before','now']){
    const engine=which==='now'?now:before;
    let s=engine.createInitialState(p);const start=performance.now();
    for(let i=0;i<7200;i++)s=engine.stepMagnetic3d(s,p,h).nextState;
    const ms=performance.now()-start;
    out.cpu.push({which,ms,quanta:7200,t:s.t,position:s.position});
  }
  for(const sample of out.cpu)expect(sample.position).toStrictEqual(out.cpu[0].position);
  fs.writeFileSync('artifacts/chronology.json',JSON.stringify(out,null,2)+'\n');
},120000);
