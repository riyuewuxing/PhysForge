/**
 * Presentation-only TeX reflow. Never modify nested cases/arrays or any
 * mathematical token. Only flatten complete single-equation display rows
 * and insert TeX's zero-width layout opportunities at top-level boundaries.
 */
export function compactFormulaLines(source: string): string[] {
  // Exact prose-only rows: retain original characters, punctuation and order.
  if(source.trim()==='\\text{零磁力：直线运动或静止，}')return ['\\text{零磁力：}','\\text{直线运动}','\\text{或静止，}'];
  if(source.trim()==='\\text{开口重叠，请调整参数}')return ['\\text{开口重叠，}','\\text{请调整参数}'];
  const outer = source.trim().match(/^\\begin\{(gathered|aligned)\}([\s\S]*)\\end\{\1\}$/);
  function scan(text: string, mode: 'rows' | 'breaks'): {lines:string[]; safe:boolean} {
    let braces=0, environments=0, parens=0, delimiters=0, line='', safe=true, columns=0;
    const lines:string[]=[];
    for(let i=0;i<text.length;){
      if(text[i]==='\\'){
        const cmd=text.slice(i).match(/^\\(?:[A-Za-z]+|.)/s)?.[0]??'\\';
        if(cmd==='\\begin'||cmd==='\\end'){
          const env=text.slice(i+cmd.length).match(/^\{[^{}]+\}/)?.[0];
          if(env){environments+=cmd==='\\begin'?1:-1;line+=cmd+env;i+=cmd.length+env.length;if(environments<0)safe=false;continue;}
        }
        const atTop=braces===0&&environments===0&&delimiters===0&&(mode==='rows'||parens===0);
        if(mode==='rows'&&atTop&&cmd==='\\\\'){
          if(text[i+cmd.length]==='[')safe=false; // optional row spacing not handled
          lines.push(line);line='';columns=0;i+=cmd.length;continue;
        }
        // A paired \left...\right group remains indivisible. Allow a break
        // before an implicitly multiplied factor, not between its delimiters.
        if(mode==='breaks'&&atTop&&cmd==='\\left'&&/[}\dA-Za-z)]\s*$/.test(line))line+='\\allowbreak ';
        if(cmd==='\\left')delimiters++;
        if(cmd==='\\right')delimiters--;
        line+=cmd;i+=cmd.length;
        if(mode==='breaks'&&atTop&&['\\quad','\\qquad','\\;','\\ '].includes(cmd))line+='\\allowbreak ';
        // Keep ordinary number-unit thin spaces intact. The explicit
        // conditional prose prefix may occupy its own visual line.
        if(mode==='breaks'&&atTop&&cmd==='\\,'&&/\\text\{[^{}]+[：:]\}\\,\s*$/.test(line))line+='\\allowbreak ';
        continue;
      }
      const c=text[i++];
      const atTop=braces===0&&environments===0&&delimiters===0&&(mode==='rows'||parens===0);
      if(mode==='rows'&&atTop&&c==='&'){
        columns++;if(columns>1)safe=false;continue;
      }
      line+=c;
      if(mode==='breaks'&&atTop&&(c===','||c===';'))line+='\\allowbreak ';
      if(c==='{')braces++;
      if(c==='}')braces--;
      // Delimiters consumed by \left/\right are not plain parentheses.
      if(braces===0&&environments===0&&delimiters===0){
        if((c==='('||c==='[')&&!line.slice(0,-1).endsWith('\\right'))parens++;
        if((c===')'||c===']')&&!line.slice(0,-1).endsWith('\\right'))parens=Math.max(0,parens-1);
      }
    }
    lines.push(line);
    return {lines,safe:safe&&braces===0&&environments===0&&delimiters===0};
  }
  if(outer && outer[2]!==undefined){
    const rows=scan(outer[2],'rows');
    if(rows.safe&&rows.lines.every(s=>s.trim().length>0))return rows.lines.flatMap(s=>compactFormulaLines(s));
  }
  const result=scan(source,'breaks');
  return result.safe?result.lines:[source];
}

/** Stage projector only. In E08 the two nonnegative powers are a single
 * numerical sum with ONE unit. Keep the whole sum and its unit together;
 * never convert it to two independently rounded or relabelled quantities.
 * Other authored formulae and all export strings stay untouched. */
export function stageReadoutLines(id:string, source:string, compact:boolean):string[] {
  if(id==='grid-power'&&source.includes(String.raw`P_r+\Delta P=`)){
    return compactFormulaLines(source).flatMap(row=>{
      const match=/^(P_r\+\\Delta P=)(\d+\.\d+\+\d+\.\d+\\,\\mathrm W)$/.exec(row);
      return match ? [match[1]!,match[2]!] : [row];
    });
  }
  return compact?compactFormulaLines(source):[source];
}
