import type { MechanicsErrorParams, MechanicsErrorState } from './engine.js';
import { mechanicsErrorPresets } from './presets.js';

const stock=mechanicsErrorPresets.find(x=>x.id==='af-ideal-compensated-origin')?.params;
/** Active hanger and ruler zero do not change the fixed six-point force sweep. */
export function exactIdealCompensatedLesson(params:MechanicsErrorParams):boolean{
  return params.scenario==='ideal-compensated'&&!!stock&&Object.entries(stock).every(([key,value])=>
    key==='hangerMassKg'||params[key as keyof MechanicsErrorParams]===value);
}

export function idealCompensatedIntercepts(s:MechanicsErrorState):string{
  return '理论过原点 · OLS 外推 a₀='+s.interceptFitA.toFixed(4)+' m/s²';
}
export function idealCompensatedWorksheetNote(s:MechanicsErrorState):string{
  return 'a=F/(M+F/g) · '+idealCompensatedIntercepts(s)+' · 圆点为模拟逐差';
}
