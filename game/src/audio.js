// Synthesised WebAudio: whistle, kicks, tackles, a crowd bed that swells
// with the match, and the goal roar. No audio files, nothing to download.
// The context unlocks on the first user gesture; M mutes everything.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;
  let lastCueAt = {};

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    startCrowdBed();
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startCrowdBed() {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(3);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.035;
    source.connect(filter).connect(crowdGain).connect(master);
    source.start();
  }

  function tone({ freq, freqEnd, type = 'sine', seconds, gain, delay = 0 }) {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), start + seconds);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  function noise({ seconds, gain, filterFreq, type = 'lowpass', delay = 0, sweepTo }) {
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(seconds + 0.1);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, start);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, start + seconds);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(amp).connect(master);
    source.start(start);
    source.stop(start + seconds + 0.1);
  }

  const CUES = {
    pass() { noise({ seconds: 0.09, gain: 0.12, filterFreq: 900 }); },
    kick() {
      tone({ freq: 150, freqEnd: 52, seconds: 0.16, gain: 0.5 });
      noise({ seconds: 0.07, gain: 0.16, filterFreq: 1400 });
    },
    lantern() {
      tone({ freq: 660, freqEnd: 1560, type: 'triangle', seconds: 0.34, gain: 0.22 });
      noise({ seconds: 0.3, gain: 0.1, filterFreq: 2400, type: 'bandpass', sweepTo: 5200 });
    },
    tackle() { noise({ seconds: 0.14, gain: 0.2, filterFreq: 480 }); },
    whiff() { noise({ seconds: 0.12, gain: 0.06, filterFreq: 1800, type: 'bandpass', sweepTo: 700 }); },
    intercept() { tone({ freq: 520, freqEnd: 760, type: 'triangle', seconds: 0.12, gain: 0.14 }); },
    chain() { tone({ freq: 740, type: 'triangle', seconds: 0.08, gain: 0.07 }); },
    momentumFull() {
      tone({ freq: 880, type: 'triangle', seconds: 0.14, gain: 0.16 });
      tone({ freq: 1318, type: 'triangle', seconds: 0.22, gain: 0.16, delay: 0.1 });
    },
    post() { tone({ freq: 1180, freqEnd: 940, type: 'triangle', seconds: 0.4, gain: 0.2 }); },
    block() { noise({ seconds: 0.16, gain: 0.24, filterFreq: 620 }); },
    save() {
      noise({ seconds: 0.2, gain: 0.2, filterFreq: 800 });
      tone({ freq: 392, freqEnd: 587, type: 'triangle', seconds: 0.2, gain: 0.12, delay: 0.05 });
    },
    whistle() {
      tone({ freq: 2350, type: 'square', seconds: 0.28, gain: 0.045 });
      tone({ freq: 2350, type: 'square', seconds: 0.28, gain: 0.03, delay: 0.02 });
    },
    whistleSoft() { tone({ freq: 2200, type: 'square', seconds: 0.14, gain: 0.03 }); },
    goal() {
      noise({ seconds: 1.9, gain: 0.34, filterFreq: 900, sweepTo: 1600 });
      tone({ freq: 523, type: 'triangle', seconds: 0.5, gain: 0.16 });
      tone({ freq: 659, type: 'triangle', seconds: 0.5, gain: 0.16, delay: 0.12 });
      tone({ freq: 784, type: 'triangle', seconds: 0.8, gain: 0.18, delay: 0.24 });
    },
  };

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    // Crowd loudness follows the match: quiet build-up, roar at a goal.
    setExcitement(level) {
      if (crowdGain && ctx) {
        crowdGain.gain.setTargetAtTime(0.025 + level * 0.11, ctx.currentTime, 0.4);
      }
    },
    play(cue) {
      if (!ctx || muted || !CUES[cue]) return;
      const now = performance.now();
      if (lastCueAt[cue] && now - lastCueAt[cue] < 70) return;
      lastCueAt[cue] = now;
      CUES[cue]();
    },
  };
}
