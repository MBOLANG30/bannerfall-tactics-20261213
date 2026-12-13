// Bannerfall Tactics — procedural WebAudio sound. No audio files, no network.
let ctx = null;
let enabled = true;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

// One enveloped oscillator blip; kind picks the waveform and glide.
function tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Short filtered-noise burst for impacts and fire.
function noiseBurst(dur, { gain = 0.16, delay = 0, lowpass = 900 } = {}) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.09, { type: 'triangle', gain: 0.07 }); },
  move() { tone(220, 0.16, { type: 'sine', gain: 0.05, slideTo: 330 }); },
  hit() { noiseBurst(0.14, { gain: 0.2, lowpass: 1400 }); tone(160, 0.14, { type: 'square', gain: 0.06, slideTo: 80 }); },
  crit() { noiseBurst(0.22, { gain: 0.26, lowpass: 2200 }); tone(880, 0.2, { type: 'sawtooth', gain: 0.07, slideTo: 220 }); },
  miss() { noiseBurst(0.18, { gain: 0.07, lowpass: 3200 }); },
  death() { tone(320, 0.5, { type: 'triangle', gain: 0.12, slideTo: 60 }); },
  heal() { tone(523, 0.22, { type: 'sine', gain: 0.09 }); tone(784, 0.3, { type: 'sine', gain: 0.09, delay: 0.12 }); },
  fireball() { noiseBurst(0.45, { gain: 0.3, lowpass: 700 }); tone(90, 0.45, { type: 'sawtooth', gain: 0.1, slideTo: 40 }); },
  guard() { tone(392, 0.18, { type: 'triangle', gain: 0.1 }); tone(392, 0.18, { type: 'triangle', gain: 0.1, delay: 0.14 }); },
  phase(heroPhase) {
    const notes = heroPhase ? [392, 523, 659] : [330, 262, 196];
    notes.forEach((n, i) => tone(n, 0.24, { type: 'triangle', gain: 0.1, delay: i * 0.13 }));
  },
  victory() { [523, 659, 784, 1047].forEach((n, i) => tone(n, 0.42, { type: 'triangle', gain: 0.12, delay: i * 0.17 })); },
  defeat() { [392, 330, 262, 196].forEach((n, i) => tone(n, 0.5, { type: 'triangle', gain: 0.12, delay: i * 0.2 })); },
};
