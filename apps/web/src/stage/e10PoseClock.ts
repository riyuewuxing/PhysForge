// Presentation only: no integration, physical dt or simulation state.
const PERIOD = 1000 / 60;
// rAF stamps are quantized, e.g. 16.6/16.7; this pad never accumulates.
const QUANTIZATION_MS = 0.5;

export class E10PoseClock {
  private next: number | undefined;

  /** Call only for a new, visible magnetic pose on a live context. */
  accept(now: number): boolean {
    if (!Number.isFinite(now)) return false;
    const target = this.next;
    if (target !== undefined && now + QUANTIZATION_MS < target) return false;
    // Keep phase on 90/120/144 Hz displays. Idle time and slow frames must
    // not become a burst of stale or duplicate presentations after a stall.
    this.next = (target === undefined || now - target >= PERIOD - QUANTIZATION_MS ? now : target) + PERIOD;
    return true;
  }
}
