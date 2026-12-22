export type HapticKind = 'tap' | 'cast' | 'jump' | 'hit' | 'phase' | 'clear';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  cast: 14,
  jump: 10,
  hit: 20,
  phase: [18, 28, 26],
  clear: [14, 24, 14, 24, 22],
};

export function triggerHaptic(kind: HapticKind): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    // ignore unsupported or blocked vibration API
  }
}
