(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory();
  if (node) module.exports = api;
  else root.BloxorzAudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'bloxorz-audio-enabled-v1';

  function create(options = {}) {
    let context = null;
    let master = null;
    let enabled = options.enabled !== false;

    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored !== null) enabled = stored !== 'false';
    } catch {}

    function ensureContext() {
      if (context || !enabled) return context;
      const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.58;
      master.connect(context.destination);
      return context;
    }

    function unlock() {
      const current = ensureContext();
      if (current?.state === 'suspended') current.resume().catch(() => {});
      return !!current;
    }

    function envelope(gain, now, peak, attack, duration) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    }

    function tone({ frequency, endFrequency = frequency, type = 'sine', gain = 0.12, delay = 0, duration = 0.12 }) {
      const current = ensureContext();
      if (!current || current.state !== 'running') return;
      const now = current.currentTime + delay;
      const oscillator = current.createOscillator();
      const amp = current.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
      envelope(amp, now, gain, Math.min(0.008, duration * 0.2), duration);
      oscillator.connect(amp).connect(master);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    }

    function noise({ gain = 0.08, delay = 0, duration = 0.09, highpass = 500, lowpass = 7000 }) {
      const current = ensureContext();
      if (!current || current.state !== 'running') return;
      const now = current.currentTime + delay;
      const length = Math.max(1, Math.floor(current.sampleRate * duration));
      const buffer = current.createBuffer(1, length, current.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) {
        data[index] = (Math.random() * 2 - 1) * (1 - index / length);
      }
      const source = current.createBufferSource();
      const high = current.createBiquadFilter();
      const low = current.createBiquadFilter();
      const amp = current.createGain();
      high.type = 'highpass';
      high.frequency.value = highpass;
      low.type = 'lowpass';
      low.frequency.value = lowpass;
      envelope(amp, now, gain, 0.004, duration);
      source.buffer = buffer;
      source.connect(high).connect(low).connect(amp).connect(master);
      source.start(now);
    }

    function play(name, detail = {}) {
      if (!enabled || !unlock()) return;
      if (name === 'roll') {
        noise({ gain: detail.cube ? 0.045 : 0.07, duration: 0.095, highpass: 540, lowpass: 4800 });
        tone({ frequency: detail.cube ? 310 : 220, endFrequency: 105, type: 'triangle', gain: 0.055, duration: 0.12 });
      } else if (name === 'impact') {
        const weight = detail.upright ? 1 : 0.72;
        tone({ frequency: 76, endFrequency: 38, type: 'sine', gain: 0.24 * weight, duration: 0.2 });
        tone({ frequency: 238, endFrequency: 166, type: 'triangle', gain: 0.17 * weight, duration: 0.24 });
        tone({ frequency: 548, endFrequency: 410, type: 'sine', gain: 0.11 * weight, delay: 0.006, duration: 0.31 });
        tone({ frequency: 1040, endFrequency: 760, type: 'square', gain: 0.045 * weight, delay: 0.012, duration: 0.16 });
        tone({ frequency: 1320, endFrequency: 920, type: 'sine', gain: 0.035 * weight, delay: 0.045, duration: 0.38 });
        noise({ gain: 0.18 * weight, duration: 0.105, highpass: 420, lowpass: 6800 });
      } else if (name === 'switch') {
        tone({ frequency: 520, endFrequency: 760, type: 'square', gain: 0.045, duration: 0.08 });
        tone({ frequency: 940, endFrequency: 620, type: 'triangle', gain: 0.04, delay: 0.045, duration: 0.1 });
      } else if (name === 'split') {
        [440, 660, 990].forEach((frequency, index) => tone({ frequency, endFrequency: frequency * 1.12, type: 'sine', gain: 0.055, delay: index * 0.045, duration: 0.18 }));
      } else if (name === 'merge') {
        tone({ frequency: 240, endFrequency: 82, type: 'triangle', gain: 0.16, duration: 0.18 });
        noise({ gain: 0.08, duration: 0.08, highpass: 1200, lowpass: 6800 });
      } else if (name === 'fall') {
        tone({ frequency: detail.shattered ? 300 : 170, endFrequency: 28, type: 'sawtooth', gain: 0.1, duration: 0.5 });
        if (detail.shattered) noise({ gain: 0.15, duration: 0.22, highpass: 1500, lowpass: 9000 });
      } else if (name === 'portal') {
        noise({ gain: 0.075, duration: 0.72, highpass: 180, lowpass: 2600 });
        tone({ frequency: 270, endFrequency: 42, type: 'sine', gain: 0.13, duration: 0.92 });
        tone({ frequency: 920, endFrequency: 180, type: 'triangle', gain: 0.055, delay: 0.04, duration: 0.78 });
        tone({ frequency: 1460, endFrequency: 520, type: 'sine', gain: 0.035, delay: 0.12, duration: 0.7 });
      } else if (name === 'win') {
        [392, 523.25, 659.25, 783.99].forEach((frequency, index) => tone({ frequency, endFrequency: frequency * 1.02, type: 'sine', gain: 0.07, delay: index * 0.065, duration: 0.34 }));
      } else if (name === 'ui') {
        tone({ frequency: 720, endFrequency: 520, type: 'triangle', gain: 0.045, duration: 0.07 });
      } else if (name === 'reset') {
        tone({ frequency: 320, endFrequency: 120, type: 'triangle', gain: 0.08, duration: 0.16 });
      }
    }

    function setEnabled(value) {
      enabled = !!value;
      try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch {}
      if (enabled) unlock();
      else if (context?.state === 'running') context.suspend().catch(() => {});
      return enabled;
    }

    function toggle() {
      return setEnabled(!enabled);
    }

    return {
      isEnabled: () => enabled,
      play,
      setEnabled,
      toggle,
      unlock,
    };
  }

  return { create };
});
