import {exportIntentEvidence,readIntentEvidence,compareIntentReplay,INTENT_TEMPLATES,type IntentVerificationResult} from '@physforge/ai-copilot';
import {createIntentEvidenceDocument,parseLessonDocument,type IntentEvidenceDocumentV1,type LessonDocumentV1} from '@physforge/workspace-vault';

/** Only fresh app-owned verification may reach this boundary. Historical
 * imported files enter the confirmation/Worker path, not this helper. */
export async function buildIntentLessonDraft(fresh:IntentVerificationResult,identity:{lessonId:string;segmentId:string;evidenceId:string;createdAt:string},
  existing?:IntentEvidenceDocumentV1):Promise<{lesson:LessonDocumentV1;evidence:IntentEvidenceDocumentV1}>{
  if(fresh.status!=='verified'||!fresh.scene||!fresh.compiled||!fresh.compiled.intent.confirmed||!fresh.modelVersion||
    !fresh.checks.length||fresh.checks.some(c=>!c.passed)||fresh.errors.length)throw Error('当前条件未通过独立物理验证。');
  const title=INTENT_TEMPLATES[fresh.compiled.intent.kind].title;
  const evidenceJson=exportIntentEvidence(fresh);
  if(existing){
    if(!compareIntentReplay(readIntentEvidence(existing.evidenceJson),fresh).matched)throw Error('已保存证据不属于当前验证。');
  }
  const evidence=existing??await createIntentEvidenceDocument({id:identity.evidenceId,title:title+' · AI 验证证据',createdAt:identity.createdAt},evidenceJson,readIntentEvidence);
  // Use existing designated-private scene notes, not a new portable certification
  // field. A student exchange strips the notes; a teacher exchange may retain
  // the textual reference even if the evidence is not present on that device.
  const lines=[
    '来源：独立验证后的场景初态（历史来源，不是课件认证）。',
    'Vault 证据 ID：intent-evidence:'+evidence.id,
    '证据 SHA-256：'+evidence.evidenceSha256,
    '模型版本：'+fresh.modelVersion,
    '核验实际推进时长：'+fresh.actualTimeSeconds+' s',
    '独立参考仅适用于原条件及目标；分镜、参数编辑或演说不继承验证状态。',
    '在 Ctrl+K 搜索上述证据 ID，重新确认条件并复算；缺少原证据时不得宣称可追溯。',
    ...fresh.checks.map(c=>c.observable+'：独立参考 '+(c.expected??'未定义')+' '+c.unit+'；实算 '+(c.actual??'未定义')+'；容差 '+c.tolerance)
  ];
  const lesson=parseLessonDocument({schemaVersion:'1.0',id:identity.lessonId,title:title+' · AI 来源课件草稿',revision:1,
    objectives:[],segments:[{id:identity.segmentId,label:title,scene:{...structuredClone(fresh.scene),notes:lines.join('\n')}}]});
  return {lesson,evidence};
}
