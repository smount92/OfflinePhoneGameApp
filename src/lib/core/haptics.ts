let enabled = true;

export function setHapticsEnabled(v: boolean): void {
  enabled = v;
}

function vibrate(pattern: number | number[]): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore if blocked by browser policy
    }
  }
}

export const haptics = {
  pickup(): void {
    vibrate(8);
  },
  drop(): void {
    vibrate(12);
  },
  tap(): void {
    vibrate(6);
  },
  illegal(): void {
    vibrate([22, 30, 22]);
  },
  win(): void {
    vibrate([20, 40, 20, 40, 50]);
  }
};
