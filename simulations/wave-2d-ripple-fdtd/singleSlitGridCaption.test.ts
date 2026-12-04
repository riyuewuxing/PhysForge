import {describe,expect,it} from 'vitest';
import {fitSingleSlitGridCaption} from './diagram.js';

const view={width:951,height:411},tank={left:248.879,right:609.011,top:69.692,bottom:339.791};
const title={left:350,right:506,top:39.4,bottom:51.2};

describe('W02 single-slit grid caption',()=>{
 it('moves only the measured status line above real wall ink and below a fitting title',()=>{
  const old={x:428,y:101,ink:{left:305,right:551,top:95,bottom:107}};
  const next=fitSingleSlitGridCaption(old,tank,view,[title]);
  expect(next).not.toBeNull();if(!next)throw Error('no compact caption lane');
  expect(next.x).toBe(old.x);
  expect(next.y+6).toBeLessThanOrEqual(tank.top-4);
  expect(next.y-6).toBeGreaterThanOrEqual(title.bottom+2);
 });
 it('keeps a previously clear pose and accepts the longer actual clock string',()=>{
  const old={x:428,y:60,ink:{left:300,right:556,top:54,bottom:66}};
  const tall={...tank,top:75};
  expect(fitSingleSlitGridCaption(old,tall,view,[title])).toEqual({x:428,y:60});
 });
 it('does not invent a lane or hide a subset of the metadata in tiny clipped scenes',()=>{
  const old={x:100,y:25,ink:{left:-12,right:212,top:19,bottom:31}};
  expect(fitSingleSlitGridCaption(old,{left:0,right:200,top:13,bottom:80},{width:136,height:91},[])).toBeNull();
 });
});
