import {resolvePluginParams} from '@physforge/sim-sdk';
import {describe,expect,it} from 'vitest';
import {createInitialState,type ElectrostaticParams} from './engine.js';
import {emElectrostaticFieldPlugin as plugin} from './plugin.js';

function parameters(id:string):ElectrostaticParams {
  const selected=plugin.presets.find(p=>p.id===id);
  if(!selected)throw new Error('missing E01 classroom preset '+id);
  return resolvePluginParams(plugin.paramSchema,selected.params);
}

function control(p:ElectrostaticParams){
  return plugin.getControlHandles?.(createInitialState(p),p)??[];
}

function worksheet(p:ElectrostaticParams) {
  const ir=plugin.exportDiagramIR?.(createInitialState(p),p);
  if(!ir)throw new Error('E01 has no vector worksheet');
  return ir;
}

describe('E01 opposite-charge source presentation',()=>{
  it('does not paint idle controls over the signed stocks, keeping the real hit anchors and drag result',()=>{
    const p=parameters('dipole-opposite-charges'),handles=control(p);
    expect(handles.map(h=>[h.id,h.position,h.showWhenIdle])).toEqual([
      ['q1-pos',{x:-1.2,y:0},false],['q2-pos',{x:1.2,y:0},false]
    ]);
    const delta=handles[0]?.onDrag({x:-1.6,y:.5});
    expect(delta).toEqual({x1:-1.6});
    expect(control({...p,...delta})[0]?.showWhenIdle).toBe(false);
    expect(handles[1]?.onDrag({x:1.5,y:-.3})).toEqual({x2:1.5});
  });

  it('retains the default idle control style on a non-stock equal positive pair',()=>{
    const p={...parameters('equal-same-sign-charges'),q1MicroC:2,q2MicroC:2},handles=control(p);
    expect(handles).toHaveLength(2);
    expect(handles.every(h=>h.showWhenIdle===undefined)).toBe(true);
  });

  it('keeps both equal-stock signs visible and preserves actual independent drag anchors',()=>{
    const p=parameters('equal-same-sign-charges'),handles=control(p);
    expect(handles.map(h=>[h.id,h.position,h.showWhenIdle])).toEqual([
      ['q1-pos',{x:-1.2,y:0},false],['q2-pos',{x:1.2,y:0},false]
    ]);
    expect(handles[0]?.onDrag({x:-1.5,y:.4})).toEqual({x1:-1.5});
    expect(handles[1]?.onDrag({x:1.6,y:-.3})).toEqual({x2:1.6});
    expect(control({...p,x1:-1.5})[0]?.showWhenIdle).toBe(false);
  });
  it('puts two explicitly positive equal-stock print marks above the true sources',()=>{
    const p=parameters('equal-same-sign-charges'),ir=worksheet(p);
    const marks=ir.primitives.filter(x=>x.kind==='text').filter(x=>x.text==='+3 μC');
    expect(marks.map(x=>[x.x,x.text,x.svgFontSize])).toEqual([[-1.2,'+3 μC',18],[1.2,'+3 μC',18]]);
    // New dedicated worksheet rail is inside the expanded print viewBox,
    // but above every actual field line and contour.
    const fieldTop=Math.max(...ir.primitives.flatMap(x=>x.kind==='polyline'?x.points.map(q=>q.y):x.kind==='line'&&x.dashed?[x.y1,x.y2]:[]));
    expect(marks.every(x=>x.y>fieldTop&&x.y<ir.viewBox.maxY)).toBe(true);
    expect(ir.primitives.filter(x=>x.kind==='circle'&&x.r===.10)).toEqual([
      {kind:'circle',cx:-1.2,cy:0,r:.10},{kind:'circle',cx:1.2,cy:0,r:.10}
    ]);
    const moved=worksheet({...p,x1:-1.5});
    expect(moved.primitives.filter(x=>x.kind==='mathLabel').map(x=>[x.x,x.text])).toEqual([[-1.5,'+3 μC'],[1.2,'+3 μC']]);
  });

  it('puts the signed stock print values above the field without moving their source columns',()=>{
    const p=parameters('dipole-opposite-charges');
    const ir=worksheet(p);
    const marks=ir.primitives.filter(x=>x.kind==='mathLabel');
    expect(marks.map(x=>[x.x,x.text,x.fontSize])).toEqual([[-1.2,'+3 μC',14],[1.2,'-3 μC',14]]);
    expect(marks.every(x=>x.y>ir.viewBox.maxY)).toBe(true);
    expect(ir.primitives.filter(x=>x.kind==='polyline')).toHaveLength(18);
    expect(ir.primitives.filter(x=>x.kind==='arrow')).toHaveLength(18);
    expect(ir.primitives.filter(x=>x.kind==='line'&&x.dashed)).toHaveLength(1308);
    expect(ir.primitives.slice(0,2)).toEqual([
      {kind:'circle',cx:-1.2,cy:0,r:.10},{kind:'circle',cx:1.2,cy:0,r:.10}
    ]);
  });

  it('does not reposition another dipole family’s worksheet captions',()=>{
    const p={...parameters('equal-same-sign-charges'),q1MicroC:2,q2MicroC:2};
    const ir=worksheet(p);
    const labels=ir.primitives.filter(x=>x.kind==='text');
    expect(labels.map(x=>[x.x,x.y,x.text])).toEqual([
      [p.x1,-.22,'+'+p.q1MicroC+' μC'],[p.x2,-.22,'+'+p.q2MicroC+' μC']
    ]);
    expect(ir.primitives.every(x=>x.kind!=='mathLabel')).toBe(true);
  });
});
