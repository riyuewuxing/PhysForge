import {resolvePluginParams,visibleControlHandles} from '@physforge/sim-sdk';
import {describe,expect,it} from 'vitest';
import {createInitialState,stepElectrostatic,type ElectrostaticParams} from './engine.js';
import {emElectrostaticFieldPlugin as plugin} from './plugin.js';

function parameters(id:string):ElectrostaticParams {
  const selected=plugin.presets.find(p=>p.id===id);
  if(!selected)throw new Error('missing E01 classroom preset '+id);
  return resolvePluginParams(plugin.paramSchema,selected.params);
}

function control(p:ElectrostaticParams){
  return plugin.getControlHandles?.(createInitialState(p),p)??[];
}

// The Dec 6 source-presentation tests predate the Dec 8 initial-particle
// controls. Assert the *entire* current registry before checking either role:
// no filtering away duplicate, swapped, additional or missing handles.
function witnessedInitialControls(p:ElectrostaticParams){
  const state=createInitialState(p),all=control(p);
  expect(all.map(h=>h.id)).toEqual(['q1-pos','q2-pos','initial-particle-y','initial-velocity']);
  const [q1,q2,y0,v0]=all;
  if(!q1||!q2||!y0||!v0)throw new Error('E01 source/particle contract incomplete');
  expect([q1,q2].map(h=>({
    kind:h.handleKind,layer:h.requiredLayer,group:h.nearestAnchorGroup,segment:h.hitSegment,
  }))).toEqual([0,1].map(()=>({kind:'point',layer:undefined,group:undefined,segment:undefined})));
  expect([q1,q2].map(h=>[h.label,h.position])).toEqual([
    ['q₁='+p.q1MicroC+'μC',{x:p.x1,y:0}],['q₂='+p.q2MicroC+'μC',{x:p.x2,y:0}],
  ]);
  expect([y0,v0].map(h=>[h.handleKind,h.requiredLayer,h.showWhenIdle,h.nearestAnchorGroup])).toEqual([
    ['point','particle',false,'initial-particle'],['vector','particle',false,'initial-particle'],
  ]);
  const origin={x:state.px,y:state.py};
  const expectedTip={x:origin.x+.18*p.v0x,y:origin.y+.18*p.v0y};
  expect(y0.position).toEqual(origin);
  expect(y0.hitSegment).toBeUndefined();
  expect(v0.origin).toEqual(origin);
  expect(v0.position).toEqual(expectedTip);
  expect(v0.hitSegment).toEqual({from:origin,to:expectedTip});
  expect(visibleControlHandles(all,new Set(['particle'])).map(h=>h.id)).toEqual(
    ['q1-pos','q2-pos','initial-particle-y','initial-velocity']);
  expect(visibleControlHandles(all,new Set(['fieldLines','equipotentials'])).map(h=>h.id)).toEqual(
    ['q1-pos','q2-pos']);
  return {q1,q2,y0,v0,origin};
}

// A text-emission witness only. Actual positions/visibility use the browser audit.
function emittedCanvasLabels(p:ElectrostaticParams,particle:boolean){
  const labels:string[]=[];
  const no=()=>{};
  const context={
    save:no,restore:no,beginPath:no,closePath:no,moveTo:no,lineTo:no,arc:no,
    stroke:no,fill:no,setLineDash:no,
    fillText:(text:string)=>{labels.push(text);},
    measureText:(text:string)=>({width:[...text].length*7}),
  };
  if(!plugin.renderCanvas)throw new Error('missing E01 canvas renderer');
  plugin.renderCanvas(context as unknown as CanvasRenderingContext2D,createInitialState(p),p,
    {width:1024,height:768,dpr:1,scale:.85,offsetX:0,offsetY:0},new Set(particle?['particle']:[]));
  return labels;
}

function worksheet(p:ElectrostaticParams) {
  const ir=plugin.exportDiagramIR?.(createInitialState(p),p);
  if(!ir)throw new Error('E01 has no vector worksheet');
  return ir;
}

