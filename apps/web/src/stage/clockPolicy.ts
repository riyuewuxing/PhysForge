import type { ParamRecord } from '@physforge/sim-sdk';

/** A hidden oscilloscope does not imply a frozen clock (an optical sweep can
 * still run). Only genuinely fixed comparison modes reject play AND step.
 * Re-evaluate against the live parameters, including imperative story edits. */
type Declaration='static-analytic'|((params:ParamRecord)=>'static-analytic'|'evolving');
export function fixedClock(id:string, params:ParamRecord, declaration?:Declaration):boolean {
  if ((typeof declaration==='function' ? declaration(params) : declaration)==='static-analytic') return true;
  switch(id) {
    case 'em-transformer-grid':
    case 'optics-wave-interference':
    case 'modern-photoelectric-compton': return true;
    case 'exp-mechanics-error-lab': return params.scenario==='synthetic-tape';
    case 'thermo-piston-gas-laws': return params.mode!=='stop-pin-cylinder';
    case 'thermo-cycles-kinetic-md': return params.mode!=='kinetic-md-box';
    case 'modern-rutherford-bohr': return params.mode==='bohr';
    case 'modern-nuclear-recoil-decay': return params.mode!=='half-life-mc';
    case 'comp-relativity-quantum-tunneling': return params.mode==='minkowski-relativity';
    default: return false;
  }
}

/** A steady lesson may still expose a real numerical step API to researchers. */
export function clockLockedFor(model:{
  meta:{id:string}; timeSemantics?:Declaration; classroomStatic?:(params:ParamRecord)=>boolean
},params:ParamRecord):boolean {
  return fixedClock(model.meta.id,params,model.timeSemantics)||model.classroomStatic?.(params)===true;
}
