/**
 * Experimental presentation-only layout. Preserve all mathematical tokens;
 * split only outer gathered/aligned rows and insert TeX layout breaks at
 * top-level punctuation/spacing. Do not modify piecewise or nested math.
 * No source formula definitions, solver state, or font minimum are changed.
 */
export function compactFormulaLines(source: string): string[] {
  const outer = source.trim().match(/^\\begin\{(gathered|aligned)\}([\s\S]*)\\end\{\1\}$/);
  const split = (text: string, mode: 'rows' | 'breaks'): string[] => {
    let braces=0, environments=0, parens=0, line='';
    const lines:string[]=[];
    for(let i=0;i<text.length;){
      if(text[i]==='\\'){
        const cmd=text.slice(i).match(/^\\(?:[A-Za-z]+|.)/s)?.[0]??'\\';
        if(cmd==='\\begin'||cmd==='\\end'){
          const env=text.slice(i+cmd.length).match(/^\{[^{}]+\}/)?.[0];
          if(env){environments+=cmd==='\\begin'?1:-1;line+=cmd+env;i+=cmd.length+env.length;continue;}
        }
        const atTop=braces===0&&environments===0&&parens===0;
        if(mode==='rows'&&atTop&&cmd==='\\\\'){
          lines.push(line);line='';i+=cmd.length;continue;
        }
        line+=cmd;i+=cmd.length;
        if(mode==='breaks'&&atTop&&['\\quad','\\qquad','\\;','\\ '].includes(cmd))line+='\\allowbreak ';
        continue;
      }
      const c=text[i++];
      const atTop=braces===0&&environments===0&&parens===0;
      if(mode==='rows'&&atTop&&c==='&')continue; // outer aligned column marker, not an escaped ampersand
      line+=c;
      if(mode==='breaks'&&atTop&&(c===','||c===';'))line+='\\allowbreak ';
      if(c==='{')braces++;
      if(c==='}')braces--;
      if(braces===0&&environments===0){if(c==='('||c==='[')parens++;if(c===')'||c===']')parens=Math.max(0,parens-1);}
    }
    lines.push(line);return lines;
  };
  if(outer && outer[2] !== undefined){
    const rows=split(outer[2], 'rows');
    if(rows.every(s=>s.trim().length>0))return rows.flatMap(s=>compactFormulaLines(s));
  }
  return split(source,'breaks');
}
