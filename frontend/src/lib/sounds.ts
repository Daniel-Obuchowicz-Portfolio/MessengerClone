// Synthesized notification sounds via Web Audio API — no audio files needed.

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// ── Message notification ──────────────────────────────────────────────────────

/** Two-beep "ding-ding" for new messages */
export function playMessageSound() {
  try {
    const ctx = getCtx();
    [0, 0.14].forEach(offset => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = 880;
      const t = ctx.currentTime + offset;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.25, t + 0.01);
      gain.gain.setValueAtTime(0.25, t + 0.07);
      gain.gain.linearRampToValueAtTime(0, t + 0.1);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  } catch { /* autoplay not yet unlocked */ }
}

// ── Ring tone ─────────────────────────────────────────────────────────────────
// One cycle: RING(0.3s) — gap(0.15s) — RING(0.3s) — silence(2.2s) ≈ 2.95s
// Max 6 cycles per call, then auto-stops (~18s total).
// All bursts are pre-scheduled via Web Audio time so they never overlap.

const BURST  = 0.75;  // duration of one ring burst
const GAP    = 0.15;  // silence between the two bursts in a pair
const PAUSE  = 2.20;  // silence after the pair before next cycle
const CYCLE  = BURST * 2 + GAP + PAUSE;   // ≈ 3.45 s
const MAX_CYCLES = 6;

let ringing = false;
let stopTimeout: ReturnType<typeof setTimeout> | null = null;

function scheduleBurst(ctx: AudioContext, startTime: number) {
  for (const freq of [440, 480]) {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.18, startTime + 0.025);
    gain.gain.setValueAtTime(0.18, startTime + BURST - 0.025);
    gain.gain.linearRampToValueAtTime(0, startTime + BURST);
    osc.start(startTime);
    osc.stop(startTime + BURST + 0.01);
  }
}

export function startRinging() {
  if (ringing) return;
  ringing = true;

  try {
    const ctx = getCtx();
    const base = ctx.currentTime + 0.05; // tiny delay so ctx is ready

    for (let i = 0; i < MAX_CYCLES; i++) {
      const cycleStart = base + i * CYCLE;
      scheduleBurst(ctx, cycleStart);                    // first burst
      scheduleBurst(ctx, cycleStart + BURST + GAP);      // second burst (ring-ring)
    }

    // Auto-stop flag after all cycles are done
    const totalMs = (MAX_CYCLES * CYCLE + 0.1) * 1000;
    stopTimeout = setTimeout(() => { ringing = false; stopTimeout = null; }, totalMs);
  } catch { ringing = false; }
}

export function stopRinging() {
  if (!ringing) return;
  ringing = false;
  if (stopTimeout) { clearTimeout(stopTimeout); stopTimeout = null; }
  // Close and recreate context to cut scheduled audio immediately
  try {
    audioCtx?.close();
    audioCtx = null;
  } catch { /* ignore */ }
}
