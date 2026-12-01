import { describe, expect, it } from 'vitest';
import type { ParamRecord, Viewport } from '@physforge/sim-sdk';
import { worldToScreen, screenToWorld } from './ViewportController.js';
import { fitDenseWorkbenchDiagram, fitPresentationDiagram, presentationDiagramBounds, fitWorkbenchDiagram, workbenchDiagramBounds } from './presentationCamera.js';

const cases: [string, ParamRecord][] = [
  ['modern-photoelectric-compton', {mode:'photoelectric'}],
  ['modern-photoelectric-compton', {mode:'compton'}],
  ['thermo-cycles-kinetic-md', {mode:'kinetic-md-box'}],
  ['thermo-cycles-kinetic-md', {mode:'cycle-carnot'}],
  ['thermo-cycles-kinetic-md', {mode:'cycle-rect-pv'}],
  ['em-electrostatic-field', {mode:'dipole-point-charges'}],
  ['em-electrostatic-field', {mode:'uniform-three-point'}],
  ['em-electrostatic-field', {mode:'deflection-tube'}],
  ['stse-em-launch-regen-brake', {mode:'railgun',driveMode:'capacitor-pulse'}],
  ['stse-em-launch-regen-brake', {mode:'railgun',driveMode:'constant-current'}],
  ['stse-em-launch-regen-brake', {mode:'regen-brake'}],
];
describe('scoped classroom diagram framing', () => {
  it.each(cases)('fits %s / %j into landscape, tablet and narrow stage without stretching geometry', (id, params) => {
    const bounds = presentationDiagramBounds(id, params)!;
    for (const [width,height] of [[690,420],[768,665],[390,460],[1440,720]] as const) {
      const vp: Viewport={width,height,dpr:2,scale:1.02,offsetX:-.05*width,offsetY:-.1*height};
      const fit=fitPresentationDiagram(id,params,vp);
      expect(fit).not.toBeNull();
      const v=fit!.camera;
      const a=worldToScreen(bounds.minX,bounds.maxY,v),b=worldToScreen(bounds.maxX,bounds.minY,v);
      expect(a.x).toBeGreaterThanOrEqual(24-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(24-1e-6);
      expect(b.x).toBeLessThanOrEqual(width-24+1e-6);
      expect(b.y).toBeLessThanOrEqual(height-24+1e-6);
      expect(v.scale).toBeLessThanOrEqual(vp.scale);
      expect((b.x-a.x)/(bounds.maxX-bounds.minX)).toBeCloseTo((b.y-a.y)/(bounds.maxY-bounds.minY),8);
      const handle=worldToScreen(.1,.2,v), back=screenToWorld(handle.x,handle.y,v);
      expect(back.x).toBeCloseTo(.1,8);expect(back.y).toBeCloseTo(.2,8);
      expect(vp.scale).toBe(1.02);
    }
  });
  it.each(cases.slice(0,5))('fits %s / %j around the workbench inspector and scope, preserving handle coordinates', (id, params) => {
    const bounds=presentationDiagramBounds(id,params)!;
    for(const [width,height,panelLeft,dockTop] of [[976,720,692,555],[720,976,436,810],[976,720,976,720]] as const){
      const vp:Viewport={width,height,dpr:2,scale:1.02,offsetX:0,offsetY:0};
      const fit=fitDenseWorkbenchDiagram(id,params,vp,panelLeft,dockTop);
      expect(fit).not.toBeNull();
      const camera=fit!.camera;
      const a=worldToScreen(bounds.minX,bounds.maxY,camera),b=worldToScreen(bounds.maxX,bounds.minY,camera);
      expect(a.x).toBeGreaterThanOrEqual(24-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(24-1e-6);
      expect(b.x).toBeLessThanOrEqual(panelLeft-32+1e-6);
      expect(b.y).toBeLessThanOrEqual(dockTop-32+1e-6);
      expect(camera.scale).toBeLessThanOrEqual(vp.scale);
      const mark=worldToScreen(.4,-.3,camera),back=screenToWorld(mark.x,mark.y,camera);
      expect(back.x).toBeCloseTo(.4,8);expect(back.y).toBeCloseTo(-.3,8);
    }
  });
  it('leaves tiny or unrelated workbenches unchanged instead of claiming an unreadable fit',()=>{
    const vp:Viewport={width:342,height:796,dpr:1,scale:1,offsetX:0,offsetY:0};
    expect(fitDenseWorkbenchDiagram('modern-photoelectric-compton',{mode:'photoelectric'},vp,58,796)).toBeNull();
    expect(fitDenseWorkbenchDiagram('thermo-cycles-kinetic-md',{mode:'kinetic-md-box'},vp,342,80)).toBeNull();
    expect(fitDenseWorkbenchDiagram('builder-optics-ray',{},vp,342,796)).toBeNull();
  });
  it('does not alter other models or claim impossible stage fits',()=>{
    const vp:Viewport={width:390,height:460,dpr:1,scale:1,offsetX:0,offsetY:0};
    expect(fitPresentationDiagram('builder-optics-ray',{},vp)).toBeNull();
    expect(fitPresentationDiagram('em-electrostatic-field',{mode:'dipole-point-charges'},{...vp,width:40})).toBeNull();
  });
});

describe('finite workbench diagram lanes',()=>{
  const targets:[string,ParamRecord][]=[
    ['thermo-piston-gas-laws',{mode:'stop-pin-cylinder'}],
    ['exp-electrical-error-lab',{mode:'emf-inner-outer'}],
    ['modern-nuclear-recoil-decay',{mode:'cloud-chamber-recoil'}],
    ['stse-em-devices-suite',{device:'cyclotron'}],
    ['stse-em-launch-regen-brake',{mode:'railgun',driveMode:'capacitor-pulse'}],
    ['em-electrostatic-field',{mode:'dipole-point-charges'}],
    ['exp-mechanics-error-lab',{}],
  ];
  it.each(targets)('fits authored %s bounds and fixed-pixel handle envelopes', (id,params)=>{
    const bounds=workbenchDiagramBounds(id,params)!;
    expect(bounds).not.toBeNull();
    const handle={x:bounds.maxX-.15,y:bounds.minY+.1,leftPx:-15,rightPx:86,topPx:-16,bottomPx:16};
    for(const [width,height,panelLeft,dockTop] of [[976,720,692,507],[1392,852,1108,650],[720,976,436,770]] as const){
      const natural:Viewport={width,height,dpr:2,scale:1.02,offsetX:0,offsetY:0};
      const fit=fitWorkbenchDiagram(natural,bounds,panelLeft,dockTop,[handle]);
      expect(fit).not.toBeNull();
      const {camera,contentBounds}=fit!;
      expect(contentBounds.left).toBeGreaterThanOrEqual(24-1e-6);
      expect(contentBounds.right).toBeLessThanOrEqual(panelLeft-32+1e-6);
      expect(contentBounds.top).toBeGreaterThanOrEqual(24-1e-6);
      expect(contentBounds.bottom).toBeLessThanOrEqual(dockTop-24+1e-6);
      expect(camera.scale).toBeLessThanOrEqual(natural.scale);
      const mark=worldToScreen(handle.x,handle.y,camera);
      expect(mark.x+handle.rightPx).toBeLessThanOrEqual(panelLeft-32+1e-6);
      const inverse=screenToWorld(mark.x,mark.y,camera);
      expect(inverse.x).toBeCloseTo(handle.x,8);
      expect(inverse.y).toBeCloseTo(handle.y,8);
      expect(natural.scale).toBe(1.02);
    }
  });
  it('reserves the screen-space orbital legend and declines impossible or unrelated fits',()=>{
    const natural:Viewport={width:976,height:720,dpr:1,scale:1,offsetX:0,offsetY:0};
    const bounds={minX:-3,maxX:1,minY:-2,maxY:2};
    const fit=fitWorkbenchDiagram(natural,bounds,692,507,[],112);
    expect(fit?.contentBounds.top).toBeGreaterThanOrEqual(112-1e-6);
    expect(fitWorkbenchDiagram(natural,bounds,120,507)).toBeNull();
    expect(workbenchDiagramBounds('stse-em-devices-suite',{device:'velocity-selector'})).toBeNull();
    expect(workbenchDiagramBounds('em-electrostatic-field',{mode:'uniform-three-point'})).toBeNull();
    expect(workbenchDiagramBounds('builder-optics-ray',{})).toBeNull();
  });
});
