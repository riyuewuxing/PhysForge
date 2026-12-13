import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { compactFormulaLines, stageReadoutLines } from './compactFormulaLayout.js';

describe('workbench-only formula reflow', () => {
  const r = String.raw;
  function valid(rows: string[]) {
    for (const row of rows) expect(() => katex.renderToString(row,{throwOnError:true})).not.toThrow();
    return rows;
  }
  it('preserves exact fixed-rod terms across ordinary parentheses', () => {
    expect(valid(compactFormulaLines(r`\begin{aligned}M_O&=L(R_y\cos\alpha\\&\quad-R_x\sin\alpha)\end{aligned}`))).toEqual([r`M_O=L(R_y\cos\alpha`,r`\quad\allowbreak -R_x\sin\alpha)`]);
  });
  it('keeps a nested piecewise expression intact', () => {
    const expr=r`a(t)=\begin{cases}a_0,&0\le\tau<T/2\\-a_0,&T/2\le\tau<T\end{cases}`;
    expect(valid(compactFormulaLines(expr))).toEqual([expr]);
  });
  it('keeps multi-column alignment intact', () => {
    const expr=r`\begin{aligned}a&=1&b&=2\\c&=3&d&=4\end{aligned}`;
    expect(valid(compactFormulaLines(expr))).toEqual([expr]);
  });
  it('does not split paired delimiters or units', () => {
    const expr=r`\sqrt{GM/r_1}\left(\sqrt{\frac{2r_2}{r_1+r_2}}-1\right)`;
    expect(valid(compactFormulaLines(expr))).toEqual([r`\sqrt{GM/r_1}\allowbreak \left(\sqrt{\frac{2r_2}{r_1+r_2}}-1\right)`]);
    const unit=r`F=10.0\,\mathrm N`;
    expect(valid(compactFormulaLines(unit))).toEqual([unit]);
  });
  it('splits two exact authored prose rows without losing characters', () => {
    expect(valid(compactFormulaLines(r`\text{零磁力：直线运动或静止，}`))).toEqual([r`\text{零磁力：}`,r`\text{直线运动}`,r`\text{或静止，}`]);
    expect(valid(compactFormulaLines(r`\text{开口重叠，请调整参数}`))).toEqual([r`\text{开口重叠，}`,r`\text{请调整参数}`]);
  });
  it('preserves source order in gathered and nested gathered rows', () => {
    expect(valid(compactFormulaLines(r`\begin{gathered}x=0\\\begin{gathered}v=1\\a=0\end{gathered}\end{gathered}`))).toEqual(['x=0','v=1','a=0']);
  });
});

describe('E08 projector power ledger',()=>{
  it('keeps every digit, unit and operator in sequence, including zero-loss and high-load cases',()=>{
    for(const [a,b] of [['92000.0','8000.0'],['100000.0','0.0'],['950000.0','50000.0']]){
      const [lhs,rhs]=['P_r+\\Delta P=',a+'+'+b+'\\,\\mathrm W'];
      const input='\\begin{gathered}P=100000.0\\,\\mathrm W\\\\'+lhs+rhs+'\\end{gathered}';
      const out=stageReadoutLines('grid-power',input,false);
      expect(out).toEqual(['P=100000.0\\,\\mathrm W',lhs,rhs]);
      expect(out.join('')).toBe(compactFormulaLines(input).join(''));
      for(const row of out)expect(()=>katex.renderToString(row,{throwOnError:true})).not.toThrow();
      expect(stageReadoutLines('other',input,false)).toEqual([input]);
    }
  });
  it('does not split the ideal transformer or nested equations',()=>{
    const original='\\begin{gathered}P_0=1000\\,\\mathrm W\\\\P_1=950\\,\\mathrm W\\end{gathered}';
    expect(stageReadoutLines('grid-power',original,false)).toEqual([original]);
  });
});
