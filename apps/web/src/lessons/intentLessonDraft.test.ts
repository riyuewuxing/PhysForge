import {describe,it,expect} from 'vitest';
import {exampleIntent,verifyModelIntent} from '@physforge/ai-copilot';
import {encodeLessonExchange,WorkspaceVaultStore,parseLessonDocument} from '@physforge/workspace-vault';
import {readIntentEvidence} from '@physforge/ai-copilot';
import {buildIntentLessonDraft} from './intentLessonDraft.js';
const ids={lessonId:'lesson1',segmentId:'seg1',evidenceId:'evidence1',createdAt:'2026-11-30T00:00:00.000Z'};
const store=()=>new WorkspaceVaultStore({validateLesson:async raw=>parseLessonDocument(raw),validateIntentEvidence:readIntentEvidence});
describe('AI-to-lesson historical handoff',()=>{
  it('copies the exact resolved initial scene, keeps evidence independent, redacts student exchange',async()=>{
    const result=await verifyModelIntent(exampleIntent('rc-charge'));
    const {lesson,evidence}=await buildIntentLessonDraft(result,ids);
    expect(lesson.segments[0]!.scene.params).toEqual(result.scene!.params);
    expect(lesson.segments[0]!.scene.params).not.toBe(result.scene!.params);
    expect(lesson.segments[0]!.scene.notes).toContain(evidence.evidenceSha256);
    expect(lesson.segments[0]!.scene.notes).toContain('intent-evidence:evidence1');
    expect(encodeLessonExchange(lesson,'student')).not.toContain(evidence.evidenceSha256);
    expect(encodeLessonExchange(lesson,'teacher')).toContain(evidence.evidenceSha256);
    const db=store();const saved=await db.saveIntentLessonPair(lesson,evidence);
    expect(saved.persistence).toBe('memory');
    expect(await db.readLesson(lesson.id)).toEqual(lesson);
    expect((await db.openIntentEvidence(evidence.id))?.document).toEqual(evidence);
    const next={...lesson,revision:2,title:'Edited'};
    await db.saveLesson(next,1);
    expect((await db.openIntentEvidence(evidence.id))?.document).toEqual(evidence);
    await expect(db.saveIntentLessonPair(lesson,evidence)).rejects.toThrow('conflict');
    expect((await db.readLesson(lesson.id))?.revision).toBe(2);
  });
  it('does not partially write on an evidence conflict or rejected lesson',async()=>{
    const a=await buildIntentLessonDraft(await verifyModelIntent(exampleIntent('rc-charge')),ids);
    const b=await buildIntentLessonDraft(await verifyModelIntent(exampleIntent('rc-discharge')),{...ids,lessonId:'lesson2'});
    const db=store();await db.saveIntentLessonPair(a.lesson,a.evidence);
    await expect(db.saveIntentLessonPair(b.lesson,b.evidence)).rejects.toThrow('conflict');
    expect(await db.readLesson('lesson2')).toBeNull();
    const rejected=new WorkspaceVaultStore({validateIntentEvidence:readIntentEvidence,validateLesson:async()=>{throw Error('lesson rejected');}});
    await expect(rejected.saveIntentLessonPair(a.lesson,a.evidence)).rejects.toThrow('lesson rejected');
    expect(await rejected.listAll()).toHaveLength(0);
  });
  it('rejects failed verification and mismatched saved evidence, reuses exact saved evidence',async()=>{
    const result=await verifyModelIntent(exampleIntent('rc-charge'));
    const a=await buildIntentLessonDraft(result,ids);
    const b=await buildIntentLessonDraft(result,{...ids,lessonId:'other',evidenceId:'unused'},a.evidence);
    expect(b.evidence).toEqual(a.evidence);
    const other=await verifyModelIntent(exampleIntent('rc-discharge'));
    await expect(buildIntentLessonDraft(other,ids,a.evidence)).rejects.toThrow('不属于');
    const rejected=await verifyModelIntent({...exampleIntent('rc-charge'),confirmed:false});
    await expect(buildIntentLessonDraft(rejected,ids)).rejects.toThrow('未通过');
  });
});
