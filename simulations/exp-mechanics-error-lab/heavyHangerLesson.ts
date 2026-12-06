import type { MechanicsErrorParams, MechanicsErrorState } from './engine.js';
import { mechanicsErrorPresets } from './presets.js';

const stock=mechanicsErrorPresets.find(x=>x.id==='af-heavy-hanger-bend')?.params;
/** Changing the active hanger or ruler zero still belongs to this fixed six-mass sweep. */
export function exactHeavyHangerLesson(params:MechanicsErrorParams):boolean{
  return params.scenario==='heavy-hanger-bend'&&!!stock&&Object.entries(stock).every(([key,value])=>
    key==='hangerMassKg'||params[key as keyof MechanicsErrorParams]===value);
}

export function heavyHangerSummary(s:MechanicsErrorState,p:MechanicsErrorParams):string{
  return '精确 a=F/(M+F/g) · m≪M 才 a≈F/M · 六点 OLS k='+s.slopeFit.toFixed(3)+' ≠ 1/M='+ (1/p.cartMassKg).toFixed(2)+' kg⁻¹';
}
export function heavyHangerWorksheetNote(s:MechanicsErrorState,p:MechanicsErrorParams):string{
  return heavyHangerSummary(s,p)+' · 圆点为模拟逐差';
}
