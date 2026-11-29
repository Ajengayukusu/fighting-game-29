// Ember Clash: every sound is synthesised with WebAudio, so the game loads no audio files.
// A short thump for hits, a metallic clink for blocks, a whoosh for specials, a bell for rounds.
export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    try {
      if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === 'suspended') void context.resume();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, endFreq, seconds, type, volume, delay = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + seconds);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    } catch {
      // Sound is garnish: a failed note never stops the game.
    }
  }

  function noise(seconds, volume, lowpass, delay = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const start = ctx.currentTime + delay;
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(start);
    } catch {
      // Sound is garnish: a failed burst never stops the game.
    }
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    jab() { tone(190, 70, 0.09, 'square', 0.16); noise(0.06, 0.12, 900); },
    kick() { tone(140, 55, 0.13, 'square', 0.22); noise(0.09, 0.18, 700); },
    block() { tone(920, 700, 0.07, 'triangle', 0.14); tone(1380, 1100, 0.05, 'sine', 0.08, 0.01); },
    whiff() { noise(0.08, 0.05, 2400); },
    special() { tone(320, 980, 0.22, 'sawtooth', 0.12); noise(0.18, 0.10, 1800); },
    jump() { tone(280, 520, 0.1, 'sine', 0.07); },
    bell() { tone(660, 660, 0.5, 'sine', 0.2); tone(990, 990, 0.4, 'sine', 0.12, 0.02); },
    ko() { tone(90, 30, 0.7, 'sawtooth', 0.3); noise(0.5, 0.3, 420); tone(55, 28, 0.9, 'sine', 0.28, 0.05); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.16, i * 0.13)); },
  };
}
