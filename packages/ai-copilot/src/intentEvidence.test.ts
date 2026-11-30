import {describe,it,expect} from 'vitest';
import {exampleIntent,verifyModelIntent} from './index.js';
import {compareIntentReplay,exportIntentEvidence,readIntentEvidence,MAX_INTENT_EVIDENCE_BYTES} from './intentEvidence.js';

describe('untrusted verification evidence replay',()=>{
  it('recomputes the original physical conditions and compares complete evidence',async()=>{
    const original=await verifyModelIntent(exampleIntent('rc-charge'));
    const text=exportIntentEvidence(original);
    const imported=readIntentEvidence(text);
    const fresh=await verifyModelIntent(imported.intent);
    expect(compareIntentReplay(imported,fresh).matched).toBe(true);
    const json=JSON.parse(text);
    const reversed=JSON.stringify({record:json.record,schemaVersion:json.schemaVersion,kind:json.kind});
    expect(compareIntentReplay(readIntentEvidence(reversed),fresh).matched).toBe(true);
  });
  it('rejects tampered independent references, engine evidence, defaults and version',async()=>{
    const fresh=await verifyModelIntent(exampleIntent('horizontal-conveyor'));
    const text=exportIntentEvidence(fresh);
    for(const mutate of [
      (r:any)=>{r.checks[0].expected=999;},
      (r:any)=>{r.checks[0].actual=999;},
      (r:any)=>{r.defaults.extra='unexpected';},
      (r:any)=>{r.scene.params.massBlock=999;},
      (r:any)=>{r.compiled.verification.checks[0].tolerance=1e99;},
      (r:any)=>{r.modelVersion='different-version';}
    ]){
      const json=JSON.parse(text);mutate(json.record);
      expect(compareIntentReplay(readIntentEvidence(JSON.stringify(json)),fresh).matched).toBe(false);
    }
    const other=await verifyModelIntent({...exampleIntent('horizontal-conveyor'),confirmed:false});
    expect(compareIntentReplay(readIntentEvidence(text),other).matched).toBe(false);
    expect(()=>exportIntentEvidence(other)).toThrow();
  });
  it('rejects contradictory duplicate JSON members before restoring any physical conditions',async()=>{
    const text=exportIntentEvidence(await verifyModelIntent(exampleIntent('rc-charge')));
    const duplicated=text.replace('"value": 12','"value": 999, "val\\u0075e": 12');
    expect(duplicated).not.toBe(text);
    expect(()=>readIntentEvidence(duplicated)).toThrow('重复');
    const poisoned=text.replace('"defaults": {','"defaults": {"__proto__": {},');
    expect(poisoned).not.toBe(text);
    expect(()=>readIntentEvidence(poisoned)).toThrow('不安全');
  });
  it('fails closed on unconfirmed conditions, unknown envelope, oversize and deep payload',async()=>{
    const fresh=await verifyModelIntent(exampleIntent('photoelectric'));
    const text=exportIntentEvidence(fresh);
    const json=JSON.parse(text);json.record.compiled.intent.confirmed=false;
    expect(()=>readIntentEvidence(JSON.stringify(json))).toThrow('物理条件');
    expect(()=>readIntentEvidence(JSON.stringify({...JSON.parse(text),apiKey:'not-real'}))).toThrow('格式');
    expect(()=>readIntentEvidence('x'.repeat(MAX_INTENT_EVIDENCE_BYTES+1))).toThrow('256');
    expect(()=>readIntentEvidence('not JSON')).toThrow('JSON');
    const deep=JSON.parse(text);let x=deep.record;
    for(let i=0;i<40;i++){x.more={};x=x.more;}
    expect(()=>readIntentEvidence(JSON.stringify(deep))).toThrow('预算');
  });
});
