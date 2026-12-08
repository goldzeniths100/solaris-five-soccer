// Procedural Web Audio API sound engine (zero external audio files).

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let crowdGain = null;
  let crowdFilter = null;
  let muted = false;
  let unlocked = false;

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(ctx.destination);

    // Reusable 2-second white noise buffer for kicks, net swish, and crowd murmur
    const sampleRate = ctx.sampleRate;
    noiseBuffer = ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Ambient stadium crowd bed
    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = noiseBuffer;
    crowdSrc.loop = true;

    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 460;
    crowdFilter.Q.value = 0.75;

    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.035;

    crowdSrc.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(masterGain);
    crowdSrc.start();

    return true;
  }

  function unlock() {
    if (!ensureContext()) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.03);
    }
  }

  function isMuted() {
    return muted;
  }

  function playWhistle(kind = 'kickoff') {
    if (!unlocked || muted || !ctx) return;
    const now = ctx.currentTime;
    const blasts = kind === 'fulltime' ? [0.22, 0.22, 0.52] : kind === 'halftime' ? [0.22, 0.42] : [0.36];
    let offset = 0;

    for (const dur of blasts) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(2740, now + offset);
      osc2.frequency.setValueAtTime(2910, now + offset);

      lfo.frequency.value = 34;
      lfoGain.gain.value = 85;
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.025);
      gain.gain.setValueAtTime(0.14, now + offset + dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(masterGain);

      osc1.start(now + offset);
      osc2.start(now + offset);
      lfo.start(now + offset);
      osc1.stop(now + offset + dur + 0.02);
      osc2.stop(now + offset + dur + 0.02);
      lfo.stop(now + offset + dur + 0.02);

      offset += dur + 0.11;
    }
  }

  function playKick(power = 0.5) {
    if (!unlocked || muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 + power * 45, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.11);

    gain.gain.setValueAtTime(0.22 + power * 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  function playPowerShot(power = 0.85) {
    playKick(Math.min(1, power + 0.25));
    if (!unlocked || muted || !ctx || !noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  function playPostClang() {
    if (!unlocked || muted || !ctx) return;
    const now = ctx.currentTime;
    const freqs = [590, 1140, 1780];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.44);
    }
  }

  function playNetSwish() {
    if (!unlocked || muted || !ctx || !noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + 0.32);
  }

  function playBounce(intensity = 100) {
    if (!unlocked || muted || !ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.16, Math.max(0.03, intensity / 900));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playGoalFanfare() {
    if (!unlocked || muted || !ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { f: 523.25, t: 0.0, d: 0.16 },
      { f: 659.25, t: 0.14, d: 0.16 },
      { f: 783.99, t: 0.28, d: 0.16 },
      { f: 1046.5, t: 0.44, d: 0.55 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2200;

      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.11, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
  }

  function updateCrowd(excitement = 0.2) {
    if (!unlocked || !ctx || !crowdGain || !crowdFilter) return;
    const clamped = Math.max(0, Math.min(1, excitement));
    const targetGain = muted ? 0 : 0.03 + clamped * 0.15;
    const targetFreq = 420 + clamped * 920;
    crowdGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.18);
    crowdFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.18);
  }

  return {
    unlock,
    setMuted,
    isMuted,
    playWhistle,
    playKick,
    playPowerShot,
    playPostClang,
    playNetSwish,
    playBounce,
    playGoalFanfare,
    updateCrowd,
  };
}
