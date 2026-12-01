// Ember Isle — procedural WebAudio sounds. No audio files, no assets.
let ctx = null;
let muted = false;

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// A short filtered noise burst (chop thock, rock clink, footstep rustle).
function noiseBurst(dur, freq, gain, type = 'bandpass', when = 0) {
  const c = ac(); if (!c || muted) return;
  const t = c.currentTime + when;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 1.1;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start(t); src.stop(t + dur);
}

// A short sine/triangle tone with a pitch slide.
function tone(freqA, freqB, dur, gain, type = 'sine', when = 0) {
  const c = ac(); if (!c || muted) return;
  const t = c.currentTime + when;
  const o = c.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freqA, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur);
}

export const sfx = {
  chop() { noiseBurst(0.09, 900, 0.5); tone(180, 90, 0.08, 0.25, 'triangle'); },
  mine() { noiseBurst(0.07, 2400, 0.4, 'highpass'); tone(1200, 500, 0.06, 0.12, 'square'); },
  pick() { tone(660, 990, 0.09, 0.18, 'sine'); },
  gather() { tone(520, 780, 0.12, 0.22, 'sine'); noiseBurst(0.06, 1400, 0.15); },
  craft() { tone(330, 330, 0.1, 0.2, 'triangle'); tone(440, 440, 0.1, 0.2, 'triangle', 0.09); tone(660, 660, 0.16, 0.22, 'triangle', 0.18); },
  denied() { tone(160, 110, 0.16, 0.2, 'sawtooth'); },
  eat() { tone(500, 700, 0.08, 0.2, 'sine'); tone(700, 900, 0.08, 0.18, 'sine', 0.09); },
  swing() { noiseBurst(0.12, 500, 0.25, 'bandpass'); },
  hitWolf() { noiseBurst(0.12, 300, 0.5, 'lowpass'); tone(220, 70, 0.14, 0.3, 'sawtooth'); },
  hurt() { tone(200, 80, 0.22, 0.3, 'sawtooth'); noiseBurst(0.15, 250, 0.3, 'lowpass'); },
  wolfDie() { tone(320, 60, 0.5, 0.3, 'sawtooth'); noiseBurst(0.3, 400, 0.25, 'lowpass'); },
  howl() { tone(380, 620, 0.9, 0.12, 'sine'); tone(620, 420, 0.7, 0.1, 'sine', 0.7); },
  dawn() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.16, 'triangle', i * 0.11)); },
  dusk() { [392, 330, 262].forEach((f, i) => tone(f, f * 0.94, 0.3, 0.14, 'triangle', i * 0.14)); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.3, 0.18, 'triangle', i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.97, 0.35, 0.16, 'triangle', i * 0.16)); },
  click() { tone(800, 800, 0.05, 0.12, 'square'); },
  fire() { noiseBurst(0.4, 700, 0.08, 'lowpass'); },
};
