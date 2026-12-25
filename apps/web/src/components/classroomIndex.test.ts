import { describe, it, expect } from 'vitest';
import {lessonIndex,matchLesson} from './classroomIndex.js';

describe('classroom lookup without lazy module reads',()=>{
  const model='em-induction-double-rod';
  it('keeps the whole-profile index finite and unique (V6 R4: 93 models / 457 presets)',()=>{
    expect(lessonIndex).toHaveLength(457);
    expect(new Set(lessonIndex.map(([m,k])=>m+'/'+k)).size).toBe(457);
    expect(new Set(lessonIndex.map(([m])=>m)).size).toBe(93);
  });
  it('resolves all lesson ids under their own family',()=>{
    for(const [m,k] of lessonIndex) expect(matchLesson(m,'',k).match).toBe(true);
  });
  it('requires all tokens in a single record and preserves exact routes',()=>{
    expect(matchLesson(model,model,'  单杆  反电动势  ').preset).toBe('single-rod-battery-drive');
    expect(matchLesson(model,model,'单杆 非存在课堂').match).toBe(false);
    expect(matchLesson(model,model,'EM-Induction-double-rod')).toEqual({match:true});
    expect(matchLesson('builder-optics-ray','几何光学','光学 临界角').preset).toBe('tir-water-air');
    expect(matchLesson('other','课堂','单杆 反电动势').match).toBe(false);
  });
});

it('binds concise, distinct picker labels without truncating or renaming the stored lessons', async()=>{
  const {compactPicker,prepareLessonLabels}=await import('../store/lessonLabels.js');
  const authored=new Set(lessonIndex.map(([m,,,label])=>m+'/'+label));
  expect(authored.size).toBe(457);
  expect(lessonIndex.every(([,id,title,label])=>id&&title&&label&&Array.from(label).length<=5)).toBe(true);
  for(const [,id,,label] of lessonIndex)if(compactPicker.has(id))expect(compactPicker.get(id)).toEqual(label);
  await prepareLessonLabels();
  expect(compactPicker.size).toEqual(457);
  for(const [,id,,label] of lessonIndex) expect(compactPicker.get(id)).toEqual(label);
});
