import { describe, expect, it, vi } from 'vitest';
import { rigidStatusLabel } from './plugin.js';
const flags=vi.hoisted(()=>({loaded:false,failure:false}));
vi.mock('./rapierLoader.js',()=>({
  getLoadedRapier:()=>flags.loaded ? {} : null,
  getRapierLoadError:()=>flags.failure ? new Error('offline') : null,
  ensureRapierLoaded:vi.fn()
}));
describe('B4 preparation is neither a step nor a collision world',()=>{
  it('keeps the same paused state while the loader becomes ready, binds only on demand',()=>{
    const initial={t:0,rapierActive:false};
    expect(rigidStatusLabel(initial)).toContain('准备中');
    flags.loaded=true;
    expect(rigidStatusLabel(initial)).toContain('已就绪');
    expect(initial).toEqual({t:0,rapierActive:false});
    expect(rigidStatusLabel({t:0,rapierActive:true})).toContain('已绑定');
    expect(rigidStatusLabel({t:.25,rapierActive:true})).toContain('已接管');
    flags.loaded=false;
  });
  it('never promises a successful bind after a failed import',()=>{
    flags.failure=true;
    expect(rigidStatusLabel({t:0,rapierActive:false})).toContain('加载失败');
    flags.failure=false;
    expect(rigidStatusLabel({t:0,rapierActive:false,terminal:'engine-unavailable'})).toContain('复位重试');
  });
});
