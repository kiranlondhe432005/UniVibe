let sharedAudioCtx = null;
let ringtoneTimer = null;
let unlockInitialized = false;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function initAudioUnlock() {
  if (unlockInitialized || typeof window === 'undefined') return;
  unlockInitialized = true;

  const unlock = () => {
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {}
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

export function isSoundMuted() {
  try {
    return localStorage.getItem('uvSoundMuted') === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted) {
  try {
    localStorage.setItem('uvSoundMuted', muted ? 'true' : 'false');
  } catch {}
}

function playToneSequence(notes) {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const playNow = () => {
    const base = ctx.currentTime + 0.01;
    notes.forEach(({ freq, start = 0, duration = 0.14, gain = 0.12, type = 'sine' }) => {
      try {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, base + start);

        amp.gain.setValueAtTime(0.0001, base + start);
        amp.gain.exponentialRampToValueAtTime(gain, base + start + 0.018);
        amp.gain.exponentialRampToValueAtTime(0.0001, base + start + duration);

        osc.connect(amp);
        amp.connect(ctx.destination);

        osc.start(base + start);
        osc.stop(base + start + duration + 0.02);
      } catch {}
    });
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(playNow).catch(() => {});
  } else {
    playNow();
  }
}

export function playMessageSound() {
  playToneSequence([
    { freq: 587.33, start: 0, duration: 0.12, gain: 0.13, type: 'sine' },
    { freq: 880, start: 0.09, duration: 0.22, gain: 0.14, type: 'sine' },
  ]);
}

export function playNotificationSound() {
  playToneSequence([
    { freq: 523.25, start: 0, duration: 0.11, gain: 0.11, type: 'triangle' },
    { freq: 659.25, start: 0.09, duration: 0.11, gain: 0.11, type: 'triangle' },
    { freq: 783.99, start: 0.18, duration: 0.2, gain: 0.12, type: 'sine' },
  ]);
}

export function startCallRingtone() {
  stopCallRingtone();
  if (isSoundMuted()) return;

  const ringPulse = () => {
    playToneSequence([
      { freq: 440, start: 0, duration: 0.35, gain: 0.11, type: 'sine' },
      { freq: 554.37, start: 0, duration: 0.35, gain: 0.07, type: 'sine' },
      { freq: 440, start: 0.45, duration: 0.35, gain: 0.11, type: 'sine' },
      { freq: 554.37, start: 0.45, duration: 0.35, gain: 0.07, type: 'sine' },
    ]);
  };

  ringPulse();
  ringtoneTimer = setInterval(ringPulse, 2100);
}

export function stopCallRingtone() {
  if (ringtoneTimer) {
    clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
}
