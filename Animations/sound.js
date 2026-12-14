/* The sound machinery shared by the animations of the lecture.

   All sounds are synthesized with the Web Audio API, so the animations need no sound files.  A voice is a
   function voice(ctx, out, t0, ...) that schedules a sound in the audio context ctx, starting at the time t0,
   and connects it to the node out.  Therefore, the voices can also be rendered with an OfflineAudioContext,
   which is how they are tested.  On a page, Sound.start(voice, ...) plays a voice.
*/
'use strict';

const Sound = (() => {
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

  /* Starts the sources at t0 and stops them at t1.  A source of noise starts at a random place of its buffer,
     so that two bursts of noise do not sound the same. */
  function play(sources, t0, t1) {
    for (const source of sources) {
      source.start(t0, source.loop ? source.buffer.duration * Math.random() : 0);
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

  /* The outboard motor of a boat, running for d seconds while the boat moves from pan0 to pan1.  Every stroke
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

  /* The audio context of a page is created on the first click, since browsers start audio only after the user
     has interacted with the page.  Every sound goes through a bus, which is replaced when the sounds are
     silenced.  Whether the sound is on is remembered for all animations. */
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

  /* Turns node into the button that switches the sound on and off. */
  function button(node) {
    const show = () => {
      node.textContent = on ? 'Sound: on' : 'Sound: off';
    };
    node.addEventListener('click', () => {
      setOn(!on);
      show();
    });
    show();
  }

  return {
    gain, filter, oscillator, panner, chain, play, envelope, noise, engine,
    start, silence, setOn, button,
    isOn:  () => on,
    state: () => ctx ? ctx.state : 'none',
  };
})();
