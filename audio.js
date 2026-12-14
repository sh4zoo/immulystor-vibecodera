// Procedural Web Audio API sound effects engine (no external files required)
window.VibeSim = window.VibeSim || {};

window.VibeSim.Audio = (function () {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  // Unlock AudioContext on first touch/pointer gesture for iOS Safari & mobile Chrome
  function unlockOnGesture() {
    if (!enabled) return;
    const c = ensureCtx();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
  }
  window.addEventListener('touchstart', unlockOnGesture, { passive: true, once: true });
  window.addEventListener('pointerdown', unlockOnGesture, { passive: true, once: true });

  function playTone(freq, duration, type = 'sine', volume = 0.12, delay = 0, slideTo = null) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, filterFreq = 2500, filterType = 'bandpass', volume = 0.15, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.8;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  return {
    isEnabled() {
      return enabled;
    },
    setEnabled(val) {
      enabled = !!val;
    },
    toggle() {
      enabled = !enabled;
      if (enabled) this.click();
      return enabled;
    },
    click() {
      playTone(540, 0.045, 'triangle', 0.08, 0, 260);
    },
    type() {
      const f = 380 + Math.random() * 260;
      playTone(f, 0.03, 'square', 0.035, 0, f * 0.7);
    },
    notify() {
      playTone(680, 0.09, 'sine', 0.1, 0);
      playTone(960, 0.14, 'sine', 0.1, 0.09);
    },
    cash() {
      playTone(1046.5, 0.08, 'triangle', 0.12, 0);
      playTone(1318.5, 0.12, 'triangle', 0.13, 0.07);
      playTone(1568, 0.18, 'sine', 0.11, 0.14);
    },
    error() {
      playTone(190, 0.16, 'sawtooth', 0.12, 0, 140);
      playTone(145, 0.24, 'sawtooth', 0.12, 0.12, 110);
    },
    trojan() {
      for (let i = 0; i < 4; i++) {
        playTone(880, 0.09, 'sawtooth', 0.12, i * 0.15, 420);
        playTone(300, 0.08, 'square', 0.1, i * 0.15 + 0.07, 680);
      }
    },
    phoneRing() {
      playTone(720, 0.12, 'square', 0.09, 0);
      playTone(920, 0.12, 'square', 0.09, 0.13);
      playTone(720, 0.12, 'square', 0.09, 0.26);
      playTone(920, 0.12, 'square', 0.09, 0.39);
    },
    soda() {
      // Fizzy hiss + happy bubble pop
      playNoise(0.32, 4200, 'highpass', 0.12, 0);
      playTone(320, 0.08, 'sine', 0.09, 0.18, 620);
      playTone(460, 0.1, 'sine', 0.09, 0.26, 780);
    },
    crunch() {
      // Crunchy rye crouton bursts
      playNoise(0.06, 1800, 'bandpass', 0.18, 0);
      playNoise(0.05, 2600, 'bandpass', 0.16, 0.07);
      playNoise(0.07, 1400, 'bandpass', 0.17, 0.14);
    },
    ban() {
      playTone(160, 0.45, 'sawtooth', 0.18, 0, 48);
      playTone(110, 0.55, 'square', 0.14, 0.06, 40);
      playNoise(0.25, 400, 'lowpass', 0.18, 0);
    },
    levelUp() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        playTone(n, 0.14, 'triangle', 0.11, idx * 0.085);
      });
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1568];
      notes.forEach((n, idx) => {
        playTone(n, 0.2, 'triangle', 0.13, idx * 0.1);
      });
    },
  };
})();
