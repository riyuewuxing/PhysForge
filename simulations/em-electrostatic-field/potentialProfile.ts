import {evalPointChargePotentialAndField,type ElectrostaticParams} from './engine.js';

/** Equal positive sources teach the perpendicular bisector, not the
 * horizontal cut used by the other two-source classroom examples. */
export function pointChargePotentialProfile(p:ElectrostaticParams) {
  const perpendicular=p.mode==='dipole-point-charges'&&p.q1MicroC>0&&p.q1MicroC===p.q2MicroC;
  const midpoint=(p.x1+p.x2)/2;
  const axis=perpendicular?'y':'x';
  const title=perpendicular?'φ* 中垂线 · x='+midpoint.toFixed(2)+' m':'φ* 剖面 · y=0.25 m';
  const samples=Array.from({length:101},(_,i)=>{
    const s=(i-50)*.056;
    return perpendicular?evalPointChargePotentialAndField(midpoint,s,p).phi:
      evalPointChargePotentialAndField(-2.8+i*5.6/100,.25,p).phi;
  });
  return {axis,title,samples};
}
