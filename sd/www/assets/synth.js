// Instrument voices built live with the Web Audio API (no sound files).
// KN_SYNTH.note(name, ctx, dest, freq, t, vol) starts a note and returns { stop(t) };
// plucked and struck voices ring out on their own, and stop() only damps them.
// KN_SYNTH.drum(name, ctx, dest, t, vol) plays one hit of a drum kit.
window.KN_SYNTH = (() => {
  const noiseBufs = new WeakMap();
  function noise(ctx, t) {
    let b = noiseBufs.get(ctx);
    if (!b) {
      b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      noiseBufs.set(ctx, b);
    }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
    s.loopStart = 0; s.start(t, Math.random() * 1.5);
    return s;
  }
  function osc(ctx, type, f, t) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); return o; }
  function gain(ctx, v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function filt(ctx, type, f, q, g) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; if (g != null) b.gain.value = g; return b; }
  function chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
  // Vibrato in cents, fading in after `delay` so notes start steady like a real player.
  function vibrato(ctx, oscs, t, rate, cents, delay) {
    const l = osc(ctx, 'sine', rate, t), g = gain(ctx, 0);
    g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(cents, t + delay + 0.4);
    l.connect(g); oscs.forEach((o) => g.connect(o.detune));
    return l;
  }
  // A held note: `amp` rises over `attack` to `level`, and stop() fades it over `rel`.
  function held(ctx, amp, t, attack, level, rel, srcs) {
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(level, t + attack);
    let done = false;
    return {
      stop(at) {
        if (done) return; done = true;
        at = Math.max(at, t + attack * 0.6);
        if (amp.gain.cancelAndHoldAtTime) amp.gain.cancelAndHoldAtTime(at);
        else { amp.gain.cancelScheduledValues(at); amp.gain.setValueAtTime(level, at); }
        amp.gain.setTargetAtTime(0, at, rel / 4);
        srcs.forEach((s) => s.stop(at + rel + 0.1));
      },
    };
  }

  const V = {};

  // Flute: almost a pure tone with a little second harmonic, a breathy hiss that follows the
  // note, a soft "chiff" as the air starts, and gentle vibrato that comes in after a moment.
  V.flute = (ctx, out, f, t, vol) => {
    const amp = gain(ctx, 0), lp = filt(ctx, 'lowpass', Math.min(f * 7, 9000), 0.5);
    chain(lp, amp, out);
    const oscs = [[1, 1], [2, 0.3], [3, 0.09], [4, 0.03]].map(([k, a]) => {
      const o = osc(ctx, 'sine', f * k, t);
      o.detune.setValueAtTime(-25, t); o.detune.linearRampToValueAtTime(0, t + 0.07);
      chain(o, gain(ctx, a), lp); return o;
    });
    const vib = vibrato(ctx, oscs, t, 5.2, 14, 0.25);
    const trem = gain(ctx, 0); trem.gain.setValueAtTime(0, t + 0.25); trem.gain.linearRampToValueAtTime(0.02, t + 0.65);
    vib.connect(trem); trem.connect(amp.gain);
    const n = noise(ctx, t);
    chain(n, filt(ctx, 'bandpass', f * 2, 2.5), gain(ctx, 0.12), amp);
    chain(n, filt(ctx, 'highpass', 2500), gain(ctx, 0.025), amp);
    const chiff = gain(ctx, 0); chiff.gain.setValueAtTime(0.0001, t); chiff.gain.linearRampToValueAtTime(0.35, t + 0.012); chiff.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    chain(n, filt(ctx, 'bandpass', f * 3, 1.5), chiff, amp);
    return held(ctx, amp, t, 0.07, vol * 0.27, 0.12, [...oscs, vib, n]);
  };

  // Violin and cello: two slightly detuned sawtooths (the bowed string) through resonances
  // like the wooden body, with a scratchy bow noise and singing vibrato.
  function bowed(ctx, out, f, t, vol, low) {
    const amp = gain(ctx, 0);
    const hp = filt(ctx, 'highpass', low ? 60 : 190, 0.7), p1 = filt(ctx, 'peaking', low ? 220 : 290, 1.2, 6),
      p2 = filt(ctx, 'peaking', low ? 1300 : 2800, 1.4, 8), lp = filt(ctx, 'lowpass', low ? 3600 : 6500, 0.7);
    chain(hp, p1, p2, lp, amp, out);
    const oscs = [-4, 4].map((c) => { const o = osc(ctx, 'sawtooth', f, t); o.detune.value = c; chain(o, gain(ctx, 0.5), hp); return o; });
    const vib = vibrato(ctx, oscs, t, low ? 5.2 : 5.8, low ? 14 : 18, 0.3);
    const n = noise(ctx, t); chain(n, filt(ctx, 'bandpass', low ? 1800 : 3200, 1), gain(ctx, 0.05), amp);
    return held(ctx, amp, t, low ? 0.16 : 0.12, vol * 0.3, 0.2, [...oscs, vib, n]);
  }
  V.violin = (ctx, out, f, t, vol) => bowed(ctx, out, f, t, vol, false);
  V.cello = (ctx, out, f, t, vol) => bowed(ctx, out, f, t, vol, true);

  // Clarinet: a reed in a cylinder gives mostly odd harmonics, so a soft square wave.
  V.clarinet = (ctx, out, f, t, vol) => {
    const amp = gain(ctx, 0), lp = filt(ctx, 'lowpass', Math.min(f * 5, 5000), 0.8);
    chain(lp, filt(ctx, 'peaking', 1500, 1, 3), amp, out);
    const sq = osc(ctx, 'square', f, t), si = osc(ctx, 'sine', f, t);
    chain(sq, gain(ctx, 0.35), lp); chain(si, gain(ctx, 0.5), lp);
    const vib = vibrato(ctx, [sq, si], t, 5, 5, 0.4);
    const n = noise(ctx, t); chain(n, filt(ctx, 'bandpass', f * 3, 3), gain(ctx, 0.05), amp);
    return held(ctx, amp, t, 0.05, vol * 0.3, 0.1, [sq, si, vib, n]);
  };

  // Saxophone: a reed in a cone, so all harmonics, bright and a bit breathy.
  V.saxophone = (ctx, out, f, t, vol) => {
    const amp = gain(ctx, 0), lp = filt(ctx, 'lowpass', f * 2, 1.5);
    lp.frequency.setValueAtTime(f * 2, t); lp.frequency.linearRampToValueAtTime(Math.min(f * 9, 6000), t + 0.07);
    chain(lp, filt(ctx, 'peaking', 1100, 1.2, 7), filt(ctx, 'peaking', 2600, 2, 4), amp, out);
    const o = osc(ctx, 'sawtooth', f, t), o2 = osc(ctx, 'sawtooth', f, t); o2.detune.value = 6;
    chain(o, gain(ctx, 0.35), lp); chain(o2, gain(ctx, 0.25), lp);
    const vib = vibrato(ctx, [o, o2], t, 5.2, 16, 0.3);
    const n = noise(ctx, t); chain(n, filt(ctx, 'bandpass', 1800, 1), gain(ctx, 0.05), amp);
    return held(ctx, amp, t, 0.05, vol * 0.72, 0.1, [o, o2, vib, n]);
  };

  // Brass: buzzing lips. The tone starts dark and quickly opens up bright (the "blat"),
  // and the pitch scoops up into the note.
  function brass(ctx, out, f, t, vol, big) {
    const amp = gain(ctx, 0), lp = filt(ctx, 'lowpass', f, 2);
    const top = Math.min(f * (big ? 5 : 9), big ? 1800 : 7000);
    lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(top, t + (big ? 0.1 : 0.05));
    lp.frequency.setTargetAtTime(top * 0.75, t + 0.12, 0.15);
    chain(lp, filt(ctx, 'peaking', big ? 350 : 1250, 1, 6), amp, out);
    const o = osc(ctx, 'sawtooth', f, t);
    o.detune.setValueAtTime(-45, t); o.detune.linearRampToValueAtTime(0, t + 0.05);
    chain(o, gain(ctx, 0.6), lp);
    const vib = vibrato(ctx, [o], t, 5.5, big ? 4 : 8, 0.4);
    return held(ctx, amp, t, big ? 0.07 : 0.03, vol * (big ? 0.56 : 0.52), big ? 0.15 : 0.08, [o, vib]);
  }
  V.trumpet = (ctx, out, f, t, vol) => brass(ctx, out, f, t, vol, false);
  V.tuba = (ctx, out, f, t, vol) => brass(ctx, out, f, t, vol, true);

  // Piano: a hammer hits strings. Each harmonic dies away, the high ones fastest, and a
  // piano string's harmonics sit a little sharp. Two strings per note, a hair apart.
  V.piano = (ctx, out, f, t, vol) => {
    const amp = gain(ctx, vol * 0.24); amp.connect(out);
    const srcs = [], len = 2.6 * Math.sqrt(262 / f);
    for (let n = 1; n <= 9; n++) {
      const fn = f * n * Math.sqrt(1 + 0.0004 * n * n);
      if (fn > 12000) break;
      const g = gain(ctx, 0), a = 0.9 / Math.pow(n, 1.3), tau = len / (1 + n * 0.7);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, tau);
      g.connect(amp);
      for (const c of [-1.5, 1.5]) { const o = osc(ctx, 'sine', fn, t); o.detune.value = c; o.connect(g); srcs.push(o); }
    }
    const n = noise(ctx, t), hg = gain(ctx, 0);
    hg.gain.setValueAtTime(0.25, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    chain(n, filt(ctx, 'lowpass', 2500), hg, amp);
    srcs.push(n); srcs.forEach((s) => s.stop(t + len * 3));
    return { stop(at) { at = Math.max(at, t + 0.05); amp.gain.setTargetAtTime(0, at, 0.08); srcs.forEach((s) => s.stop(at + 0.6)); } };
  };

  // Guitar and harp: a plucked string, made with the Karplus-Strong method (a burst of noise
  // fed round a short loop that softens it each time, just like a real string settling).
  const ksCache = new Map();
  function ksBuffer(ctx, f, kind) {
    const key = kind + f.toFixed(2) + ctx.sampleRate;
    if (ksCache.has(key)) return ksCache.get(key);
    const sr = ctx.sampleRate, N = Math.max(2, Math.round(sr / f - 0.5)), harp = kind === 'harp';
    const len = Math.floor(sr * (harp ? 3.5 : 2.6)), buf = ctx.createBuffer(1, len, sr), y = buf.getChannelData(0);
    const ex = new Float32Array(N);
    for (let i = 0; i < N; i++) ex[i] = Math.random() * 2 - 1;
    // Soften the pluck (a finger or nylon is softer than a pick), and for the harp pluck near the middle.
    for (let pass = 0; pass < (harp ? 1 : 2); pass++) for (let i = 1; i < N; i++) ex[i] = 0.5 * (ex[i] + ex[i - 1]);
    if (harp) { const h = N >> 1; const c = ex.slice(); for (let i = 0; i < N; i++) ex[i] = c[i] - 0.6 * c[(i + h) % N]; }
    let mean = 0; for (let i = 0; i < N; i++) mean += ex[i]; mean /= N;
    for (let i = 0; i < N; i++) y[i] = ex[i] - mean;
    const decay = harp ? 0.9985 : 0.996 + Math.min(0.0025, 60 / f / 1000);
    for (let i = N; i < len; i++) y[i] = decay * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
    let peak = 0; for (let i = 0; i < Math.min(len, N * 8); i++) peak = Math.max(peak, Math.abs(y[i]));
    if (peak) for (let i = 0; i < len; i++) y[i] /= peak;
    const r = { buf, rate: f * (N + 0.5) / sr };
    ksCache.set(key, r);
    return r;
  }
  function plucked(ctx, out, f, t, vol, kind) {
    const { buf, rate } = ksBuffer(ctx, f, kind);
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const amp = gain(ctx, vol * (kind === 'harp' ? 1 : 0.8));
    if (kind === 'harp') chain(s, filt(ctx, 'lowpass', 6000, 0.5), amp, out);
    else chain(s, filt(ctx, 'peaking', 110, 1, 5), filt(ctx, 'peaking', 230, 1.5, 4), filt(ctx, 'lowpass', 4000, 0.5), amp, out);
    s.start(t);
    return { stop() {} };
  }
  V.guitar = (ctx, out, f, t, vol) => plucked(ctx, out, f, t, vol, 'guitar');
  V.harp = (ctx, out, f, t, vol) => plucked(ctx, out, f, t, vol, 'harp');

  // Balafon: wooden bars over gourds. A knock from the mallet, a quickly fading wooden tone,
  // and the buzz of the thin film over a hole in each gourd.
  V.balafon = (ctx, out, f, t, vol) => {
    const amp = gain(ctx, vol * 0.55); amp.connect(out);
    const srcs = [];
    for (const [k, a, tau] of [[1, 1, 0.28], [3.9, 0.3, 0.06], [9.2, 0.12, 0.025]]) {
      const o = osc(ctx, 'sine', f * k, t), g = gain(ctx, 0);
      g.gain.setValueAtTime(a, t); g.gain.setTargetAtTime(0, t + 0.002, tau);
      chain(o, g, amp); srcs.push(o);
    }
    const bz = osc(ctx, 'sawtooth', f, t), bg = gain(ctx, 0);
    bg.gain.setValueAtTime(0.12, t + 0.01); bg.gain.setTargetAtTime(0, t + 0.01, 0.12);
    chain(bz, filt(ctx, 'bandpass', 900, 1.5), bg, amp); srcs.push(bz);
    const n = noise(ctx, t), kg = gain(ctx, 0);
    kg.gain.setValueAtTime(0.5, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    chain(n, filt(ctx, 'bandpass', 1800, 1.2), kg, amp); srcs.push(n);
    srcs.forEach((s) => s.stop(t + 1.5));
    return { stop() {} };
  };

  function note(name, ctx, dest, f, t, vol = 1) { return V[name](ctx, dest, f, t, vol); }

  // Drum kit. Cymbals use six square waves at clashing pitches, the way classic drum
  // machines make a metallic shimmer.
  function metal(ctx, t) { return [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => { const o = osc(ctx, 'square', f, t); return o; }); }
  function drum(name, ctx, dest, t, vol = 1) {
    const out = gain(ctx, vol); out.connect(dest);
    const stopAll = (srcs, at) => srcs.forEach((s) => s.stop(at));
    if (name === 'kick') {
      const o = osc(ctx, 'sine', 150, t), g = gain(ctx, 0);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      chain(o, g, out); stopAll([o], t + 0.4);
    } else if (name === 'snare') {
      const n = noise(ctx, t), g = gain(ctx, 0), o = osc(ctx, 'triangle', 190, t), og = gain(ctx, 0);
      g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      chain(n, filt(ctx, 'highpass', 1200), g, out); chain(o, og, out); stopAll([n, o], t + 0.3);
    } else if (name === 'hihat' || name === 'crash') {
      const long = name === 'crash' ? 1.6 : 0.06, ms = metal(ctx, t), g = gain(ctx, 0), bp = filt(ctx, 'bandpass', 10000, 0.8), hp = filt(ctx, 'highpass', 7000);
      ms.forEach((o) => o.connect(bp));
      g.gain.setValueAtTime(name === 'crash' ? 0.2 : 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + long);
      chain(bp, hp, g, out);
      const n = noise(ctx, t), ng = gain(ctx, 0);
      ng.gain.setValueAtTime(name === 'crash' ? 0.15 : 0.12, t); ng.gain.exponentialRampToValueAtTime(0.001, t + long * 0.8);
      chain(n, filt(ctx, 'highpass', 6000), ng, out);
      stopAll([...ms, n], t + long + 0.1);
    } else { // toms
      const f = { tom1: 220, tom2: 165, floor: 110 }[name] || 165;
      const o = osc(ctx, 'sine', f * 1.3, t), g = gain(ctx, 0);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      const n = noise(ctx, t), ng = gain(ctx, 0);
      ng.gain.setValueAtTime(0.15, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      chain(o, g, out); chain(n, filt(ctx, 'lowpass', 3000), ng, out); stopAll([o, n], t + 0.6);
    }
  }

  return { note, drum, voices: Object.keys(V) };
})();
