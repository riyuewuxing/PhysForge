import { describe, expect, it } from 'vitest';
import { checkedControlEdits, readControlNumber, type ControlHandle, type ParamRecord } from './index.js';

type Edit = ReturnType<ControlHandle['onDrag']>;
const schema = [
  {key:'hallCurrentA',kind:'number'}, {key:'hallThicknessM',kind:'number'},
  {key:'flowDiameterM',kind:'number'}, {key:'carrierType',kind:'select'}, {key:'trace',kind:'boolean'}
] as const;

describe('isolated numeric consumer of a mixed control edit (no plugin or fixture)', () => {
  it('narrows all three number reads, preserves non-numeric siblings and exact zero', () => {
    const edit: Edit = {hallCurrentA:3, hallThicknessM:.0005, flowDiameterM:.2, carrierType:'electron', trace:false};
    const current: number = readControlNumber(edit,'hallCurrentA');
    const thickness: number = readControlNumber(edit,'hallThicknessM');
    const diameter: number = readControlNumber(edit,'flowDiameterM');
    expect([current, thickness, diameter]).toEqual([3, .0005, .2]);
    expect(checkedControlEdits(edit, schema)).toEqual(edit);
    expect(readControlNumber({flowDiameterM:0},'flowDiameterM')).toBe(0);
  });
  for (const key of ['hallCurrentA','hallThicknessM','flowDiameterM']) {
    it('never reads a missing, inherited or computed '+key, () => {
      let invoked=false;
      const getters: ParamRecord = Object.defineProperty({}, key, {get(){invoked=true;return 1;}});
      const inherited: ParamRecord = Object.create({[key]:1});
      for(const obj of [{},inherited,getters]) expect(()=>readControlNumber(obj,key)).toThrow(TypeError);
      expect(checkedControlEdits(getters,schema)).toBeNull();
      expect(invoked).toBe(false);
    });
    for(const value of ['3',true,NaN,Infinity,-Infinity]) {
      it('rejects '+typeof value+' '+String(value)+' for '+key+' before a partial edit', () => {
        const invalid: Edit = {[key]:value, trace:true, carrierType:'electron'};
        expect(()=>readControlNumber(invalid,key)).toThrow(TypeError);
        expect(checkedControlEdits(invalid,schema)).toBeNull();
      });
    }
  }
  it('does not coerce non-numeric controls either', () => {
    expect(checkedControlEdits({trace:1},schema)).toBeNull();
    expect(checkedControlEdits({carrierType:true},schema)).toBeNull();
    expect(checkedControlEdits({hallCurrentA:0,unknownKey:20},schema)).toEqual({hallCurrentA:0});
  });
});