describe('E01 opposite-charge source presentation',()=>{
  it('does not paint idle controls over the signed stocks, keeping the real hit anchors and drag result',()=>{
    const p=parameters('dipole-opposite-charges'),{q1,q2}=witnessedInitialControls(p);
    expect([q1,q2].map(h=>[h.id,h.position,h.showWhenIdle])).toEqual([
      ['q1-pos',{x:-1.2,y:0},false],['q2-pos',{x:1.2,y:0},false]
    ]);
    const delta=q1.onDrag({x:-1.6,y:.5});
    expect(delta).toEqual({x1:-1.6});
    expect(witnessedInitialControls({...p,...delta}).q1.showWhenIdle).toBe(false);
    expect(q2.onDrag({x:1.5,y:-.3})).toEqual({x2:1.5});
  });

  it('retains the default idle control style on a non-stock equal positive pair',()=>{
    const p={...parameters('equal-same-sign-charges'),q1MicroC:2,q2MicroC:2};
    const {q1,q2}=witnessedInitialControls(p);
    expect([q1,q2].map(h=>[h.id,h.position,h.showWhenIdle])).toEqual([
      ['q1-pos',{x:-1.2,y:0},undefined],['q2-pos',{x:1.2,y:0},undefined],
    ]);
  });

  it('keeps both equal-stock signs visible and preserves actual independent drag anchors',()=>{
    const p=parameters('equal-same-sign-charges'),{q1,q2}=witnessedInitialControls(p);
    expect([q1,q2].map(h=>[h.id,h.position,h.showWhenIdle])).toEqual([
      ['q1-pos',{x:-1.2,y:0},false],['q2-pos',{x:1.2,y:0},false]
    ]);
    const moved=q1.onDrag({x:-1.5,y:.4});
    expect(moved).toEqual({x1:-1.5});
    const rebuilt=witnessedInitialControls({...p,...moved});
    expect(rebuilt.q1.position).toEqual({x:-1.5,y:0});
    expect(rebuilt.q1.showWhenIdle).toBe(false);
    expect(rebuilt.q2.position).toEqual({x:1.2,y:0});
    expect(q2.onDrag({x:1.6,y:-.3})).toEqual({x2:1.6});
  });

  it('keeps the independently mapped particle controls from changing either physical source',()=>{
    for(const id of ['dipole-opposite-charges','equal-same-sign-charges']){
      const p=parameters(id),{q1,q2,y0,v0,origin}=witnessedInitialControls(p);
      const y=y0.onDrag({x:100,y:1.4});
      const velocity=v0.onDrag({x:origin.x+.18*2,y:origin.y-.18*.4});
      expect(y).toEqual({startY:1.4});
      expect(velocity).toEqual({v0x:2,v0y:-.4});
      const edited=witnessedInitialControls({...p,...y,...velocity});
      expect([edited.q1,edited.q2].map(h=>[h.id,h.label,h.position,h.showWhenIdle])).toEqual(
        [q1,q2].map(h=>[h.id,h.label,h.position,h.showWhenIdle]));
      expect(edited.origin).toEqual({x:origin.x,y:1.4});
    }
  });

  it('preserves only the separate origin at zero/short speed and forbids all direct edits after motion',()=>{
    for(const id of ['dipole-opposite-charges','equal-same-sign-charges']){
      const p=parameters(id);
      for(const [v0x,v0y] of [[0,0],[.8,.4]] as const){
        const short={...p,v0x,v0y};
        const handles=control(short);
        expect(handles.map(h=>[h.id,h.requiredLayer,h.showWhenIdle])).toEqual([
          ['q1-pos',undefined,false],['q2-pos',undefined,false],['initial-particle-y','particle',false],
        ]);
        expect(handles[2]?.onDrag({x:0,y:1.4})).toEqual({startY:1.4});
      }
      const post=stepElectrostatic(createInitialState(p),p,.01).nextState;
      expect(post.t).toBeGreaterThan(1e-12);
      expect(plugin.getControlHandles?.(post,p)).toEqual([]);
    }
  });

  it('emits the equal-stock velocity scale in its own layer without replacing the two signed source labels',()=>{
    const p=parameters('equal-same-sign-charges'),velocity='v₀ (0.18 s scale)';
    for(const visible of [true,false]){
      const emitted=emittedCanvasLabels(p,visible);
      expect(emitted.filter(text=>text==='+')).toHaveLength(2);
      expect(emitted.filter(text=>/^q[₁₂]=/.test(text))).toEqual(['q₁=+3 μC','q₂=+3 μC']);
      expect(emitted.filter(text=>text===velocity)).toHaveLength(visible?1:0);
    }
    const stopped={...p,v0x:0,v0y:0};
    expect(emittedCanvasLabels(stopped,true).filter(text=>text===velocity)).toHaveLength(0);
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
