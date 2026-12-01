// The gallery's sounds. Nothing is recorded: every sound is made here, when it is needed, with the
// Web Audio API, so there are no files to load.
//
// The manner: short, tuned, soft-edged sounds, as in a well-made game's menus. Mallets (a sine with
// a quick bright partial, like a glockenspiel or a marimba) for anything one chooses or that arrives;
// wood knocks and low thumps for the blocks; filtered noise for air, stone and steps. Everything
// tuned is on one pentatonic scale (C D E G A), so whatever happens together is in tune, and the
// things that happen in a row (a field's towers coming up one by one) make a rising run.
//
// createSound() returns the calls the gallery makes; each is safe to call at any time, and does
// nothing until start() has run inside a click or a key press (browsers allow sound only then), or
// while the sound is switched off.

export function createSound() {
  let ctx = null, bus = null, send = null, muffle = null, out = null, white = null, brown = null;
  let bed = null, rumbling = null, token = 0;
  const LEVEL = 1.8; // measured at the output: peaks near 0.3 of full scale while the museum rebuilds, the air bed under 0.02
  let enabled = true;
  try {
    enabled = localStorage.getItem("gallery-sound") !== "off";
  } catch (e) {}

  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0]; // C D E G A, from middle C
  const note = (k) => SCALE[((k % 5) + 5) % 5] * Math.pow(2, Math.floor(k / 5));
  const KEYS = { all: 5, ai: 6, physical: 7, xr: 8, architecture: 9 }; // a note for every key of the console

  // not more often than every `ms`: returns false if `name` was let through too recently
  const last = {};
  const gate = (name, ms) => {
    const now = performance.now();
    if (now - (last[name] || 0) < ms) return false;
    last[name] = now;
    return true;
  };

  function noiseBuffer(seconds, brownish) {
    const n = Math.floor(ctx.sampleRate * seconds), buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0);
    let run = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brownish) {
        run = (run + 0.02 * w) / 1.02;
        data[i] = run * 3.5;
      } else data[i] = w;
    }
    return buffer;
  }

  function start() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    white = noiseBuffer(1.5, false);
    brown = noiseBuffer(4, true);
    out = ctx.createGain();
    out.gain.value = enabled ? LEVEL : 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 6;
    muffle = ctx.createBiquadFilter(); // closed down inside the theater: the hall heard through a wall
    muffle.type = "lowpass";
    muffle.frequency.value = 18000;
    bus = ctx.createGain();
    bus.connect(muffle).connect(limit).connect(out).connect(ctx.destination);
    // a little of the hall's own sound: a short reverb, made from a burst of noise that dies away
    const room = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 1.8), impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let soft = 0;
      for (let i = 0; i < len; i++) {
        soft += (Math.random() * 2 - 1 - soft) * 0.35; // duller than white noise: concrete, not tile
        data[i] = soft * Math.pow(1 - i / len, 2.6);
      }
    }
    room.buffer = impulse;
    send = ctx.createGain();
    send.gain.value = 0.55;
    send.connect(room).connect(bus);
  }

  const ready = () => ctx && enabled;

  // where a sound goes: to the left or right (pan, -1 to 1), and how much of it into the room
  function place(node, pan = 0, wet = 0.25) {
    let end = node;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      end = p;
    }
    end.connect(bus);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      end.connect(w).connect(send);
    }
  }

  // one oscillator with a quick attack and a decay to silence
  function voice(type, freq, t, peak, attack, decay, dest, slideTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + attack + decay);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  // A mallet on a bar: the note, a bright partial that is gone almost at once, a little body.
  function mallet(freq, o = {}) {
    const t = ctx.currentTime + (o.delay || 0), gain = o.gain === undefined ? 0.13 : o.gain, decay = o.decay || 0.55;
    const mix = ctx.createGain();
    voice("sine", freq, t, gain, 0.004, decay, mix);
    voice("sine", freq * 3.98, t, gain * 0.32, 0.002, 0.09, mix);
    voice("triangle", freq * 2, t, gain * 0.1, 0.004, decay * 0.4, mix);
    place(mix, o.pan, o.wet === undefined ? 0.3 : o.wet);
  }

  // a burst of noise through a filter that can sweep
  function air(o) {
    const t = ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = o.brown ? brown : white;
    src.loop = true;
    f.type = o.type || "bandpass";
    f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.from, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const attack = o.attack === undefined ? o.dur * 0.35 : o.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f).connect(g);
    place(g, o.pan, o.wet === undefined ? 0.2 : o.wet);
    src.start(t, Math.random());
    src.stop(t + o.dur + 0.05);
  }

  // a key going down: a tick and a small thud under it
  function click(gain = 1, pan = 0) {
    const t = ctx.currentTime, mix = ctx.createGain();
    voice("sine", 210, t, 0.1 * gain, 0.002, 0.05, mix, 130);
    place(mix, pan, 0.1);
    air({ from: 3200, q: 1.4, dur: 0.02, attack: 0.002, gain: 0.09 * gain, pan, wet: 0.1 });
  }

  // wood on stone: a block arriving
  function knock(freq, gain, pan, wet = 0.35) {
    const t = ctx.currentTime, mix = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2600;
    voice("triangle", freq, t, gain, 0.002, 0.1, f);
    voice("sine", freq * 2.42, t, gain * 0.35, 0.002, 0.045, f);
    f.connect(mix);
    place(mix, pan, wet);
  }

  // something heavy coming to rest
  function thump(gain, pan) {
    const t = ctx.currentTime, mix = ctx.createGain();
    voice("sine", 118, t, gain, 0.003, 0.17, mix, 58);
    place(mix, pan, 0.3);
    air({ from: 420, type: "lowpass", dur: 0.05, attack: 0.003, gain: gain * 0.5, pan, brown: true });
  }

  // stone moving, for as long as the museum takes to rebuild itself
  function rumble(seconds) {
    if (rumbling) {
      const old = rumbling;
      old.g.gain.cancelScheduledValues(ctx.currentTime);
      old.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      setTimeout(() => old.stop(), 600);
    }
    const t = ctx.currentTime, g = ctx.createGain(), nodes = [];
    for (const [freq, q, level, wobble] of [[150, 0.6, 1, 0]]) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), l = ctx.createGain();
      src.buffer = brown;
      src.loop = true;
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = q;
      l.gain.value = level;
      src.connect(f).connect(l).connect(g);
      if (wobble) {
        // the grinding: the higher band comes and goes quickly
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lfo.frequency.value = wobble;
        depth.gain.value = level * 0.8;
        lfo.connect(depth).connect(l.gain);
        lfo.start(t);
        nodes.push(lfo);
      }
      src.start(t, Math.random() * 2);
      nodes.push(src);
    }
    g.gain.setValueAtTime(0.0001, t);
    // Only a low, even murmur under the clatter. It once had a second band that came and went eleven
    // times a second (grinding): the user heard a helicopter in it and did not want it, at any level.
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.4);
    g.gain.setValueAtTime(0.16, t + Math.max(0.5, seconds - 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.4);
    place(g, 0, 0.15);
    const mine = { g, stop: () => nodes.forEach((n) => { try { n.stop(); } catch (e) {} }) };
    rumbling = mine;
    setTimeout(() => {
      mine.stop();
      if (rumbling === mine) rumbling = null;
    }, (seconds + 1) * 1000);
  }

  // the hall's air: very quiet, there only so that the silence is not dead
  function air0(on) {
    if (on && !bed) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = brown;
      src.loop = true;
      f.type = "lowpass";
      f.frequency.value = 420;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 2.5);
      src.connect(f).connect(g).connect(bus);
      src.start();
      bed = { src, g };
    } else if (!on && bed) {
      const old = bed;
      bed = null;
      old.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
      setTimeout(() => old.src.stop(), 2000);
    }
  }

  const chord = (notes, o = {}) => notes.forEach((f, k) => mallet(f, { delay: (o.delay || 0) + k * (o.gap === undefined ? 0.055 : o.gap), gain: o.gain || 0.1, decay: o.decay || 0.9, pan: (k - (notes.length - 1) / 2) * 0.18, wet: 0.45 }));

  return {
    start,
    get enabled() {
      return enabled;
    },
    setEnabled(next) {
      enabled = next;
      try {
        localStorage.setItem("gallery-sound", next ? "on" : "off");
      } catch (e) {}
      if (!ctx) return;
      out.gain.setTargetAtTime(next ? LEVEL : 0, ctx.currentTime, 0.04);
      if (next) mallet(note(8), { gain: 0.1 });
    },

    // walking in: air rising, and the scale opening upwards
    enter() {
      if (!ready()) return;
      air({ from: 260, to: 1500, q: 0.8, dur: 1.5, gain: 0.07, wet: 0.5 });
      chord([note(0), note(3), note(5), note(7), note(8)], { delay: 0.5, gap: 0.085, gain: 0.085, decay: 1.2 });
      air0(true);
    },
    leave() {
      if (!ctx) return;
      air0(false);
      if (!enabled) return;
      mallet(note(8), { gain: 0.08 });
      mallet(note(5), { gain: 0.08, delay: 0.11 });
      air({ from: 1200, to: 300, q: 0.8, dur: 0.9, gain: 0.05, wet: 0.5 });
    },

    // a key of the console (or of the row over the stage): the key going down, and that key's own two notes
    key(name) {
      if (!ready() || !gate("key", 60)) return;
      click();
      if (name === "theater") {
        mallet(220, { gain: 0.13, decay: 0.8 });
        mallet(261.63, { gain: 0.09, decay: 0.8, delay: 0.09 });
        return;
      }
      const k = KEYS[name] === undefined ? 5 : KEYS[name];
      mallet(note(k), { gain: 0.14 });
      mallet(note(k + 2), { gain: 0.085, delay: 0.075 });
    },

    // the museum starts to rebuild itself: what stood out of the towers draws back, stone moves for
    // `seconds`, and when everything stands the show is announced by a chord (which show: kind)
    rebuild(seconds, kind) {
      if (!ready()) return;
      const mine = ++token;
      air({ from: 2400, to: 500, q: 0.9, dur: 0.45, gain: 0.05, wet: 0.3 });
      rumble(seconds);
      setTimeout(() => {
        if (mine !== token || !ready()) return;
        if (kind === "theater") chord([220, 329.63, 493.88, 523.25], { gain: 0.07, gap: 0.09, decay: 1.6 });
        else if (kind === "all") chord([note(0), note(3), note(6), note(7), note(9)], { gain: 0.075, gap: 0.06, decay: 1.2 });
        else chord([note(5), note(7), note(8), note(10)], { gain: 0.085, gap: 0.05, decay: 1.1 });
        air({ from: 700, to: 2600, q: 0.9, dur: 0.5, gain: 0.035, wet: 0.3 }); // and what stands out of the towers comes out again
      }, Math.max(0, seconds - 0.25) * 1000);
    },
    // blocks are moving: called every frame while any is, it knocks at a steady pace, wood on stone,
    // like a ratchet. height: of one of the moving blocks just now (the taller, the higher the knock).
    clatter(height, pan, near) {
      if (!ready() || !gate("clatter", 78)) return;
      knock(note(Math.round(height / 1.8) - 5) * 2, 0.115 * (0.55 + 0.45 * near), pan, 0.1); // nearly dry: twelve reverb tails a second add up to a noise of their own
    },
    // one thing has come to rest. up: a flight of steps out (a knock); else a block sunk (a thump).
    block(up, height, pan, near) {
      if (!ready() || !gate("block", 42)) return;
      if (up) knock(note(Math.round(height / 1.8) - 5) * 2, 0.19 * near, pan);
      else thump(0.1 * near, pan);
    },
    // one of a field's towers has come up: the rank-th of `of`. Together they run up the scale.
    rise(rank, of, pan, near) {
      if (!ready()) return;
      mallet(note(3 + Math.round((rank * 9) / Math.max(1, of - 1))), { gain: 0.11 * (0.5 + 0.5 * near), pan, decay: 0.7 });
    },
    // a work turning into view on its wall
    flip(pan, near) {
      if (!ready() || !gate("flip", 48)) return;
      air({ from: 2600, q: 1.2, dur: 0.035, attack: 0.004, gain: 0.05 * near, pan, wet: 0.2 });
      const t = ctx.currentTime, mix = ctx.createGain();
      voice("sine", 1900, t, 0.028 * near, 0.002, 0.05, mix, 1500);
      place(mix, pan, 0.3);
    },

    // a footstep; `stair`: on a flight of steps
    step(stair, left) {
      if (!ready()) return;
      const pan = left ? -0.07 : 0.07, pitch = 0.94 + Math.random() * 0.12;
      air({ from: (stair ? 1500 : 950) * pitch, type: "lowpass", dur: 0.06, attack: 0.004, gain: 0.095, pan, brown: true, wet: 0.25 });
      const t = ctx.currentTime, mix = ctx.createGain();
      voice("sine", (stair ? 170 : 135) * pitch, t, 0.068, 0.003, 0.05, mix, 90);
      place(mix, pan, 0.15);
    },
    // being carried to a place or a work
    glide() {
      if (!ready() || !gate("glide", 200)) return;
      air({ from: 500, to: 1700, q: 0.9, dur: 0.6, gain: 0.04, wet: 0.35 });
    },
    // a jump to somewhere out of reach, under the white dip
    jump() {
      if (!ready() || !gate("jump", 150)) return;
      const t = ctx.currentTime, mix = ctx.createGain();
      voice("sine", 420, t, 0.07, 0.01, 0.16, mix, 980);
      voice("sine", 980, t + 0.2, 0.05, 0.01, 0.18, mix, 520);
      place(mix, 0, 0.4);
      air({ from: 900, to: 3000, q: 1, dur: 0.28, gain: 0.03 });
    },
    // standing before a work: its card comes up
    arrive() {
      if (!ready() || !gate("arrive", 350)) return;
      mallet(note(8), { gain: 0.016, decay: 0.5 });
      mallet(note(10), { gain: 0.013, decay: 0.6, delay: 0.08 });
    },
    // the pointer comes onto something that can be chosen
    hover() {
      if (!ready() || !gate("hover", 90)) return;
      const t = ctx.currentTime, mix = ctx.createGain();
      voice("sine", 1760, t, 0.014, 0.002, 0.03, mix);
      place(mix, 0, 0.15);
    },
    // a small control: previous, next
    tick() {
      if (!ready()) return;
      click(0.6);
      mallet(note(10), { gain: 0.04, decay: 0.3 });
    },

    // in or out of the theater: inside, the hall is heard through its walls
    theater(inside) {
      if (!ctx) return;
      muffle.frequency.setTargetAtTime(inside ? 900 : 18000, ctx.currentTime, 0.25);
      if (ready() && inside) mallet(110, { gain: 0.09, decay: 1.4, wet: 0.6 });
    },
    // a film starts on the screen, or stops
    film(on) {
      if (!ready()) return;
      click(0.9);
      if (on) chord([220, 329.63, 440], { gain: 0.06, gap: 0.07, decay: 1.4, delay: 0.05 });
      else mallet(note(3), { gain: 0.05, decay: 0.4 });
    },
  };
}
