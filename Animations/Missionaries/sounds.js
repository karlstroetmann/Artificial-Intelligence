/* The sounds of the Missionaries and Cannibals Puzzle.

   All sounds are synthesized with the Web Audio API, so the animation needs no sound files.  Every voice is a
   function voice(ctx, out, t0, ...) that schedules a sound in the audio context ctx, starting at the time t0,
   and connects it to the node out.  Therefore, the voices can also be rendered with an OfflineAudioContext,
   which is how they are tested.
*/
'use strict';

const Sounds = (() => {
  /* Helpers that create audio nodes. */
  function gain(ctx, value) {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  }

  function filter(ctx, type, frequency, Q) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = Q;
    return node;
  }

  function oscillator(ctx, type, frequency) {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    return node;
  }

  /* A stereo panner connected to out; pan is -1 for the left and 1 for the right. */
  function panner(ctx, out, pan) {
    if (!ctx.createStereoPanner) {
      return { node: out, pan: null };
    }
    const node = ctx.createStereoPanner();
    node.pan.value = pan;
    node.connect(out);
    return { node, pan: node.pan };
  }

  /* Connects the nodes one after the other and returns the last one. */
  function chain(...nodes) {
    for (let i = 0; i + 1 < nodes.length; i++) {
      nodes[i].connect(nodes[i + 1]);
    }
    return nodes[nodes.length - 1];
  }

  function play(sources, t0, t1) {
    for (const source of sources) {
      source.start(t0);
      source.stop(t1);
    }
  }

  /* A gain node connected to out that fades in from t0 to t0 + rise and fades out from t1 - fall to t1. */
  function envelope(ctx, out, t0, t1, rise, fall, peak) {
    const node = gain(ctx, 0);
    node.gain.setValueAtTime(0, t0);
    node.gain.linearRampToValueAtTime(peak, t0 + rise);
    node.gain.setValueAtTime(peak, t1 - fall);
    node.gain.linearRampToValueAtTime(0, t1);
    node.connect(out);
    return node;
  }

  const noiseBuffers = new WeakMap();

  /* A looping source of white noise. */
  function noise(ctx) {
    let buffer = noiseBuffers.get(ctx);
    if (!buffer) {
      buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = 2 * Math.random() - 1;
      }
      noiseBuffers.set(ctx, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  /* The outboard motor of the boat, running for d seconds while the boat moves from pan0 to pan1.  Every stroke
     of the motor excites the resonances of the exhaust: at a low speed, the single strokes can be heard. */
  function engine(ctx, out, t0, d, pan0 = 0, pan1 = 0) {
    const t1 = t0 + d;
    const rise = Math.min(0.35, d / 3);
    const fall = Math.min(0.4, d / 3);
    const speed = (param, slow, fast) => {
      param.setValueAtTime(slow, t0);
      param.linearRampToValueAtTime(fast, t0 + rise);
      param.setValueAtTime(fast, t1 - fall);
      param.linearRampToValueAtTime(slow, t1);
    };
    const side = panner(ctx, out, pan0);
    if (side.pan) {
      side.pan.setValueAtTime(pan0, t0);
      side.pan.linearRampToValueAtTime(pan1, t1);
    }
    const level = envelope(ctx, side.node, t0, t1, rise, fall, 0.6);
    const exhaust = chain(gain(ctx, 1), filter(ctx, 'lowpass', 1400, 0.7));
    exhaust.connect(level);
    const strokes = oscillator(ctx, 'sawtooth', 0);
    speed(strokes.frequency, 13, 24);
    chain(strokes, filter(ctx, 'bandpass', 115, 4), gain(ctx, 3.0), exhaust);
    chain(strokes, filter(ctx, 'bandpass', 340, 3), gain(ctx, 1.2), exhaust);
    const rumble = noise(ctx);
    const hiss = gain(ctx, 0.12);
    chain(rumble, filter(ctx, 'bandpass', 600, 0.8), hiss, exhaust);
    chain(strokes, gain(ctx, -0.1), hiss.gain);
    play([strokes, rumble], t0, t1);
  }

  /* A fire that burns for d seconds: the roar of filtered noise and the crackling of many short clicks. */
  function fire(ctx, out, t0, d, pan = 0) {
    const t1 = t0 + d;
    const level = envelope(ctx, panner(ctx, out, pan).node, t0, t1, 0.6, Math.min(1.5, d / 3), 1);
    const roar = noise(ctx);
    const flicker = oscillator(ctx, 'sine', 0.7);
    const roarLevel = gain(ctx, 0.4);
    chain(roar, filter(ctx, 'lowpass', 450, 0.7), roarLevel, level);
    chain(flicker, gain(ctx, 0.1), roarLevel.gain);
    const crackle = ctx.createBufferSource();
    crackle.buffer = crackles(ctx, d);
    chain(crackle, filter(ctx, 'highpass', 900, 0.7), gain(ctx, 0.5), level);
    play([roar, flicker, crackle], t0, t1);
  }

  /* A buffer of d seconds with about 18 crackles per second at random times.  Every crackle is a short burst of
     noise; a few of them are louder and longer, like the pops of a fire. */
  function crackles(ctx, d) {
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.ceil(d * rate), rate);
    const data = buffer.getChannelData(0);
    for (let t = 0.05; t < d; t -= Math.log(1 - Math.random()) / 18) {
      const pop = Math.random() < 0.15;
      const amplitude = pop ? 0.6 + 0.4 * Math.random() : 0.1 + 0.35 * Math.random();
      const tau = (pop ? 0.006 : 0.0015 + 0.003 * Math.random()) * rate;
      const start = Math.floor(t * rate);
      for (let i = 0; i < 6 * tau && start + i < data.length; i++) {
        data[start + i] += amplitude * (2 * Math.random() - 1) * Math.exp(-i / tau);
      }
    }
    return buffer;
  }

  /* The formants of the vowel "a": frequency, quality, and weight. */
  const FORMANTS = [[850, 3, 1], [1250, 4, 0.6], [2700, 6, 0.3], [3600, 8, 0.15]];

  /* A scream of d seconds: a sawtooth with the pitch of a high voice and a vibrato, filtered by the formants of
     the vowel "a".  A fast modulation of the amplitude makes it rough, as real screams are. */
  function scream(ctx, out, t0, d, pitch) {
    const t1 = t0 + d;
    const level = envelope(ctx, out, t0, t1, 0.05, Math.min(0.3, d / 3), 0.9);
    const voice = gain(ctx, 0.6);
    for (const [frequency, Q, weight] of FORMANTS) {
      chain(voice, filter(ctx, 'bandpass', frequency, Q), gain(ctx, weight), level);
    }
    const glottis = oscillator(ctx, 'sawtooth', pitch);
    const f = glottis.frequency;
    f.setValueAtTime(0.7 * pitch, t0);
    f.exponentialRampToValueAtTime(1.15 * pitch, t0 + 0.15);
    f.exponentialRampToValueAtTime(pitch, t0 + 0.45);
    f.setValueAtTime(pitch, t1 - 0.35);
    f.exponentialRampToValueAtTime(0.75 * pitch, t1);
    const vibrato = oscillator(ctx, 'sine', 5.5 + Math.random());
    chain(vibrato, gain(ctx, 0.035 * pitch), f);
    const roughness = oscillator(ctx, 'sine', 60 + 30 * Math.random());
    chain(roughness, gain(ctx, 0.35), voice.gain);
    const breath = noise(ctx);
    chain(breath, gain(ctx, 0.25), voice);
    glottis.connect(voice);
    play([glottis, vibrato, roughness, breath], t0, t1);
  }

  /* Every missionary on the grill screams three times; the second one has a lower voice. */
  function screams(ctx, out, t0, victims, pan = 0) {
    const side = panner(ctx, out, pan).node;
    for (let k = 0; k < victims; k++) {
      const pitch = [540, 430][k % 2];
      const t = t0 + 0.4 * k;
      scream(ctx, side, t, 1.7, pitch);
      scream(ctx, side, t + 2.2, 1.3, 1.12 * pitch);
      scream(ctx, side, t + 3.9, 1.0, 0.95 * pitch);
    }
  }

  /* The partials of a church bell, relative to its prime: ratio, amplitude, and decay time in seconds.  The
     minor third (1.2) gives the bell its typical sound. */
  const PARTIALS = [[0.5, 0.5, 2.5], [1, 0.6, 1.6], [1.2, 0.45, 1.3], [1.5, 0.2, 1.0], [2, 0.55, 1.1],
                    [2.5, 0.2, 0.6], [2.67, 0.15, 0.5], [3, 0.15, 0.45], [4, 0.1, 0.3]];

  /* One stroke of a bell.  Every partial is played by two oscillators with slightly different frequencies, so
     that the sound beats, as the sound of a real bell does. */
  function bell(ctx, out, t0, prime) {
    for (const [ratio, amplitude, decay] of PARTIALS) {
      for (const detune of [-1, 1]) {
        const tone = oscillator(ctx, 'sine', prime * ratio * (1 + 0.0012 * detune));
        const level = gain(ctx, 0);
        level.gain.setValueAtTime(0, t0);
        level.gain.linearRampToValueAtTime(amplitude / 2, t0 + 0.004);
        level.gain.setTargetAtTime(0, t0 + 0.004, decay);
        chain(tone, level, out);
        play([tone], t0, t0 + 5 * decay);
      }
    }
    const strike = gain(ctx, 0);
    strike.gain.setValueAtTime(0.3, t0);
    strike.gain.setTargetAtTime(0, t0, 0.012);
    const clang = noise(ctx);
    chain(clang, filter(ctx, 'bandpass', 6 * prime, 1), strike, out);
    play([clang], t0, t0 + 0.1);
  }

  /* Church bells: four bells ring rounds twice, from the highest to the lowest bell. */
  function bells(ctx, out, t0) {
    const PRIMES = [392.0, 370.0, 329.6, 293.7];
    const level = gain(ctx, 0.25);
    level.connect(out);
    for (let k = 0; k < 8; k++) {
      bell(ctx, level, t0 + 0.6 * k, PRIMES[k % 4]);
    }
  }

  /* The audio context of the page is created on the first click, since browsers start audio only after the
     user has interacted with the page.  Every sound goes through a bus, which is replaced by a reset. */
  const KEY = 'artificial-intelligence-sound';
  let ctx = null;
  let master = null;
  let bus = null;
  let on = true;
  try {
    on = localStorage.getItem(KEY) !== 'off';
  } catch (error) {
    // the setting is not remembered
  }

  function context() {
    if (!ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        return null;
      }
      ctx = new AudioContext();
      const compressor = ctx.createDynamicsCompressor();
      compressor.connect(ctx.destination);
      master = gain(ctx, on ? 1 : 0);
      master.connect(compressor);
      bus = gain(ctx, 1);
      bus.connect(master);
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    return ctx;
  }

  function start(voice, ...args) {
    if (on && context()) {
      voice(ctx, bus, ctx.currentTime + 0.02, ...args);
    }
  }

  /* Fades out every sound that is playing. */
  function silence() {
    if (!ctx) {
      return;
    }
    const old = bus;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(() => old.disconnect(), 300);
    bus = gain(ctx, 1);
    bus.connect(master);
  }

  function setOn(value) {
    on = value;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch (error) {
      // the setting is not remembered
    }
    if (context()) {
      master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.03);
    }
  }

  return {
    engine:  (d, pan0, pan1) => start(engine, d, pan0, pan1),
    fire:    (d, pan) => start(fire, d, pan),
    screams: (victims, pan) => start(screams, victims, pan),
    bells:   () => start(bells),
    silence,
    setOn,
    isOn:    () => on,
    state:   () => ctx ? ctx.state : 'none',
    voices:  { engine, fire, screams, bells },
  };
})();
