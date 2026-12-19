let enabled = false;
let audioCtx: AudioContext | null = null;

export function setSoundEnabled(v: boolean): void {
  enabled = v;
}

function getCtx(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  freq: number,
  durationMs: number,
  gain = 0.05,
  type: OscillatorType = 'sine',
  delayMs = 0,
  freqEnd?: number
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime + delayMs / 1000;
  const end = start + durationMs / 1000;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, end);
  }
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.01);
}

function noiseFlick(durationMs = 45, cutoff = 1800, gain = 0.045): void {
  const ctx = getCtx();
  if (!ctx) return;
  const sampleCount = Math.floor((ctx.sampleRate * durationMs) / 1000);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 1.4;

  const g = ctx.createGain();
  const now = ctx.currentTime;
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(now);
}

export const sound = {
  /** Crisp card slide / snap */
  move(): void {
    noiseFlick(48, 2100, 0.05);
    tone(320, 42, 0.025, 'triangle', 0, 480);
  },
  /** Soft wooden click for grid cells */
  tap(): void {
    tone(520, 32, 0.032, 'sine', 0, 390);
  },
  /** Card flip / deal */
  flip(): void {
    noiseFlick(36, 2800, 0.04);
  },
  /** Subtle harmonic chime for completed Sudoku unit / foundation / Spider run */
  chime(): void {
    tone(587.33, 140, 0.04, 'triangle', 0);
    tone(880, 200, 0.045, 'triangle', 75);
  },
  /** Gentle low thud for illegal move */
  illegal(): void {
    tone(165, 95, 0.055, 'triangle', 0, 110);
  },
  /** Warm arpeggiated victory fanfare */
  win(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      tone(n, 240, 0.055, 'triangle', i * 95);
    });
  }
};
