import { describe, expect, it, vi } from 'vitest';
import { B4_CLASSROOM_HAN_FAMILY, onB4ClassroomHanReady } from './b4ClassroomHan.js';

const face = (family: string, status: FontFaceLoadStatus = 'loaded') => ({ family, status } as FontFace);
const drain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('B4 web classroom Han readiness', () => {
  it('requests the real face once, then repaints only active consumers', async () => {
    let resolveLoad!: (faces: FontFace[]) => void;
    const load = vi.fn(() => new Promise<FontFace[]>((resolve) => { resolveLoad = resolve; }));
    const fonts = { load };
    const stale = vi.fn();
    const active = vi.fn();
    const cancel = onB4ClassroomHanReady(fonts, stale);
    onB4ClassroomHanReady(fonts, active);
    cancel();
    await drain();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(`bold 13px "${B4_CLASSROOM_HAN_FAMILY}"`, '引擎状态');
    expect(active).not.toHaveBeenCalled();
    resolveLoad([face('KaTeX_Main'), face(`"${B4_CLASSROOM_HAN_FAMILY}"`)]);
    await drain();
    expect(stale).not.toHaveBeenCalled();
    expect(active).toHaveBeenCalledTimes(1);
  });

  it('does not mistake unrelated or not-yet-loaded faces for the requested face', async () => {
    const load = vi.fn(async () => [face('KaTeX_Main'), face(B4_CLASSROOM_HAN_FAMILY, 'loading')]);
    const repaint = vi.fn();
    onB4ClassroomHanReady({ load }, repaint);
    await drain();
    expect(repaint).not.toHaveBeenCalled();
  });

  it('keeps fallback on failure and lets a later mount retry', async () => {
    const font = face(B4_CLASSROOM_HAN_FAMILY);
    const load = vi.fn(async () => [font]).mockRejectedValueOnce(new Error('not available'));
    const fonts = { load };
    const repaint = vi.fn();
    onB4ClassroomHanReady(fonts, repaint);
    await drain();
    expect(repaint).not.toHaveBeenCalled();
    onB4ClassroomHanReady(fonts, repaint);
    await drain();
    expect(load).toHaveBeenCalledTimes(2);
    expect(repaint).toHaveBeenCalledTimes(1);
  });

  it('allows rendering on hosts without a FontFaceSet', async () => {
    const repaint = vi.fn();
    onB4ClassroomHanReady(undefined, repaint)();
    await drain();
    expect(repaint).not.toHaveBeenCalled();
  });
});
