import { describe,expect,it } from 'vitest';
import { strToU8,strFromU8,zipSync,unzipSync } from 'fflate';
import { createExperimentDocument,readExperimentEvidence,WorkspaceVaultStore,EXPERIMENT_EVIDENCE_MAX_BYTES } from './index.js';
const identity={id:'test-id',title:'实验快照',createdAt:'2026-11-30T00:00:00.000Z'};
const evidence={schemaVersion:'1.0',kind:'csv-fit',rawCsv:'t,x\n0,1\n1,2',source:{kind:'manual',editedFrom:'manual'},selection:{},fit:{}};
const legacy={id:'legacy',kind:'note',modelId:'m',title:'legacy',tags:[],updatedAt:identity.createdAt,source:'user',payload:{notes:'keep'}};
function zip(records:unknown[],version='2.2'){
  return zipSync({'manifest.json':strToU8(JSON.stringify({schemaVersion:version,recordCount:records.length})),
    ...Object.fromEntries(records.map((r,i)=>['records/'+i+'.json',strToU8(JSON.stringify(r))]))});
}
describe('immutable experiment Vault snapshots',()=>{
  it('hashes exact UTF-8 evidence and original input, preserves legacy records and roundtrips 2.2',async()=>{
    const doc=await createExperimentDocument(identity,evidence);
    expect(doc.evidenceSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(doc.inputSha256).not.toBe(doc.evidenceSha256);
    expect(await readExperimentEvidence(doc)).toEqual(evidence);
    const store=new WorkspaceVaultStore();
    const saved=await store.saveExperiment(doc);
    expect(saved.persistence).toBe('memory');
    expect(saved.record.id).toBe('experiment:test-id');
    expect(await store.readExperiment(doc.id)).toEqual(doc);
    expect(await store.openExperiment(doc.id)).toEqual({document:doc,evidence,persistence:'memory'});
    expect(await store.openExperiment('missing')).toBeNull();
    await expect(store.exportZipBytes(new Set(['missing']))).rejects.toThrow('missing');
    const archive=await store.exportZipBytes();
    expect(JSON.parse(strFromU8(unzipSync(archive)['manifest.json']!)).schemaVersion).toBe('2.2');
    const restored=new WorkspaceVaultStore();
    await restored.importZipBytes(archive);
    await restored.importZipBytes(archive);
    expect(await restored.readExperiment(doc.id)).toEqual(doc);
    expect(await restored.listAll()).toHaveLength(1);
  });
  it('never overwrites immutable IDs or admits a mismatched digest; mixed ZIP rejection is atomic',async()=>{
    const doc=await createExperimentDocument(identity,evidence);
    const store=new WorkspaceVaultStore();
    const saved=await store.saveExperiment(doc);
    const changed=await createExperimentDocument(identity,{...evidence,rawCsv:'t,x\n0,2\n1,3'});
    await expect(store.saveExperiment(changed)).rejects.toThrow('conflict');
    await expect(store.put({...saved.record,kind:'note',payload:{notes:'replace'}})).rejects.toThrow();
    const broken={...saved.record,payload:{experiment:{...doc,evidenceJson:doc.evidenceJson.replace('0,1','0,9')}}};
    await expect(store.importZipBytes(zip([legacy,broken]))).rejects.toThrow('SHA-256');
    await expect(store.importZipBytes(zip([legacy,saved.record],'2.1'))).rejects.toThrow('2.2');
    expect(await store.readExperiment(doc.id)).toEqual(doc);
    expect(await store.listAll()).toHaveLength(1);
  });
  it('rejects input digest changes, unsupported version, oversized evidence and extra envelope fields',async()=>{
    const doc=await createExperimentDocument(identity,evidence);
    await expect(readExperimentEvidence({...doc,inputSha256:'0'.repeat(64)})).rejects.toThrow('input');
    await expect(readExperimentEvidence({...doc,schemaVersion:'2.0'})).rejects.toThrow('Invalid');
    await expect(readExperimentEvidence({...doc,secret:'unknown'})).rejects.toThrow('Invalid');
    await expect(createExperimentDocument(identity,{...evidence,rawCsv:'x'.repeat(EXPERIMENT_EVIDENCE_MAX_BYTES+1)})).rejects.toThrow('limit');
  });
  it('hashes sweep input independently of timing and JSON parameter order',async()=>{
    const sweep={schemaVersion:'1.0',source:'simulation',modelId:'model',modelVersion:'1',paramKey:'mass',
      baseParams:{mass:2,g:9.8},requestedValues:[1,2],requestedSteps:30,dtSeconds:.01,metricKeys:null,points:[{},{}],durationMs:1};
    const a=await createExperimentDocument(identity,sweep);
    const b=await createExperimentDocument({...identity,id:'second'},{...sweep,baseParams:{g:9.8,mass:2},durationMs:5});
    expect(a.inputSha256).toBe(b.inputSha256);
    expect(a.evidenceSha256).not.toBe(b.evidenceSha256);
    expect(a.evidenceKind).toBe('parameter-sweep');
  });
});

describe('FFT experiment archive compatibility',()=>{
  it('preserves exact sampled input and uses archive 2.3 only when FFT assets exist',async()=>{
    const input={modelId:'model',modelVersion:'1',channel:'x',unit:'m',
      samples:Array.from({length:8},(_,i)=>({t:i/8,value:i})),window:'hann',removeDc:true,configuration:'constant-at-samples',parameterRuns:[{startIndex:0,params:{mass:2}}]};
    const evidence={schemaVersion:'1.0',kind:'fft-spectrum',source:'simulation-telemetry',algorithmVersion:'calibrated-fft-1',input,spectrum:{}};
    const doc=await createExperimentDocument(identity,evidence);
    expect(doc.evidenceKind).toBe('fft-spectrum');
    const altered=await createExperimentDocument({...identity,id:'new'},{...evidence,input:{...input,samples:input.samples.map((s,i)=>i===1?{...s,value:9}:s)}});
    expect(altered.inputSha256).not.toBe(doc.inputSha256);
    const changedParams=await createExperimentDocument({...identity,id:'changed-params'},{...evidence,input:{...input,parameterRuns:[{startIndex:0,params:{mass:3}}]}});
    expect(changedParams.inputSha256).not.toBe(doc.inputSha256);
    const store=new WorkspaceVaultStore(),saved=await store.saveExperiment(doc);
    const archive=await store.exportZipBytes();
    expect(JSON.parse(strFromU8(unzipSync(archive)['manifest.json']!)).schemaVersion).toBe('2.3');
    const restored=new WorkspaceVaultStore();
    await expect(restored.importZipBytes(zip([saved.record],'2.2'))).rejects.toThrow('2.3');
    await restored.importZipBytes(archive);
    expect((await restored.openExperiment(doc.id))?.evidence).toEqual(evidence);
  });
});
