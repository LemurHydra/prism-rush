/* Prism Rush audio. Every sound is made with the Web Audio API: no audio files.
   Exposes window.PrismAudio with:
     ensure()  - create/resume the AudioContext (call from a user gesture)
     jump / death / complete / checkpoint / pad / orb - short sound effects
     music.start() / music.pause() / music.stop()     - generated synth loop
     toggle() / isEnabled()                           - sound on/off, saved in localStorage */
window.PrismAudio = (() => {
  'use strict';

  const SOUND_KEY = 'prism-rush-sound-v1';
  let ctx = null, master = null, noiseBuf = null;
  let enabled = true;
  try { enabled = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { /* storage can be blocked */ }

  function ensure() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = enabled ? 0.55 : 0;
        master.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 0.5);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended' && ctx.resume) {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return true;
    } catch (e) { return false; }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(enabled ? 0.55 : 0, t, 0.03);
  }
  function toggle() { setEnabled(!enabled); return enabled; }
  function isEnabled() { return enabled; }

  /* ---------- Short sound effects ---------- */
  function tone(freq, endFreq, type, delay, dur, peak, attack) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (endFreq && endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (attack || 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }
  function noise(delay, dur, peak, cutoff) {
    if (!ctx || !noiseBuf) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noiseBuf;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const sfx = {
    jump() {
      if (!ensure()) return;
      const f = 400 + Math.random() * 50;
      tone(f * 1.05, f * 2.05, 'triangle', 0, 0.085, 0.12, 0.004);
      tone(f * 2.1, f * 3.2, 'sine', 0, 0.05, 0.032, 0.003);
    },
    pad() {
      if (!ensure()) return;
      tone(250, 900, 'triangle', 0, 0.17, 0.13, 0.005);
      tone(500, 1500, 'sine', 0.01, 0.13, 0.05, 0.004);
    },
    orb() {
      if (!ensure()) return;
      tone(880, 1320, 'sine', 0, 0.09, 0.085, 0.004);
      tone(1320, 1760, 'triangle', 0.03, 0.11, 0.05, 0.004);
    },
    death() {
      if (!ensure()) return;
      tone(190, 42, 'sawtooth', 0, 0.34, 0.15, 0.005);
      tone(110, 36, 'square', 0.015, 0.26, 0.05, 0.005);
      noise(0, 0.3, 0.2, 1500);
    },
    complete() {
      if (!ensure()) return;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      notes.forEach((f, i) => {
        tone(f, f, 'triangle', 0.08 + i * 0.085, 0.42, 0.11, 0.008);
        tone(f * 2, f * 2, 'sine', 0.08 + i * 0.085, 0.25, 0.026, 0.006);
      });
      tone(130.81, 130.81, 'sine', 0.08, 0.95, 0.11, 0.03);
      tone(261.63, 261.63, 'triangle', 0.08, 0.8, 0.034, 0.03);
    },
    checkpoint() {
      if (!ensure()) return;
      tone(760, 1140, 'sine', 0, 0.1, 0.075, 0.004);
      tone(1140, 1520, 'sine', 0.07, 0.09, 0.034, 0.004);
    },
  };

  /* ---------- Generated synth loop ---------- */
  const BPM = 126;
  const STEP = 60 / BPM / 4;            // 16th note in seconds
  const STEPS = 16 * 4;                 // 4 bars
  const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // Four-bar loop in A minor: Am, F, C, G. root = bass MIDI note, third = 3 (minor) or 4 (major).
  const BARS = [
    { root: 45, third: 3 },
    { root: 41, third: 4 },
    { root: 48, third: 4 },
    { root: 43, third: 4 },
  ];
  const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 1, 0, 1, 2, 3, 2, 1, 3, 2];
  const BASS_STEPS = { 0: 0, 6: 12, 8: 0, 14: 12 };   // step -> semitone offset from the bar root
  let musicBus = null, musicTimer = 0, musicOn = false, musicStep = 0, musicNext = 0;

  function bus() {
    if (!musicBus && ctx) {
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.85;
      musicBus.connect(master);
    }
    return musicBus;
  }

  function musicKick(t) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    g.gain.setValueAtTime(0.34, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(g); g.connect(bus());
    osc.start(t); osc.stop(t + 0.22);
  }
  function musicNoise(t, dur, peak, cutoff, type) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    f.type = type || 'highpass';
    f.frequency.setValueAtTime(cutoff, t);
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus());
    src.start(t); src.stop(t + dur + 0.02);
  }
  function musicNote(t, freq, type, dur, peak, cutoff) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    let out = g;
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(cutoff, t);
      g.connect(f);
      out = f;
    }
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); out.connect(bus());
    osc.start(t); osc.stop(t + dur + 0.03);
  }
  function scheduleStep(step, t) {
    const barIndex = Math.floor(step / 16) % 4;
    const s = step % 16;
    const bar = BARS[barIndex];
    const chord = [0, bar.third, 7, 12];
    if (s === 0 || s === 8 || (barIndex % 2 === 1 && s === 11)) musicKick(t);
    if (s === 4 || s === 12) musicNoise(t, 0.12, 0.075, 1700, 'bandpass');
    musicNoise(t, 0.028, s % 2 ? 0.03 : 0.016, 7000, 'highpass');
    if (s in BASS_STEPS) {
      musicNote(t, midiHz(bar.root + BASS_STEPS[s]), 'sawtooth', s === 6 || s === 14 ? 0.16 : 0.3, 0.1, 520);
    }
    const idx = ARP_ORDER[s];
    const note = bar.root + 24 + chord[idx];
    musicNote(t, midiHz(note), 'triangle', STEP * 0.92, 0.042, 3200);
    if (s % 4 === 0) musicNote(t, midiHz(note + 12), 'sine', STEP * 1.6, 0.02, 4200);
  }
  function pump() {
    if (!ctx || !musicOn) return;
    while (musicNext < ctx.currentTime + 0.14) {
      if (musicNext < ctx.currentTime - 0.02) musicNext = ctx.currentTime + 0.03;
      scheduleStep(musicStep, musicNext);
      musicStep = (musicStep + 1) % STEPS;
      musicNext += STEP;
    }
  }
  const music = {
    start() {
      if (musicOn || !ensure()) return;
      bus();
      const t = ctx.currentTime;
      musicBus.gain.cancelScheduledValues(t);
      musicBus.gain.setValueAtTime(0.85, t);
      musicOn = true;
      musicNext = t + 0.06;
      pump();
      window.clearInterval(musicTimer);
      musicTimer = window.setInterval(pump, 30);
    },
    pause() {
      if (!musicOn) return;
      musicOn = false;
      window.clearInterval(musicTimer);
      musicTimer = 0;
      if (ctx && musicBus) {
        const t = ctx.currentTime;
        musicBus.gain.cancelScheduledValues(t);
        musicBus.gain.setTargetAtTime(0.0001, t, 0.03);
      }
    },
    stop() {
      music.pause();
      musicStep = 0;
    },
  };

  return {
    ensure, toggle, isEnabled, setEnabled,
    jump: sfx.jump, death: sfx.death, complete: sfx.complete,
    checkpoint: sfx.checkpoint, pad: sfx.pad, orb: sfx.orb,
    music,
  };
})();
