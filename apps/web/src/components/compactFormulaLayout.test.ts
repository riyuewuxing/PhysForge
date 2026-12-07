import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { compactFormulaLines } from './compactFormulaLayout.js';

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
