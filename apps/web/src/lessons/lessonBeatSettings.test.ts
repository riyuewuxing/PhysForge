import { describe, expect, it } from 'vitest';
import { draftBeatSettings, parseBeatSettings, getBeatCapabilities } from './lessonBeatSettings.js';
import { createDemoLesson } from './lessonDemos.js';
import { applyLessonEdit } from './lessonEditing.js';
import { validateLessonForUse } from './lessonValidation.js';
import type { StoryBeat } from '@physforge/sim-sdk';
const empty: StoryBeat = {id:'beat',title:'分镜',caption:'字幕',speakerNotes:'私密'};
const caps = {hasSpatialCamera:true,hasFbd:true,canFreeze:true,observations:[{key:'vBlock',label:'速度',unit:'m/s',initial:0}],formulas:[{id:'m05-force',label:'受力'}]};
describe('advanced lesson settings', () => {
  it('parses finite camera targets, transitions and physical conditions without coercing empty numbers', () => {
    const draft = {...draftBeatSettings(empty), camera2d:true, centerX:'-2', zoom:'1.2', camera3d:true, height:'2', morph:'0.5', freeze:true, observable:'vBlock', threshold:'1', badge:'达到阈值', fbd:true, formula:'m05-force'};
    const parsed = parseBeatSettings(draft,caps);
    expect(parsed.camera?.view2D).toEqual({centerX:-2,centerY:0,zoom:1.2});
    expect(parsed.camera?.view3D?.morphT).toBe(0.5);
    expect(parsed.autoFreeze?.threshold).toBe(1);
    expect(parsed.highlightFormulaId).toBe('m05-force');
    for (const patch of [{threshold:''},{zoom:'0'},{height:'0'},{morph:'1.1'},{observable:'unknown'},{formula:'unknown'},{tweenMs:'Infinity'}]) expect(()=>parseBeatSettings({...draft,...patch},caps)).toThrow();
    expect(()=>parseBeatSettings(draft,{...caps,hasSpatialCamera:false})).toThrow();
    expect(()=>parseBeatSettings(draft,{...caps,canFreeze:false})).toThrow();
    expect(()=>parseBeatSettings(draft,{...caps,hasFbd:false})).toThrow();
  });
  it('derives actual selected model capabilities, persists settings and rejects invalid imported freeze conditions', async () => {
    const doc=await createDemoLesson('mechanics-energy-constraints','advanced-test');
    const s=doc.segments[0]!, b=s.deck!.beats[0]!;
    const available=await getBeatCapabilities(s,b.id);
    expect(available.observations.some(x=>x.key==='vBlock')).toBe(true);
    expect(available.formulas.some(x=>x.id==='m05-force')).toBe(true);
    const settings=parseBeatSettings({...draftBeatSettings(b),freeze:true,observable:'vBlock',threshold:'1',badge:'定格',formula:'m05-force',camera2d:true},available);
    const next=applyLessonEdit(doc,{kind:'advanced-beat',segmentId:s.id,beatId:b.id,settings});
    expect((await validateLessonForUse(next)).segments[0]?.deck?.beats[0]?.autoFreeze?.observableKey).toBe('vBlock');
    expect(doc.segments[0]?.deck?.beats[0]?.autoFreeze).toBeUndefined();
    const bad=structuredClone(next);
    bad.segments[0]!.deck!.beats[0]!.autoFreeze!.observableKey='made-up';
    await expect(validateLessonForUse(bad)).rejects.toThrow(/无效定格/);
    const cleared=applyLessonEdit(next,{kind:'advanced-beat',segmentId:s.id,beatId:b.id,settings:{paramTweenMs:0,showFbd:false}});
    expect(cleared.segments[0]?.deck?.beats[0]?.camera).toBeUndefined();
    expect(cleared.segments[0]?.deck?.beats[0]?.autoFreeze).toBeUndefined();
    expect(cleared.segments[0]?.deck?.beats[0]?.layerOverrides?.highlightFormulaId).toBeUndefined();
  });
  it('accepts the built-in E04 spatial renderer without an external mount hook', async ()=>{
    const doc=await createDemoLesson('electromagnetism-energy','spatial-test');
    const segment=doc.segments[1]!, beat=segment.deck!.beats[0]!;
    const caps=await getBeatCapabilities(segment,beat.id);
    expect(caps.hasSpatialCamera).toBe(true);
    const settings=parseBeatSettings({...draftBeatSettings(beat),camera3d:true,height:'4.8',morph:'0'},caps);
    const changed=applyLessonEdit(doc,{kind:'advanced-beat',segmentId:segment.id,beatId:beat.id,settings});
    expect((await validateLessonForUse(changed)).segments[1]?.deck?.beats[0]?.camera?.view3D?.visibleHeight).toBe(4.8);
  });
  it('disables freeze for the static wave-optics model', async ()=>{
    const doc=await createDemoLesson('optics-ray-wave','static-test');
    const segment=doc.segments[1]!, beat=segment.deck!.beats[0]!;
    const available=await getBeatCapabilities(segment,beat.id);
    expect(available.canFreeze).toBe(false);
    const invalid=structuredClone(doc);
    invalid.segments[1]!.deck!.beats[0]!.autoFreeze={observableKey:available.observations[0]!.key,operator:'>=',threshold:0,badgeText:'invalid'};
    await expect(validateLessonForUse(invalid)).rejects.toThrow(/静态/);
  });
});
