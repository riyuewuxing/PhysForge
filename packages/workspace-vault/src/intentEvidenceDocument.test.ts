import {describe,it,expect} from 'vitest';
import {strToU8,strFromU8,zipSync,unzipSync} from 'fflate';
import {WorkspaceVaultStore,createIntentEvidenceDocument,readIntentEvidenceDocument} from './index.js';
const identity={id:'evidence-1',title:'AI 历史证据',createdAt:'2026-11-30T00:00:00.000Z'};
const validate=(text:string)=>{
  const data=JSON.parse(text);
  if(data.kind!=='test-historical-envelope')throw Error('Unsupported fixture.');
  return {modelId:data.modelId,modelVersion:data.version};
};
const fixture=JSON.stringify({kind:'test-historical-envelope',modelId:'model',version:'1.0',value:1});
const create=()=>new WorkspaceVaultStore({validateIntentEvidence:validate});
const archive=(records:unknown[],version='2.4')=>zipSync({'manifest.json':strToU8(JSON.stringify({schemaVersion:version,recordCount:records.length})),
  ...Object.fromEntries(records.map((r,i)=>['records/'+i+'.json',strToU8(JSON.stringify(r))]))});
describe('immutable historical AI evidence storage',()=>{
  it('persists with readback, reserves namespace and roundtrips only through archive 2.4',async()=>{
    const doc=await createIntentEvidenceDocument(identity,fixture,validate),store=create();
    const saved=await store.saveIntentEvidence(doc);
    expect(saved.persistence).toBe('memory');expect(saved.record.id).toBe('intent-evidence:evidence-1');
    expect(await store.openIntentEvidence(doc.id)).toEqual({document:doc,persistence:'memory'});
    expect(await store.openIntentEvidence('missing')).toBeNull();
    const zip=await store.exportZipBytes();
    expect(JSON.parse(strFromU8(unzipSync(zip)['manifest.json']!)).schemaVersion).toBe('2.4');
    const restore=create();await restore.importZipBytes(zip);await restore.importZipBytes(zip);
    expect(await restore.listAll()).toHaveLength(1);expect((await restore.openIntentEvidence(doc.id))?.document).toEqual(doc);
    await expect(restore.importZipBytes(archive([saved.record],'2.3'))).rejects.toThrow('2.4');
    await expect(new WorkspaceVaultStore().importZipBytes(zip)).rejects.toThrow('validator');
    await expect(store.put({...saved.record,kind:'note',payload:{notes:'overwrite'}})).rejects.toThrow();
    await expect(store.put(saved.record)).rejects.toThrow('saveIntentEvidence');
    const changed=await createIntentEvidenceDocument(identity,fixture.replace('"value":1','"value":2'),validate);
    await expect(store.saveIntentEvidence(changed)).rejects.toThrow('conflict');
    expect((await store.openIntentEvidence(doc.id))?.document).toEqual(doc);
  });
  it('rejects tampering atomically and refuses metadata spoofing',async()=>{
    const doc=await createIntentEvidenceDocument(identity,fixture,validate),store=create();
    const saved=await store.saveIntentEvidence(doc);
    const bad={...saved.record,payload:{intentEvidence:{...doc,evidenceJson:fixture.replace('"value":1','"value":9')}}};
    const legacy={id:'note1',kind:'note',modelId:'model',title:'note',tags:[],updatedAt:identity.createdAt,source:'user',payload:{notes:'must not partially import'}};
    const fresh=create();
    await expect(fresh.importZipBytes(archive([legacy,bad]))).rejects.toThrow('SHA-256');
    expect(await fresh.listAll()).toHaveLength(0);
    await expect(readIntentEvidenceDocument({...doc,modelId:'other'},validate)).rejects.toThrow('identity');
    await expect(readIntentEvidenceDocument({...doc,modelVersion:'other'},validate)).rejects.toThrow('identity');
    await expect(readIntentEvidenceDocument({...doc,secret:'extra'},validate)).rejects.toThrow('Invalid');
    await expect(createIntentEvidenceDocument(identity,'x'.repeat(256*1024+1),validate)).rejects.toThrow('256');
  });
  it('keeps mixed older assets and directory snapshot compatibility',async()=>{
    const doc=await createIntentEvidenceDocument(identity,fixture,validate),store=create();
    await store.saveIntentEvidence(doc);
    await store.put({id:'note',kind:'note',modelId:'model',title:'note',tags:[],updatedAt:identity.createdAt,source:'user',payload:{notes:'legacy'}});
    let content='';
    const directory={name:'fixture',getFileHandle:async()=>({createWritable:async()=>({write:async(v:string|Uint8Array)=>{content=String(v);},close:async()=>{}}),getFile:async()=>({text:async()=>content})})};
    expect(await store.syncToDirectoryHandle(directory)).toBe(2);
    const restore=create();await restore.loadFromDirectoryHandle(directory);
    expect(await restore.listAll()).toHaveLength(2);
    expect((await restore.openIntentEvidence(doc.id))?.document).toEqual(doc);
  });
});
