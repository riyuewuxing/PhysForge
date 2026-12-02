/**
 * Parse an untrusted bounded JSON object without the native parser's
 * last-key-wins behavior. Native JSON.parse owns syntax/escape semantics;
 * the lexical walk only detects repeated decoded member names and enforces
 * depth/node budgets. No input data is included in errors.
 */
export function parseUniqueJson(text:string):unknown{
  const parsed:unknown=JSON.parse(text);
  let i=0,nodes=0;
  const ws=()=>{while(i<text.length&&/[\x20\t\r\n]/.test(text[i]!))i++;};
  const string=():string=>{
    const start=i++;
    while(i<text.length){
      const c=text[i++]!;
      if(c==='\\'){i++;continue;}
      if(c==='"')return JSON.parse(text.slice(start,i)) as string;
    }
    throw new SyntaxError('JSON string is incomplete.');
  };
  const value=(depth:number):void=>{
    if(++nodes>20000||depth>32)throw Error('JSON 结构超出安全预算。');
    ws();const c=text[i];
    if(c==='{'){
      i++;ws();const keys=new Set<string>();
      if(text[i]==='}'){i++;return;}
      while(i<text.length){
        ws();const key=string();
        if(keys.has(key))throw Error('JSON 含重复字段，不能唯一确定条件。');
        if(['__proto__','prototype','constructor'].includes(key))throw Error('JSON 含不安全字段。');
        keys.add(key);ws();i++; // colon, syntax already checked
        value(depth+1);ws();
        if(text[i++]==='}')return;
      }
    }else if(c==='['){
      i++;ws();if(text[i]===']'){i++;return;}
      while(i<text.length){
        value(depth+1);ws();if(text[i++]===']')return;
      }
    }else if(c==='"'){string();return;}
    else{
      while(i<text.length&&!/[\x20\t\r\n,\]}]/.test(text[i]!))i++;
      return;
    }
    throw new SyntaxError('JSON structure is incomplete.');
  };
  value(0);ws();
  if(i!==text.length)throw new SyntaxError('JSON structure is incomplete.');
  return parsed;
}
