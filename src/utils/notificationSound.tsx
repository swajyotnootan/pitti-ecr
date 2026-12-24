let audioCtx: any = null;
let pendingPlay = false;
let unlockBound = false;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

function playTwoToneChime(ctx: any) {
  const now = ctx.currentTime;

  const playNote = (freq: number, startOffset: number, duration: number, peakGain = 0.65) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration);
  };

  playNote(880, 0, 0.24, 0.6);       // A5
  playNote(1174.66, 0.14, 0.36, 0.68); // D6
}

export async function unlockNotificationAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (pendingPlay && ctx.state === 'running') {
      pendingPlay = false;
      playTwoToneChime(ctx);
    }
  } catch {
    // Ignore autoplay restrictions until user interaction
  }
}

export function initAudioUnlockListener() {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const onGesture = () => {
    unlockNotificationAudio();
  };
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });
}

export async function playNotificationSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state === 'running') {
      pendingPlay = false;
      playTwoToneChime(ctx);
    } else {
      pendingPlay = true;
    }
  } catch {
    pendingPlay = true;
  }
}