// Lightweight zero-dependency Web Audio synthesizer for TaazaOps counter feedback

let audioCtx: AudioContext | null = null;
let mutedState = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (mutedState) return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(muted: boolean): void {
  mutedState = muted;
}

export function isSoundMuted(): boolean {
  return mutedState;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.14
): void {
  const start = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

/** Crisp supermarket scanner beep when barcode or AI food scan succeeds. */
export function playScanBeep(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 1850, 0, 0.09, 'triangle', 0.16);
    playTone(ctx, 2200, 0.075, 0.08, 'sine', 0.12);
  } catch {
    // Ignore browser audio errors before first gesture
  }
}

/** Positive cash-register chime when logging a batch or marking units sold. */
export function playCashChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 783.99, 0, 0.11, 'triangle', 0.13); // G5
    playTone(ctx, 1046.5, 0.07, 0.14, 'sine', 0.15); // C6
    playTone(ctx, 1567.98, 0.14, 0.22, 'sine', 0.12); // G6
  } catch {
    // Ignore browser audio errors before first gesture
  }
}

/** Gentle double-chime alert when batch hits 75% Clearance or 90% Urgent window. */
export function playWarningAlert(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 698.46, 0, 0.14, 'sine', 0.14); // F5
    playTone(ctx, 587.33, 0.13, 0.16, 'sine', 0.12); // D5
    playTone(ctx, 698.46, 0.34, 0.14, 'sine', 0.14); // F5
    playTone(ctx, 587.33, 0.47, 0.2, 'sine', 0.12); // D5
  } catch {
    // Ignore browser audio errors before first gesture
  }
}
