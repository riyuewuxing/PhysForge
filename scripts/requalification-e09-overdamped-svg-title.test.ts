import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '../packages/sim-sdk/src/index.js';
import { renderDiagramToSvg } from '../packages/export-studio/src/svgRenderer.js';
import { createInitialState } from '../simulations/em-lc-rlc-oscillation/engine.js';
import { emLcRlcOscillationPlugin as plugin } from '../simulations/em-lc-rlc-oscillation/plugin.js';
import { lcRlcPresets } from '../simulations/em-lc-rlc-oscillation/presets.js';

const oldTitle='LC/RLC 自由振荡与能量', newTitle='RLC 过阻尼：非振荡衰减与能量';
const originalName='actual-rlc-overdamped-circuit-energy-worksheet.svg';
const originalDigest='69e62a61051668dcf70f3b0f224ac5bd1816ec36a1b4461be1c4cc835ab116a7';
const archivedPose={
  "t": 1.2791666666666635,
  "mode": "rlc-damped",
  "inductanceH": 0.25,
  "capacitanceF": 0.25,
  "resistanceR": 3,
  "initialChargeC": 0.5,
  "driveVoltAmpUm": 10,
  "driveOmega": 6.325,
  "chargeQ": 0.08292349761821093,
  "currentI": -0.12669466793377446,
  "energyElectricJ": 0.013752612914474866,
  "energyMagneticJ": 0.002006442360356172,
  "initialEnergyJ": 0.5,
  "totalEmEnergyJ": 0.015759055274831037,
  "jouleHeatJ": 0.4842409448253762,
  "sourceWorkJ": 0,
  "energyResidualJ": 1.0020728691273462e-10,
  "uCapV": 0.3316939904728437,
  "uResV": -0.38008400380132334,
  "uIndV": 0.04839001332847964,
  "uDriveV": 0,
  "lossPowerW": 0.04815461664854813,
  "drivePowerW": 0,
  "naturalPeriod": 1.5707963267948966,
  "dampingRegime": 3,
  "responseKind": 0
} as const;
function params(id:string) {
  const preset=lcRlcPresets.find(q=>q.id===id);
  if(!preset)throw new Error('Missing actual preset '+id);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');

describe('isolated title-only readback from the original native held state',()=>{
  it('uses the actual production SVG renderer and changes exactly XML line 2',()=>{
    const p=params('rlc-overdamped-decay');
    // All exported observables are from the real native held snapshot in 47459560201,
    // not from a second run/integrator approximation. Nonobserved engine fields are
    // the same passive reference and absent crossing fields of the preset.
    const s={...createInitialState(p),...archivedPose};
    const ir=plugin.exportDiagramIR?.(s,p,{monochrome:true,showForceLabels:true,showTrajectory:true,showVelocityVectors:true});
    if(!ir)throw new Error('Plugin did not emit a DiagramIR');
    expect(ir.title).toBe(newTitle);
    const before=renderDiagramToSvg({...ir,title:oldTitle},{monochrome:true});
    const after=renderDiagramToSvg(ir,{monochrome:true});
    expect(sha(before)).toBe(originalDigest);
    const raw=process.env.PHYSFORGE_ORIGINAL_WORKSHEET;
    if(raw){
      expect(readFileSync(join(raw,originalName),'utf8')).toBe(before);
      const native=JSON.parse(readFileSync(join(raw,'report.json'),'utf8')) as {print:{pose:typeof archivedPose}};
      expect(native.print.pose).toEqual(archivedPose);
    }
    const a=before.split('\n'),b=after.split('\n');
    expect(a.length).toBe(b.length);
    expect(b.flatMap((line,k)=>line===a[k]?[]:[k+1])).toEqual([2]);
    expect(a[1]).toBe('  <title>'+oldTitle+'</title>');
    expect(b[1]).toBe('  <title>'+newTitle+'</title>');
    expect(after.replace(b[1]!,a[1]!)).toBe(before);
    const out=process.env.PHYSFORGE_TITLE_PROOF_OUT;
    if(out){
      mkdirSync(out,{recursive:true});
      writeFileSync(join(out,'overdamped-corrected-metadata-only.svg'),after);
      writeFileSync(join(out,'same-native-state-title-only.json'),JSON.stringify({
        originalRun:47459560201,originalArtifact:15905348468,originalName,
        stateT:s.t,changedLines1Based:[2],titleBefore:oldTitle,titleAfter:newTitle,
        shaBefore:sha(before),shaAfter:sha(after),bytesBefore:Buffer.byteLength(before),bytesAfter:Buffer.byteLength(after),
        bodyByteExactlyEqual:true,rawBrowserOriginalByteExactlyEqual:!!raw,
        source:'actual model IR and production export-studio renderDiagramToSvg at the retained native pose; not a second screenshot/test or a replacement proof for the UI'
      },null,2)+'\n');
    }
  });
  it.each(['rlc-critical-decay','rlc-damped-decay','lc-free-energy-exchange','rlc-series-resonance-peak'])
    ('keeps the preimage worksheet metadata outside the exact stock guard (%s)',id=>{
      const p=params(id);
      expect(plugin.exportDiagramIR?.(createInitialState(p),p).title)
        .toBe(p.mode==='rlc-ac-resonance'?'串联 RLC 受迫振荡与参考响应':oldTitle);
    });
});
