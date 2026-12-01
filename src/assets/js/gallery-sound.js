// The gallery's sounds. Nothing is recorded: every sound is made here, when it is needed, with the
// Web Audio API, so there are no files to load.
//
// The manner: short, tuned, soft-edged sounds, as in a well-made game's menus, and under them a
// machine: the museum rebuilds itself by clockwork. Mallets (a sine with a quick bright partial, like
// a glockenspiel or a music box) for anything one chooses or that arrives; a spring being wound, a
// ratchet and its cogs, latches and drawers for the blocks, steps and works (the user asked for
// these in place of plain wooden knocks); filtered noise for air, stone and footsteps. Everything
// tuned is on one pentatonic scale (C D E G A), so whatever happens together is in tune, and the
// things that happen in a row (a field's towers coming up one by one) make a rising run.
//
// createSound() returns the calls the gallery makes; each is safe to call at any time, and does
// nothing until start() has run inside a click or a key press (browsers allow sound only then), or
// while the sound is switched off.

export function createSound() {
  let ctx = null, bus = null, send = null, muffle = null, out = null, white = null, brown = null, grain = null;
  let bed = null, drag = null, rumbling = null, token = 0, gearAt = 0, tooth = 0;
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
    // Friction, for scrape(): noise whose strength wanders quickly and unevenly (a surface that is
    // not smooth), never falling silent. (A first version was separate short bursts 7 to 23 ms
    // apart through low, narrow filters: a train of low pulses, which the user heard as a fart.)
    {
      const sr = ctx.sampleRate, n = Math.floor(sr * 1.6);
      grain = ctx.createBuffer(1, n, sr);
      const data = grain.getChannelData(0);
      let slow = 0, peak = 0;
      const env = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        slow += (Math.random() * 2 - 1 - slow) * 0.012; // wanders at up to some 90 times a second
        env[i] = Math.abs(slow);
        if (env[i] > peak) peak = env[i];
      }
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * (env[i] / peak));
    }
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
    const t = (o.at || ctx.currentTime) + (o.delay || 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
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

  // Something solid dragged along something solid: the friction buffer through a few filters that
  // stay where they are (the notes a wooden box gives when rubbed; a filter that sweeps is what
  // makes noise sound like wind), so that only its strength changes as the thing moves and stops.
  // o: dur, gain, pan, wet, pitch (of the box).
  function scrape(o) {
    const t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain(), pitch = o.pitch || 1;
    src.buffer = grain;
    src.loop = true;
    for (const [freq, q, level] of [[430, 2.5, 1], [890, 3, 0.8], [1650, 3, 0.45], [2700, 2, 0.2]]) {
      const f = ctx.createBiquadFilter(), l = ctx.createGain();
      f.type = "bandpass";
      f.frequency.value = freq * pitch;
      f.Q.value = q;
      l.gain.value = level;
      src.connect(f).connect(l).connect(g);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + o.dur * 0.3);
    g.gain.setValueAtTime(o.gain, t + o.dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    place(g, o.pan, o.wet === undefined ? 0.12 : o.wet);
    src.start(t, Math.random() * 1.2);
    src.stop(t + o.dur + 0.05);
  }

  // a key going down: a tick and a small thud under it, and the key's spring letting it up again
  function click(gain = 1, pan = 0) {
    const t = ctx.currentTime, mix = ctx.createGain();
    voice("sine", 210, t, 0.1 * gain, 0.002, 0.05, mix, 130);
    place(mix, pan, 0.1);
    air({ from: 3200, q: 1.4, dur: 0.02, attack: 0.002, gain: 0.09 * gain, pan, wet: 0.1 });
    pawl(t + 0.07, 0.035 * gain, pan, 1.25);
  }

  // The clockwork. A pawl falling on a tooth of a ratchet: a very short bright click and a little
  // ring of steel (two partials that are not in tune with each other). t: when, in the context's time.
  function pawl(t, gain, pan, pitch = 1, wet = 0.08) {
    const mix = ctx.createGain();
    voice("sine", 2350 * pitch, t, gain * 0.5, 0.001, 0.028, mix);
    voice("sine", 3710 * pitch, t, gain * 0.28, 0.001, 0.016, mix);
    voice("triangle", 760 * pitch, t, gain * 0.55, 0.001, 0.02, mix, 560 * pitch);
    place(mix, pan, wet);
    air({ at: t, from: 4600 * pitch, q: 1.6, dur: 0.014, attack: 0.001, gain: gain * 0.9, pan, wet });
  }
  // a larger wheel's tooth meeting the next: lower, with more body; also a latch falling shut
  function cog(t, gain, pan, pitch = 1, wet = 0.12) {
    const mix = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 3400;
    voice("triangle", 330 * pitch, t, gain, 0.0015, 0.06, f, 230 * pitch);
    voice("sine", 811 * pitch, t, gain * 0.4, 0.001, 0.05, f);
    voice("sine", 1290 * pitch, t, gain * 0.22, 0.001, 0.03, f);
    f.connect(mix);
    place(mix, pan, wet);
    air({ at: t, from: 1700 * pitch, q: 1.1, dur: 0.02, attack: 0.001, gain: gain * 0.5, pan, wet });
  }
  // One beat of a clock's escapement, as heard with a pocket watch at the ear: not one click but
  // two, a few thousandths of a second apart (the pallet unlocks, then the tooth drops on it), and
  // the case ringing briefly after. tock: the other pallet, lower and a little duller.
  function beat(t, gain, pan, tock, wet = 0.12, pitch = 1) {
    const mix = ctx.createGain(), k = (tock ? 0.76 : 1) * pitch;
    air({ at: t, from: 5200 * k, q: 3.5, dur: 0.006, attack: 0.0008, gain: gain * 0.45, pan, wet: 0 });
    air({ at: t + 0.009, from: 3600 * k, q: 3, dur: 0.012, attack: 0.0008, gain, pan, wet });
    voice("sine", 1960 * k, t + 0.009, gain * 0.42, 0.001, 0.05, mix);
    voice("sine", 2870 * k, t + 0.009, gain * 0.2, 0.001, 0.03, mix);
    voice("triangle", 820 * k, t + 0.009, gain * 0.5, 0.001, 0.035, mix, 700 * k);
    place(mix, pan, wet);
  }
  // a spring being wound with a key: turns of the wrist, each a quick run of ratchet clicks that
  // climbs, each turn a little higher and tighter than the last
  function wind(turns = 2, gain = 0.07) {
    let t = ctx.currentTime + 0.01;
    for (let k = 0; k < turns; k++) {
      for (let i = 0; i < 6; i++) {
        pawl(t, gain * (0.6 + 0.08 * i), -0.1 + 0.2 * k, 0.78 + 0.16 * k + 0.035 * i, 0.15);
        t += 0.05 - 0.002 * i;
      }
      t += 0.11;
    }
    // the spring taking the strain: a faint tone that climbs with the winding
    const mix = ctx.createGain();
    voice("triangle", 196, ctx.currentTime, gain * 0.22, 0.12, t - ctx.currentTime, mix, 330);
    place(mix, 0, 0.3);
    return t - ctx.currentTime;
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
      // (a spring being wound, wind(), was tried here: the user did not want it after the key)
      air({ from: 2400, to: 500, q: 0.9, dur: 0.45, gain: 0.05, wet: 0.3 });
      rumble(seconds);
      setTimeout(() => {
        if (mine !== token || !ready()) return;
        cog(ctx.currentTime, 0.16, 0, 0.8, 0.3); // the last latch falls
        pawl(ctx.currentTime + 0.05, 0.05, 0.1, 1.1, 0.3);
        if (kind === "theater") chord([220, 329.63, 493.88, 523.25], { gain: 0.07, gap: 0.09, decay: 1.6 });
        else if (kind === "all") chord([note(0), note(3), note(6), note(7), note(9)], { gain: 0.075, gap: 0.06, decay: 1.2 });
        else chord([note(5), note(7), note(8), note(10)], { gain: 0.085, gap: 0.05, decay: 1.1 });
        air({ from: 700, to: 2600, q: 0.9, dur: 0.5, gain: 0.035, wet: 0.3 }); // and what stands out of the towers comes out again
      }, Math.max(0, seconds - 0.25) * 1000);
    },
    // Blocks are moving: called every frame while any is, it keeps a movement running, the works of
    // a clock rather than its tick: eight beats a second in fours, the first of each four a wheel's
    // tooth coming round (lower, with body), the other three light escapement clicks of unequal
    // weight, the pairs a little uneven. (Before this: wooden knocks thirteen a second; a ratchet at
    // fifteen, "too fast, not like clockwork"; a bare tick-tock at four, "too much like ticking,
    // odd". This is between the last two.) Laid down ahead of time on the context's own clock, so
    // the pace does not depend on the frame rate. height: of one of the moving blocks just now (the
    // taller, the higher the click, so the run is not all one note).
    clatter(height, pan, near) {
      if (!ready()) return;
      const now = ctx.currentTime;
      if (gearAt < now - 0.3) {
        gearAt = now + 0.01;
        tooth = 0;
      }
      const level = 0.55 + 0.45 * near, pitch = 0.9 + 0.028 * Math.max(0, Math.min(8, height / 1.8));
      while (gearAt < now + 0.1) {
        const k = tooth % 4;
        if (k === 0) cog(gearAt, 0.056 * level, pan * 0.5, pitch, 0.1);
        beat(gearAt, [0.04, 0.029, 0.046, 0.024][k] * level, pan * 0.7, k % 2 === 1, 0.08, pitch);
        gearAt += k % 2 ? 0.112 : 0.138;
        tooth++;
      }
    },
    // one thing has come to rest. up: a flight of steps home in its stop (a latch); else a block sunk (a thump).
    block(up, height, pan, near) {
      if (!ready() || !gate("block", 42)) return;
      if (up) cog(ctx.currentTime, 0.15 * near, pan, 1.15, 0.3);
      else thump(0.1 * near, pan);
    },
    // a flight of steps slides out of its block, as a drawer does on wooden runners: `seconds` of
    // dry rubbing that rises a little, with the runners' small rattle (block(true) is its stop)
    drawer(seconds, pan, near) {
      if (!ready() || !gate("drawer", 60)) return;
      const dur = Math.max(0.2, Math.min(0.9, seconds));
      air({ from: 210, to: 520, q: 0.9, dur, attack: dur * 0.25, gain: 0.34 * near, pan, wet: 0.18 });
      scrape({ dur, pitch: 1.1, gain: 0.32 * near, pan, wet: 0.15 });
      const t = ctx.currentTime;
      for (let i = 1; i < 4; i++) pawl(t + (dur * i) / 4.4, 0.02 * near, pan, 0.7, 0.1);
    },
    // Blocks are moving: called every frame with how much is moving (0 to 1; 0 when all is still).
    // One steady rubbing that lasts exactly as long as the movement: the same two layers as slide()
    // (rough noise in fixed wooden notes, and low filtered noise), not swept. slide() alone left
    // gaps: it sounds once as a block sets off, at most one in 170 ms and for 1.1 s at most, so the
    // user saw things moving with no rubbing to be heard.
    moving(amount, pan) {
      if (!ctx) return;
      const now = ctx.currentTime;
      if (!drag) {
        if (!enabled || amount <= 0) return;
        const g = ctx.createGain(), rough = ctx.createBufferSource(), low = ctx.createBufferSource(), lf = ctx.createBiquadFilter(), ll = ctx.createGain();
        g.gain.value = 0.0001;
        rough.buffer = grain;
        rough.loop = true;
        for (const [freq, q, level] of [[430, 2.5, 1], [890, 3, 0.8], [1650, 3, 0.45], [2700, 2, 0.2]]) {
          const f = ctx.createBiquadFilter(), l = ctx.createGain();
          f.type = "bandpass";
          f.frequency.value = freq;
          f.Q.value = q;
          l.gain.value = level;
          rough.connect(f).connect(l).connect(g);
        }
        low.buffer = white;
        low.loop = true;
        lf.type = "bandpass";
        lf.frequency.value = 300;
        lf.Q.value = 0.9;
        ll.gain.value = 1;
        low.connect(lf).connect(ll).connect(g);
        const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (p) g.connect(p);
        (p || g).connect(bus);
        const w = ctx.createGain();
        w.gain.value = 0.12;
        (p || g).connect(w).connect(send);
        rough.start(now, Math.random());
        low.start(now, Math.random());
        drag = { g, p, still: 0, stop: () => [rough, low].forEach((n) => { try { n.stop(); } catch (e) {} }) };
      }
      drag.g.gain.setTargetAtTime(enabled ? Math.max(0.0001, amount * 0.085) : 0.0001, now, amount > 0 ? 0.07 : 0.12);
      if (drag.p) drag.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.1);
      if (amount > 0) drag.still = 0;
      else if (!drag.still) drag.still = now;
      else if (now - drag.still > 1.5) {
        drag.stop();
        drag = null;
      }
    },
    // a block sets off, up or down its shaft: the same dry rubbing as the drawer, rising for one
    // that rises and falling for one that sinks, without the rattle. Many set off together, so at
    // most one in 170 ms is heard: more and they run into one hiss.
    slide(seconds, pan, near, down) {
      if (!ready() || !gate("slide", 170)) return;
      const dur = Math.max(0.3, Math.min(1.1, seconds)), k = 0.9 + Math.random() * 0.25;
      // Two layers. The sweep of filtered noise the user called "like a drawer" and had made lower
      // and louder, but then found too much like a draught; and under it scrape(), rough noise in
      // fixed wooden notes, to give it a body. (Friction alone, as low pulses, was a failure.)
      const lo = 190 * k, hi = 470 * k;
      air({ from: down ? hi : lo, to: down ? lo : hi, q: 0.9, dur, attack: dur * 0.3, gain: 0.115 * near, pan, wet: 0.15 });
      scrape({ dur, pitch: k, gain: 0.115 * near, pan });
    },
    // one of a field's towers has come up: the rank-th of `of`. Together they run up the scale.
    rise(rank, of, pan, near) {
      if (!ready()) return;
      mallet(note(3 + Math.round((rank * 9) / Math.max(1, of - 1))), { gain: 0.11 * (0.5 + 0.5 * near), pan, decay: 0.7 });
    },
    // a work turning into view on its wall
    flip(pan, near) {
      if (!ready() || !gate("flip", 48)) return;
      // it swings round on its pivot and its catch drops in: a short brush of air, two small clicks
      air({ from: 2600, q: 1.2, dur: 0.035, attack: 0.004, gain: 0.035 * near, pan, wet: 0.2 });
      const t = ctx.currentTime;
      pawl(t + 0.03, 0.04 * near, pan, 0.85, 0.25);
      pawl(t + 0.075, 0.028 * near, pan, 1.2, 0.25);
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
