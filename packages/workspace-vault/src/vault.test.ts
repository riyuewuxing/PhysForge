import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WorkspaceVaultStore,
  searchGlobalEntries,
  type GlobalSearchEntry
} from './index.js';

describe('workspace-vault store and search', () => {
  it('merges builtin presets without overwriting user items and roundtrips fflate ZIP archives', async () => {
    const store = new WorkspaceVaultStore();

    const merged = await store.mergeBuiltinAssets([
      {
        id: 'hall-velocity',
        modelId: 'em-bounded-magnetic-field',
        title: '速度选择器直线通过',
        tags: ['复合场', '选择性必修二'],
        textbookRef: '选择性必修二 第1章',
        params: { E: 400, B: 2.0, vx0: 200 }
      },
      {
        id: 'doppler-pass',
        modelId: 'wave-vibration-coupling',
        title: '多普勒波源接近压缩',
        tags: ['多普勒效应', '选择性必修一'],
        params: { vSource: 120 }
      }
    ]);
    expect(merged).toBe(2);

    await store.put({
      id: 'user:scene:1',
      kind: 'scene',
      modelId: 'mech-block-conveyor',
      title: '高考板块传送带变式课堂版',
      tags: ['传送带', '共速划痕'],
      updatedAt: '2026-11-22T12:00:00.000Z',
      source: 'user',
      payload: {
        params: { muBlockGround: 0.25 },
        notes: '课堂重点演示共速后静摩擦锁定'
      }
    });

    const zipBytes = await store.exportZipBytes();
    expect(zipBytes.byteLength).toBeGreaterThan(100);

    // Import into a brand new store instance
    const restoredStore = new WorkspaceVaultStore();
    const restored = await restoredStore.importZipBytes(zipBytes);
    expect(restored).toHaveLength(3);

    const all = await restoredStore.listAll();
    const userItem = all.find((r) => r.id === 'user:scene:1');
    expect(userItem?.payload.notes).toContain('共速');

    // Sync with mock FileSystemAccess handle
    const files: Record<string, string> = {};
    await restoredStore.syncToDirectoryHandle({
      name: 'PhysForgeVault',
      getFileHandle: async (name) => ({
        createWritable: async () => ({
          write: async (data) => {
            files[name] = typeof data === 'string' ? data : '';
          },
          close: async () => {}
        }),
        getFile: async () => ({
          text: async () => files[name] ?? '[]'
        })
      })
    });
    expect(files['physforge-vault-snapshot.json']).toContain('速度选择器直线通过');
  });

  it('ranks Ctrl+K fuzzy search results accurately across models, presets, and vault items', () => {
    const entries: GlobalSearchEntry[] = [
      {
        kind: 'model',
        id: 'model:em',
        modelId: 'em-bounded-magnetic-field',
        title: '有界磁场与复合场动态圆分析',
        subtitle: '选择性必修二',
        keywords: ['洛伦兹力', '动态圆', '速度选择器']
      },
      {
        kind: 'model',
        id: 'model:conveyor',
        modelId: 'mech-block-conveyor',
        title: '板块滑块与倾斜传送带动力学',
        subtitle: '必修一 牛顿运动定律',
        keywords: ['划痕', '生热', '共速']
      },
      {
        kind: 'preset',
        id: 'preset:1',
        modelId: 'em-bounded-magnetic-field',
        presetId: 'magnetic-focus',
        title: '磁聚焦汇交同一点',
        subtitle: '圆心轨迹平移圆法',
        keywords: ['r=R', '磁聚焦']
      }
    ];

    const res = searchGlobalEntries(entries, '磁聚焦');
    expect(res[0]!.entry.id).toBe('preset:1');

    const res2 = searchGlobalEntries(entries, '传送带 划痕');
    expect(res2[0]!.entry.id).toBe('model:conveyor');
  });
});

