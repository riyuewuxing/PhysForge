import {describe,it,expect} from 'vitest';
import {halfLifeGridLayout,halfLifeGraphOffset,halfLifeRail,halfLifeViewBounds,halfLifeCompactColumnFrame} from './portraitLayout.js';
import {modernNuclearRecoilDecayPlugin as plugin} from './plugin.js';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {nuclearRecoilPresets} from './presets.js';
describe('half-life portrait display only',()=>{
 const phone={width:390,height:620,dpr:2,scale:1,offsetX:0,offsetY:0},desktop={...phone,width:1440,height:900};
 it('preserves each nucleus and separates the grid from the graph for every allowed ensemble size',()=>{
  for(const n of [16,100,1600,4000]){const g=halfLifeGridLayout(n,phone);const bottom=g.y-Math.ceil(n/g.cols)*g.cell;
   expect(bottom).toBeGreaterThan(.9+halfLifeGraphOffset(phone).y);
   expect((g.cols-1)*g.cell+g.x).toBeLessThan(halfLifeViewBounds(phone).maxX);
  }
  expect(halfLifeGridLayout(1600,desktop)).toEqual({cols:40,cell:.04,x:-1.8,y:.9});
 });
 it('reserves CSS header space only for narrow side-by-side hosts',()=>{
  expect(halfLifeCompactColumnFrame(phone)).toBeUndefined();
  expect(halfLifeCompactColumnFrame(desktop)).toBeUndefined();
  const compact=halfLifeCompactColumnFrame({...phone,height:214})!;
  expect(compact).toEqual({
   height:134,centerY:135,
   summary:{x:195,y:18},gridLegend:{x:97.5,y:45},graphLegend:{x:292.5,y:45}
  });
  expect(compact.centerY-compact.height/2-compact.graphLegend.y).toBeGreaterThan(20);
 });
 it('retains actual half-life slider inverse at both boundaries and stock value',()=>{
  const p=resolvePluginParams(plugin.paramSchema,nuclearRecoilPresets[2]!.params),s=plugin.engine.createInitialState(p);
  for(const v of [phone,desktop]){const rail=halfLifeRail(v),h=plugin.getControlHandles!(s,p,v)[0]!;
   expect(h.position.x).toBeCloseTo(rail.left+(rail.right-rail.left)/3);
   for(const target of [.5,2,6])expect(h.onDrag({x:rail.left+(rail.right-rail.left)*target/6,y:rail.y})).toEqual({halfLifeS:target});
  }
 });
});
