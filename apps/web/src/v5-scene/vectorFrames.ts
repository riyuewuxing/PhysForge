/** The physics clock owns state. Only the moving SVG layer subscribes at display rate. */
export function createVectorFrames() {
  let revision = 0;
  let lastPaint = -Infinity;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    read: () => revision,
    publish(now: number, immediate = false) {
      // Preserve phase on high refresh displays. Never skip an action or final frame.
      const period = 1000 / 60;
      const elapsed = now - lastPaint;
      if (!immediate && elapsed < period - 0.5) return;
      lastPaint = immediate || elapsed >= 2 * period ? now : lastPaint + period;
      revision++;
      for (const listener of listeners) listener();
    },
  };
}