describe('release-specific built-ins and reversible user ZIPs',()=>{
  const custom={id:'user:scene:test',kind:'scene',modelId:'em-lc-rlc-oscillation',title:'电容实验',tags:[],
    updatedAt:'2026-12-01T00:00:00.000Z',source:'user',payload:{params:{capacitanceF:.1}}} as const;
  const modelId='em-lc-rlc-oscillation',available='builtin:'+modelId+':demo';
  const current=()=>new WorkspaceVaultStore({builtinIds:new Set([available])});
  it('retains the personal record, blocks an unregistered asset and supports a fresh round trip',async()=>{
    const prior=new WorkspaceVaultStore(),now=current();
    await prior.put(custom);
    await prior.mergeBuiltinAssets(['demo','retired'].map(id=>({id,modelId,title:id,params:{capacitanceF:.4}})));
    const bytes=await prior.exportZipBytes(),copy=bytes.slice();
    await expect(now.importZipBytes(bytes)).rejects.toThrow('未写入数据');
    expect(await now.listAll()).toHaveLength(0);
    const result=await now.restoreZip(bytes,true);
    expect(result.unavailable).toBe(1);
    expect(result.records.map(x=>x.id).sort()).toEqual([available,custom.id]);
    expect(bytes).toEqual(copy);expect((await prior.listAll()).length).toBe(3);
    const restored=await current().importZipBytes(await now.exportZipBytes());
    expect(restored.find(x=>x.id===custom.id)).toMatchObject(custom);
    await expect(now.remove('builtin:test:retired')).rejects.toThrow('不可删除');
  });
  it('refuses a personal record under a retired built-in key rather than silently dropping it',async()=>{
    const prior=new WorkspaceVaultStore(),now=current();
    await prior.put(custom);await prior.put({...custom,id:'builtin:test:custom'});
    await expect(now.restoreZip(await prior.exportZipBytes(),true)).rejects.toThrow('未写入数据');
    expect(await now.listAll()).toHaveLength(0);
  });
});

describe('one source of truth per classroom page', () => {
  const sample = {id:'user:demo',kind:'scene',modelId:'thermo-cycles-kinetic-md',
    title:'课堂临时收藏',tags:[],source:'user',payload:{params:{temperature:320}},
    updatedAt:'2026-12-01T00:00:00.000Z'} as const;

  afterEach(() => { vi.unstubAllGlobals(); });

  it('keeps a memory-only session exportable if storage access comes back', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const vault = new WorkspaceVaultStore();
    expect(vault.persistence).toBeNull();
    await vault.put(sample);
    expect(vault.persistence).toBe('memory');
    const open = vi.fn(() => { throw new Error('must not open a new source'); });
    vi.stubGlobal('indexedDB',{open});
    expect(await vault.listAll()).toEqual([sample]);
    const backup = await vault.exportZipBytes();
    await vault.remove(sample.id);
    expect(await vault.listAll()).toEqual([]);
    expect(await vault.importZipBytes(backup)).toEqual([sample]);
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps one source across overlapping opens and closes the unused connection', async () => {
    const close = vi.fn();
    const request = {result:{close},onsuccess:()=>{}};
    vi.stubGlobal('indexedDB',{open:()=>request});
    const vault = new WorkspaceVaultStore();
    const slowRead = vault.listAll();
    vi.stubGlobal('indexedDB',{open:()=>{throw new Error('access denied')}});
    await vault.put(sample);
    request.onsuccess();
    expect(await slowRead).toEqual([sample]);
    expect(vault.persistence).toBe('memory');
    expect(close).toHaveBeenCalledOnce();
  });

  it('does not replace an established database with a stale cache on errors', async () => {
    const close = vi.fn();
    const request = {result:{close,transaction:()=>{throw new Error('read failed');}},onsuccess:()=>{}};
    vi.stubGlobal('indexedDB',{open:()=>request});
    const vault = new WorkspaceVaultStore();
    const first = vault.listAll();
    request.onsuccess();
    await expect(first).rejects.toThrow('read failed');
    expect(close).toHaveBeenCalledOnce();
    expect(vault.persistence).toBe('indexeddb');
    vi.stubGlobal('indexedDB', undefined);
    await expect(vault.put(sample)).rejects.toThrow('暂时无法访问');
    await expect(vault.remove(sample.id)).rejects.toThrow('暂时无法访问');
    await expect(vault.listAll()).rejects.toThrow('暂时无法访问');
    await expect(vault.exportZipBytes()).rejects.toThrow('暂时无法访问');
    await expect(vault.openExperiment('demo')).rejects.toThrow('暂时无法访问');
    expect(vault.persistence).toBe('indexeddb');
  });
});
