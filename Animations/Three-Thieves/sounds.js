/* The sounds of the Three Thieves Puzzle: steps and coins on the boat, thieves who run away with the gold, and
   a fanfare.  The motor of the boat and the machinery that plays the sounds are in ../sound.js.
*/
'use strict';

const Sounds = (() => {
  const { gain, filter, oscillator, panner, chain, play, envelope, noise } = Sound;

  /* The modes of a vibrating coin: ratio to the lowest mode, amplitude, and decay time in seconds. */
  const COIN = [[1, 1, 0.09], [2.32, 0.55, 0.06], [4.25, 0.3, 0.04], [6.63, 0.15, 0.03]];

  /* One coin hitting another one: a few inharmonic partials that die away quickly. */
  function clink(ctx, out, t0, pitch, loudness) {
    for (const [ratio, amplitude, decay] of COIN) {
      if (pitch * ratio < 0.45 * ctx.sampleRate) {
        const tone = oscillator(ctx, 'sine', pitch * ratio);
        const level = gain(ctx, 0);
        level.gain.setValueAtTime(loudness * amplitude, t0);
        level.gain.setTargetAtTime(0, t0, decay);
        chain(tone, level, out);
        play([tone], t0, t0 + 6 * decay);
      }
    }
  }

  /* The coins in a bag: n clinks at random times within d seconds. */
  function jingle(ctx, out, t0, d, n, loudness) {
    for (let k = 0; k < n; k++) {
      clink(ctx, out, t0 + d * Math.random(), 1900 + 1300 * Math.random(), loudness * (0.4 + 0.6 * Math.random()));
    }
  }

  /* A step: a low thump with a falling pitch, together with a short scuff of noise. */
  function step(ctx, out, t0, loudness) {
    const thump = oscillator(ctx, 'sine', 140);
    thump.frequency.setValueAtTime(140, t0);
    thump.frequency.exponentialRampToValueAtTime(55, t0 + 0.09);
    const body = gain(ctx, 0);
    body.gain.setValueAtTime(0, t0);
    body.gain.linearRampToValueAtTime(0.8 * loudness, t0 + 0.004);
    body.gain.setTargetAtTime(0, t0 + 0.004, 0.03);
    chain(thump, body, out);
    const scuff = noise(ctx);
    const rub = gain(ctx, 0);
    rub.gain.setValueAtTime(0.3 * loudness, t0);
    rub.gain.setTargetAtTime(0, t0, 0.018);
    chain(scuff, filter(ctx, 'bandpass', 900, 0.8), rub, out);
    play([thump, scuff], t0, t0 + 0.2);
  }

  /* A thief steps on the wooden boat or off it; a bag of gold is put down with its coins jingling. */
  function load(ctx, out, t0, bag) {
    if (bag) {
      jingle(ctx, out, t0, 0.18, 6, 0.28);
    } else {
      step(ctx, out, t0, 0.9);
    }
  }

  /* The thieves who run away: their steps move from pan0 to pan1 and fade into the distance within d seconds,
     and the gold in their bags jingles. */
  function escape(ctx, out, t0, d, runners, pan0 = 0, pan1 = 0) {
    const side = panner(ctx, out, pan0);
    if (side.pan) {
      side.pan.setValueAtTime(pan0, t0);
      side.pan.linearRampToValueAtTime(pan1, t0 + d);
    }
    const distance = gain(ctx, 1);
    distance.gain.setValueAtTime(1, t0);
    distance.gain.setValueAtTime(1, t0 + 0.3 * d);
    distance.gain.exponentialRampToValueAtTime(0.03, t0 + d);
    distance.connect(side.node);
    for (let r = 0; r < runners; r++) {
      const pace = 1 / (6.5 + 0.8 * r);
      for (let t = 0.07 * r; t < d; t += pace) {
        step(ctx, distance, t0 + t, 0.75 + 0.25 * Math.random());
        jingle(ctx, distance, t0 + t + 0.02, 0.1, 2, 0.12);
      }
    }
  }

  /* A brass note: two slightly detuned sawtooths behind a filter that opens at the start of the note, as the
     sound of a trumpet gets brighter when it is blown. */
  function brass(ctx, out, t0, d, pitch, loudness) {
    const t1 = t0 + d;
    const level = envelope(ctx, out, t0, t1, 0.03, Math.min(0.15, d / 3), loudness);
    const bright = filter(ctx, 'lowpass', pitch, 1.5);
    bright.frequency.setValueAtTime(pitch, t0);
    bright.frequency.linearRampToValueAtTime(6 * pitch, t0 + 0.05);
    bright.frequency.setTargetAtTime(3.5 * pitch, t0 + 0.05, 0.1);
    bright.connect(level);
    const vibrato = oscillator(ctx, 'sine', 5.2);
    const depth = gain(ctx, 0.006 * pitch);
    vibrato.connect(depth);
    const tones = [1, 1.003].map(detune => oscillator(ctx, 'sawtooth', pitch * detune));
    for (const tone of tones) {
      depth.connect(tone.frequency);
      tone.connect(bright);
    }
    play([...tones, vibrato], t0, t1);
  }

  /* A short fanfare: a rising C major arpeggio and a final chord, followed by a shower of coins. */
  function fanfare(ctx, out, t0) {
    const NOTES = [[0, 0.14, [392.0]], [0.16, 0.14, [523.25]], [0.32, 0.14, [659.25]],
                   [0.48, 1.3, [523.25, 659.25, 783.99]]];
    for (const [t, d, pitches] of NOTES) {
      for (const pitch of pitches) {
        brass(ctx, out, t0 + t, d, pitch, 0.3 / Math.sqrt(pitches.length));
      }
    }
    jingle(ctx, out, t0 + 0.5, 1.4, 30, 0.12);
  }

  return {
    engine:  (d, pan0, pan1) => Sound.start(Sound.engine, d, pan0, pan1),
    load:    bag => Sound.start(load, bag),
    escape:  (d, runners, pan0, pan1) => Sound.start(escape, d, runners, pan0, pan1),
    fanfare: () => Sound.start(fanfare),
    silence: Sound.silence,
    voices:  { engine: Sound.engine, load, escape, fanfare },
  };
})();
