// Only the web B4 host opts in. The standalone exporter keeps its prior stack.
export const B4_CLASSROOM_HAN_MODEL = 'builder-mechanics-lab';
export const B4_CLASSROOM_HAN_FAMILY = 'PhysForge B4 Classroom Han';

type FontLoader = Pick<FontFaceSet, 'load'>;
const byDocument = new WeakMap<FontLoader, Promise<boolean>>();

const isLoaded = (face: FontFace) =>
  face.status === 'loaded' &&
  face.family.trim().replace(/^['"]|['"]$/g, '').toLowerCase() === B4_CLASSROOM_HAN_FAMILY.toLowerCase();

/** Request this specific Han face. KaTeX and generic FontFaceSet readiness do not qualify. */
export function onB4ClassroomHanReady(fonts: FontLoader | undefined, repaint: () => void): () => void {
  let subscribed = true;
  if (fonts) {
    let request = byDocument.get(fonts);
    if (!request) {
      const pending = Promise.resolve()
        .then(() => fonts.load(`bold 13px "${B4_CLASSROOM_HAN_FAMILY}"`, '引擎状态'))
        .then((faces) => faces.some(isLoaded), () => false);
      byDocument.set(fonts, pending);
      // A missing/offline load can be retried on a later B4 mount.
      void pending.then((ready) => {
        if (!ready && byDocument.get(fonts) === pending) byDocument.delete(fonts);
      });
      request = pending;
    }
    void request.then((ready) => {
      if (subscribed && ready) repaint();
    });
  }
  return () => { subscribed = false; };
}
