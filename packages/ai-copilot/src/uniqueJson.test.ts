import {describe,it,expect} from 'vitest';
import {parseUniqueJson} from './uniqueJson.js';
describe('unambiguous bounded JSON',()=>{
  it('preserves JSON semantics including escaped quotes, braces, unicode and repeated names in distinct objects',()=>{
    const text='{"a":[{"x":-1.2e-3},{"x":"a\\\\b\\"{[]}:,"}],"b":null,"c":true,"d":"\\u03bc"}';
    expect(parseUniqueJson(text)).toEqual(JSON.parse(text));
    expect(parseUniqueJson(' [ {}, [], false, 1, "x" ] ')).toEqual([{},[],false,1,'x']);
  });
  it('rejects literal and escaped duplicate names, even when values agree',()=>{
    for(const text of ['{"x":1,"x":1}','{"x":1,"\\u0078":2}','{"a":[{"time":1,"ti\\u006de":2}]}','{"a":{"unit":"kg","unit":"s"}}'])
      expect(()=>parseUniqueJson(text)).toThrow('重复');
  });
  it('rejects dangerous names, invalid syntax and structure budgets',()=>{
    for(const text of ['{"__proto__":{}}','{"a":{"constr\\u0075ctor":1}}','[{"prototype":0}]'])expect(()=>parseUniqueJson(text)).toThrow('不安全');
    expect(()=>parseUniqueJson('{"x":1,}')).toThrow(SyntaxError);
    expect(()=>parseUniqueJson('['.repeat(40)+'0'+']'.repeat(40))).toThrow('预算');
    expect(()=>parseUniqueJson('['+Array(20001).fill('0').join(',')+']')).toThrow('预算');
  });
});
