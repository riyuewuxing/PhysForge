import { describe, expect, it } from 'vitest';
import { resolvePluginParams, type DiagramIR, type ParamRecord, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { resolvePluginDiagramIR, renderDiagramToSvg } from './index.js';
import compChaosNormalCoriolisPlugin from '../../../simulations/comp-chaos-normal-coriolis/plugin.js';
import { thermoCyclesKineticMdPlugin } from '../../../simulations/thermo-cycles-kinetic-md/plugin.js';

describe('final shared native label and authored IR compatibility',()=>{
  it('retains legacy arrow/block sizes and honors opt-in print size independently',()=>{
    const ir:DiagramIR={width:580,height:440,viewBox:{minX:-2,minY:-2,maxX:2,maxY:2},title:'label compatibility',primitives:[
      {kind:'arrow',x1:0,y1:0,x2:1,y2:1,label:'legacyArrow'},
      {kind:'block',cx:0,cy:0,width:1,height:.5,label:'legacyBlock'},
      {kind:'arrow',x1:0,y1:0,x2:-1,y2:1,label:'printArrow',svgLabelFontSize:16},
      {kind:'block',cx:0,cy:-1,width:1,height:.5,label:'printBlock',svgLabelFontSize:16},
      {kind:'text',x:0,y:1,text:'authoredText',svgFontSize:18}
    ]};
    const svg=renderDiagramToSvg(ir);
    expect(svg).toMatch(/font-size="13"[^>]*>legacyArrow<\/text>/);
    expect(svg).toMatch(/font-size="12"[^>]*>legacyBlock<\/text>/);
    expect(svg).toMatch(/font-size="16"[^>]*>printArrow<\/text>/);
    expect(svg).toMatch(/font-size="16"[^>]*>printBlock<\/text>/);
    expect(svg).toMatch(/font-size="18"[^>]*>authoredText<\/text>/);
  });
  const options={monochrome:true,showForceLabels:true,showTrajectory:true,showVelocityVectors:true};
  it('preserves every authored F02 primitive, including existing text sizing',()=>{
    const plugin=thermoCyclesKineticMdPlugin as unknown as SimulationPluginV2<ParamRecord,unknown>;
    expect(plugin.presets).toHaveLength(7);
    for(const preset of plugin.presets){
      const params=resolvePluginParams(plugin.paramSchema,preset.params);
      const state=plugin.engine.createInitialState(params);
      const raw=plugin.exportDiagramIR!(state,params,options);
      const resolved=resolvePluginDiagramIR(plugin,state,params);
      expect(resolved,preset.id).toEqual(raw);
    }
  });
  it('changes only arrow/block print labels for all three opted-in R02 presets',()=>{
    const plugin=compChaosNormalCoriolisPlugin as unknown as SimulationPluginV2<ParamRecord,unknown>;
    expect(plugin.presets).toHaveLength(3);
    let count=0;
    for(const preset of plugin.presets){
      const params=resolvePluginParams(plugin.paramSchema,preset.params);
      const state=plugin.engine.createInitialState(params);
      const raw=plugin.exportDiagramIR!(state,params,options);
      const resolved=resolvePluginDiagramIR(plugin,state,params);
      expect(resolved).toEqual({...raw,primitives:raw.primitives.map(d=>{
        if(d.kind==='arrow'||d.kind==='block'){count++;return {...d,svgLabelFontSize:16};}
        return d;
      })});
    }
    expect(count).toBeGreaterThan(0);
  });
});
