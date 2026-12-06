import type { MechanicsErrorParams, MechanicsErrorState } from './engine.js';
import { mechanicsErrorPresets } from './presets.js';

const stock=mechanicsErrorPresets.find(x=>x.id==='af-over-compensated-a-intercept')?.params;
/** An active hanger or ruler origin edit is still the same calibrated sweep. */
export function exactOverCompensatedLesson(params:MechanicsErrorParams):boolean{
  return params.scenario==='over-compensated'&&!!stock&&Object.entries(stock).every(([key,value])=>
    key==='hangerMassKg'||params[key as keyof MechanicsErrorParams]===value);
}
function signed(value:number):string{return (value>0?'+':'')+value.toFixed(4);}
export function overCompensatedIntercepts(s:MechanicsErrorState):string{
  return '理论 a₀='+signed(s.analyticInterceptA)+' m/s²（F=0 未采点） · OLS 外推 a='+signed(s.interceptFitA)+' m/s²';
}
