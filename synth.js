/* Air Strings sound engine. Every sound is synthesised here; there are no samples.
   Works with a live AudioContext and with an OfflineAudioContext, so an export sounds like the live take. */
const Synth = (() => {
  // base: MIDI note of the lowest string in C. eq: [type, Hz, Q, dB]. Knobs are 0..1 defaults.
  const INST = [
    {id:'strat', name:'Stratocaster', maker:'Fender', fam:'Electric guitar', color:'#ff5a4a', base:48, kind:'pluck', p:{t60:5, damp:.30, soft:.25, pick:.13, pickup:.18}, eq:[['highpass',85,.7,0],['peaking',380,1,-3],['peaking',2900,1.1,6],['lowpass',6200,.7,0]], tone:.75, drive:.16, room:.3, echo:.12, sustain:.75, mod:'', gain:1},
    {id:'lespaul', name:'Les Paul Standard', maker:'Gibson', fam:'Electric guitar', color:'#ffb347', base:48, kind:'pluck', p:{t60:8, damp:.36, soft:.4, pick:.2, pickup:.27}, eq:[['highpass',90,.7,0],['peaking',500,.8,3],['peaking',2100,1,4],['lowpass',4300,.8,0]], tone:.7, drive:.68, room:.28, echo:.22, sustain:.9, mod:'', gain:0.75},
    {id:'d28', name:'D-28 Dreadnought', maker:'Martin', fam:'Acoustic guitar', color:'#f2c98a', base:48, kind:'pluck', p:{t60:4.2, damp:.24, soft:.12, pick:.17}, eq:[['highpass',75,.7,0],['peaking',105,2.2,4],['peaking',205,2,3],['peaking',750,1,-3],['highshelf',5200,.7,3]], tone:.9, drive:0, room:.26, echo:0, sustain:.8, mod:'', gain:2.00},
    {id:'ric', name:'360/12 Twelve-string', maker:'Rickenbacker', fam:'Electric guitar', color:'#ff7d6e', base:48, kind:'twelve', p:{t60:4.5, damp:.22, soft:.12, pick:.1, pickup:.12}, eq:[['highpass',130,.7,0],['peaking',3400,1,6],['lowpass',8500,.7,0]], tone:.9, drive:.1, room:.3, echo:.08, sustain:.75, mod:'chorus', gain:1},
    {id:'pbass', name:'Precision Bass', maker:'Fender', fam:'Bass guitar', color:'#9fd0ff', base:36, kind:'pluck', p:{t60:5, damp:.48, soft:.6, pick:.2, pickup:.28}, eq:[['highpass',35,.7,0],['peaking',90,1,3],['peaking',750,1,3],['lowpass',3000,.7,0]], tone:.65, drive:.18, room:.06, echo:0, sustain:.75, mod:'', gain:0.84},
    {id:'strad', name:'Stradivari violin', maker:'Cremona', fam:'Bowed', color:'#ff9a5c', base:60, kind:'bow', p:{len:2.6, att:.075, formants:[[290,60,1],[470,90,1.2],[950,260,.9],[2700,900,1.1]]}, eq:[['highpass',190,.7,0],['highshelf',6500,.7,-4]], tone:.85, drive:0, room:.5, echo:0, sustain:.8, mod:'', gain:1.41},
    {id:'cello', name:'Montagnana cello', maker:'Venice', fam:'Bowed', color:'#e07b52', base:36, kind:'bow', p:{len:3, att:.1, formants:[[110,35,1.1],[220,60,1.1],[430,140,.9],[1500,700,.6]]}, eq:[['highpass',55,.7,0],['highshelf',4500,.7,-5]], tone:.8, drive:0, room:.48, echo:0, sustain:.85, mod:'', gain:1.41},
    {id:'harp', name:'Concert grand harp', maker:'Lyon & Healy', fam:'Harp', color:'#ffe08a', base:48, kind:'pluck', p:{t60:5.5, damp:.34, soft:.62, pick:.42}, eq:[['highpass',60,.7,0],['peaking',260,1,3],['peaking',2400,1,-2]], tone:.85, drive:0, room:.55, echo:0, sustain:1, mod:'', gain:1.58},
    {id:'sitar', name:'Ravi Shankar-style sitar', maker:'Kolkata', fam:'Sitar', color:'#ffc24d', base:48, kind:'sitar', p:{t60:6, damp:.16, soft:.08, pick:.08}, eq:[['highpass',120,.7,0],['peaking',1300,1,3],['peaking',3300,1.4,5]], tone:.9, drive:0, room:.32, echo:.06, sustain:.9, mod:'', gain:1.19},
    {id:'steinway', name:'Model D grand', maker:'Steinway', fam:'Piano', color:'#f4f1ea', base:48, kind:'piano', p:{}, eq:[['highpass',40,.7,0],['highshelf',4500,.7,2]], tone:.95, drive:0, room:.3, echo:0, sustain:.8, mod:'', gain:1.68},
    {id:'rhodes', name:'Rhodes Mark I', maker:'Fender', fam:'Electric piano', color:'#c6b3ff', base:48, kind:'rhodes', p:{}, eq:[['highpass',50,.7,0],['peaking',250,1,2]], tone:.8, drive:.12, room:.24, echo:0, sustain:.8, mod:'pan', gain:0.75},
    {id:'b3', name:'B-3 with rotary', maker:'Hammond', fam:'Organ', color:'#d98e62', base:48, kind:'organ', p:{}, eq:[['highpass',50,.7,0],['lowpass',6500,.7,0]], tone:.8, drive:.25, room:.25, echo:0, sustain:.7, mod:'rotary', gain:0.75},
    {id:'mini', name:'Minimoog Model D', maker:'Moog', fam:'Synth', color:'#8be3d6', base:36, kind:'moog', p:{}, eq:[['highpass',30,.7,0]], tone:.8, drive:.2, room:.15, echo:.25, sustain:.6, mod:'', gain:1}
  ];
  const byId = Object.fromEntries(INST.map(i => [i.id, i]));
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const rng = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296 * 2 - 1;

  // Plucked string: Karplus-Strong with an allpass so that it plays in tune at any pitch.
  function pluck(f, sr, p, seed) {
    const T = Math.min(9, p.t60 * (220 / f) ** .45), n = Math.floor(sr * Math.min(5, T * .9 + .3)), out = new Float32Array(n);
    const b = Math.min(.5, Math.max(.03, p.damp * Math.min(1.4, (220 / f) ** .55))), N = sr / f;
    // Exact phase delay of the damping filter at the fundamental
    const w = 2 * Math.PI * f / sr, pd = Math.atan2(b * Math.sin(w), 1 - b + b * Math.cos(w)) / w;
    const mag = Math.hypot(1 - b + b * Math.cos(w), b * Math.sin(w));
    let D = Math.floor(N - pd - .3), fr = N - pd - D;
    const c = Math.sin((1 - fr) * w / 2) / Math.sin((1 + fr) * w / 2);
    const g = Math.min(.99999 / Math.max(mag, 1 - 2 * b), 10 ** (-3 / (f * T)) / mag), gg = Math.min(g, .99995);
    const r = rng(seed), M = Math.round(N), ex = new Float32Array(M); let s = 0, mean = 0;
    for (let k = 0; k < 2 * M; k++) { s += (r() - s) * (1 - p.soft); if (k >= M) ex[k - M] = s; }
    for (const v of ex) mean += v / M;
    const pk = Math.max(1, Math.round(M * p.pick)), line = new Float32Array(D);
    let i = 0, x1 = 0, a1 = 0, o1 = 0;
    for (let k = 0; k < n; k++) {
      const x = line[i] + (k < M ? ex[k] - ex[(k - pk + M) % M] : 0);
      const lp = gg * ((1 - b) * x + b * x1); x1 = x;
      const ap = c * (lp - o1) + a1; a1 = lp; o1 = ap;
      line[i] = ap; i = i + 1 === D ? 0 : i + 1; out[k] = x;
    }
    if (p.pickup) { const d = Math.max(1, Math.round(N * p.pickup)); for (let k = n - 1; k >= d; k--) out[k] -= .75 * out[k - d]; }
    return out;
  }
  function twelve(f, sr, p, seed) {
    const a = pluck(f * 1.0006, sr, p, seed), b = pluck(f * (f < 300 ? 2 : 1) * .9988, sr, p, seed + 7), d = Math.round(sr * .009);
    for (let k = 0; k < a.length - d; k++) a[k + d] += .7 * (b[k] || 0);
    return a;
  }
  function sitar(f, sr, p, seed) {
    const a = pluck(f, sr, p, seed), s = pluck(f * 2, sr, {...p, t60:7, soft:.5}, seed + 3), t = pluck(f * 1.4983, sr, {...p, t60:7, soft:.5}, seed + 5);
    let h = 0, pr = 0;
    for (let k = 0; k < a.length; k++) { // the flat bridge: a buzz that opens after the attack
      const y = Math.tanh(a[k] * 5) - .35 * a[k]; h = .72 * (h + y - pr); pr = y;
      const o = Math.min(1, k / (sr * .12));
      a[k] = a[k] * .8 + h * .55 * o + o * (.10 * (s[k] || 0) + .07 * (t[k] || 0));
    }
    return a;
  }
  function bow(f, sr, p, seed) {
    const n = Math.floor(sr * (p.len + .5)), out = new Float32Array(n), K = Math.max(3, Math.min(32, Math.floor(9500 / f))), amp = [0], r = rng(seed);
    for (let k = 1; k <= K; k++) { let g = .22; for (const [c, w, a] of p.formants) g += a / (1 + ((k * f - c) / w) ** 2); amp[k] = g / k ** 1.05; }
    let ph = r(), nz = 0, wob = 0, lp1 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, vd = Math.min(1, Math.max(0, (t - .22) / .45)) * .0075;
      wob += (r() - wob) * .0004;
      ph += 2 * Math.PI * f * (1 + vd * Math.sin(2 * Math.PI * 5.5 * t) + wob * .012) / sr; if (ph > 6.283185307) ph -= 6.283185307;
      const c2 = 2 * Math.cos(ph); let a = 0, b = Math.sin(ph), y = amp[1] * b;
      const br = Math.min(1, t / (p.att * 2.4)); // the upper partials speak a little later
      for (let k = 2; k <= K; k++) { const s = c2 * b - a; a = b; b = s; y += amp[k] * s * (k > 6 ? br : 1); }
      nz += (r() - nz) * .35;
      const e = (1 - Math.exp(-t / p.att * 2.2)) * (t > p.len ? Math.exp(-(t - p.len) * 9) : 1) * (1 - .18 * t / p.len);
      out[i] = e * (y + (nz - lp1) * (.05 + .3 * Math.exp(-t * 25))); lp1 = nz;
    }
    return out;
  }
  function piano(f, sr, p, seed) {
    const T = Math.min(5, 5.5 * (200 / f) ** .4), n = Math.floor(sr * T), out = new Float32Array(n), B = 1.2e-4 * (f / 130) ** 1.1, r = rng(seed);
    const K = Math.min(28, Math.floor(10000 / f)), str = f < 90 ? [0, .0002] : [-.00022, .00004, .00026];
    // Tune so that the sounding first partial is exactly f
    const f0 = f / Math.sqrt(1 + B);
    for (let k = 1; k <= K; k++) {
      const fk = k * f0 * Math.sqrt(1 + B * k * k), a0 = Math.abs(Math.sin(k * Math.PI / 7.6)) / k ** (.75 + f / 1400) + .004;
      const d1 = (1.1 + k * .42) * (f / 200) ** .45, d2 = d1 * .28;
      for (const det of str) {
        const w = 2 * Math.PI * fk * (1 + det) / sr, c2 = 2 * Math.cos(w); let ph = r() * .4, a = Math.sin(ph - w), b = Math.sin(ph);
        const m1 = Math.exp(-d1 / sr), m2 = Math.exp(-d2 / sr); let e1 = a0 * .72 / str.length, e2 = a0 * .28 / str.length;
        const stop = Math.min(n, Math.floor(sr * 7.5 / d2));
        for (let i = 0; i < stop; i++) { out[i] += b * (e1 + e2); const s = c2 * b - a; a = b; b = s; e1 *= m1; e2 *= m2; }
      }
    }
    let l = 0; for (let i = 0; i < sr * .05; i++) { l += (r() - l) * .12; out[i] += l * .9 * Math.exp(-i / sr * 90); }
    for (let i = 0; i < sr * .0025; i++) out[i] *= i / (sr * .0025);
    return out;
  }
  function rhodes(f, sr) {
    const n = Math.floor(sr * 3.6), out = new Float32Array(n), w = 2 * Math.PI * f / sr, dk = .75 * (f / 260) ** .35;
    for (let i = 0; i < n; i++) {
      const t = i / sr, ix = 1.5 * Math.exp(-t * 2.6) * Math.min(1, (330 / f) ** .5) + .22;
      out[i] = Math.min(1, t * 500) * (Math.exp(-t * dk) * Math.sin(w * i + ix * Math.sin(w * i)) + (f * 14 < sr * .45 ? .13 * Math.exp(-t * 14) * Math.sin(w * i * 14) : 0));
    }
    return out;
  }
  function organ(f, sr, p, seed) {
    const n = Math.floor(sr * 2.4), out = new Float32Array(n), r = rng(seed), w = 2 * Math.PI * f / sr, bars = [[.5, .8], [1.5, .55], [1, 1], [2, .6], [3, .22], [4, .16]];
    for (let i = 0; i < n; i++) {
      const t = i / sr; let y = 0; for (const [m, a] of bars) y += a * Math.sin(w * m * i);
      y += 1.1 * Math.exp(-t * 11) * Math.sin(w * 3 * i) + r() * .3 * Math.exp(-t * 400);
      out[i] = y * Math.min(1, t * 350) * (t > 2 ? Math.max(0, 1 - (t - 2) / .4) ** 2 : 1);
    }
    return out;
  }
  function moog(f, sr) {
    const n = Math.floor(sr * 2.2), out = new Float32Array(n), inc = [f, f * 1.0018, f * .5].map(x => x / sr), ph = [0, .37, .6], s = [0, 0, 0, 0];
    const blep = (t, d) => t < d ? (t /= d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; let x = 0;
      for (let o = 0; o < 3; o++) { ph[o] += inc[o]; if (ph[o] >= 1) ph[o] -= 1; x += (2 * ph[o] - 1 - blep(ph[o], inc[o])) * ([.5, .32, .3][o]); }
      const fc = Math.min(sr * .2, 260 + f * 1.4 + (2600 + f * 3) * Math.exp(-t * 4.2)), g = 1 - Math.exp(-2 * Math.PI * fc / sr);
      let u = Math.tanh(x - 1.6 * s[3]); for (let k = 0; k < 4; k++) { s[k] += g * (u - s[k]); u = s[k]; }
      out[i] = s[3] * Math.min(1, t * 300) * (.35 + .65 * Math.exp(-t * 1.6)) * (t > 1.7 ? Math.max(0, 1 - (t - 1.7) / .5) ** 2 : 1);
    }
    return out;
  }
  const KIND = {pluck, twelve, sitar, bow, piano, rhodes, organ, moog};

  const cache = new Map();
  function render(id, midi, sr, take = 0) {
    const key = id + midi + '/' + sr + '/' + take; if (cache.has(key)) return cache.get(key);
    const I = byId[id], d = KIND[I.kind](hz(midi), sr, I.p, 1 + midi * 13 + take * 977);
    let dc = 0; for (const v of d) dc += v; dc /= d.length;
    let e = 0, pk = 0; const m = Math.min(d.length, Math.floor(sr * .7));
    for (let i = 0; i < d.length; i++) { d[i] -= dc; pk = Math.max(pk, Math.abs(d[i])); if (i < m) e += d[i] * d[i]; }
    const g = Math.min(.13 / Math.sqrt(e / m), .95 / pk), fo = Math.floor(sr * .08), fi = Math.floor(sr * .0008);
    for (let i = 0; i < d.length; i++) d[i] *= g * (i < fi ? i / fi : 1) * (i > d.length - fo ? (d.length - i) / fo : 1);
    cache.set(key, d); if (cache.size > 160) cache.delete(cache.keys().next().value);
    return d;
  }
  const bufs = new WeakMap();
  function buffer(ctx, id, midi, take) {
    const d = render(id, midi, ctx.sampleRate, take); let b = bufs.get(d);
    if (!b) { b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); bufs.set(d, b); }
    return b;
  }

  const filt = (ctx, t, f, q, g) => { const n = ctx.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = q; n.gain.value = g || 0; return n; };
  const gain = (ctx, v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const line = (...a) => a.reduce((x, y) => (x.connect(y), y));
  function curve(d) { const c = new Float32Array(2049), k = 1 + d * d * 38; for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = Math.tanh(k * (x + .06 * d)) - Math.tanh(k * .06 * d); c[i] /= Math.tanh(k); } return c; }
  function ir(ctx) {
    const sr = ctx.sampleRate, n = Math.floor(sr * 2.3), b = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), r = rng(ch * 99 + 5); let l = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; l += (r() - l) * (.12 + .7 * Math.exp(-t * 2.6)); d[i] = l * Math.exp(-t * 3.1) * Math.min(1, t / .012); }
      for (const [t, a] of [[.011, .5], [.019, .4], [.027, .33], [.041, .25]]) d[Math.floor(sr * (t + ch * .003))] += a;
    }
    return b;
  }

  // Master section: everything recorded passes through here. The click does not.
  function master(ctx) {
    const inp = gain(ctx, 1), rev = ctx.createConvolver(), revIn = gain(ctx, 1), out = gain(ctx, 1);
    rev.buffer = ir(ctx); line(revIn, filt(ctx, 'highpass', 180, .7), rev, gain(ctx, .5), inp);
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -16; glue.ratio.value = 2; glue.knee.value = 12; glue.attack.value = .02; glue.release.value = .2;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = .001; lim.release.value = .08;
    line(inp, glue, gain(ctx, .8), lim, gain(ctx, .85), out);
    out.connect(ctx.destination);
    return {inp, revIn, out};
  }

  // One instrument channel: amp, body, movement, tone, echo, room, level and pan.
  function channel(ctx, M, id, s) {
    const I = byId[id], inp = gain(ctx, 1), sh = ctx.createWaveShaper(), pre = gain(ctx, 1), post = gain(ctx, 1), tone = filt(ctx, 'lowpass', 9000, .5), vol = gain(ctx, 1), pan = ctx.createStereoPanner(), send = gain(ctx, 0), eIn = gain(ctx, 0), dl = ctx.createDelay(1.5), fb = gain(ctx, .34);
    const oscs = [];
    let n = line(inp, pre, sh, post); for (const [t, f, q, g] of I.eq) n = line(n, filt(ctx, t, f, q, g));
    n = line(n, tone);
    const lfo = (rate, depth, target) => { const o = ctx.createOscillator(), g = gain(ctx, depth); o.frequency.value = rate; o.connect(g).connect(target); o.start(); oscs.push(o); };
    if (I.mod === 'chorus' || I.mod === 'rotary') {
      const mix = gain(ctx, 1); line(n, gain(ctx, I.mod === 'rotary' ? .55 : .8), mix);
      [-1, 1].forEach((side, i) => { const d = ctx.createDelay(.05), p = ctx.createStereoPanner(), g = gain(ctx, .5); d.delayTime.value = I.mod === 'rotary' ? .004 : .012 + i * .004; p.pan.value = side * .8; line(n, d, g, p, mix);
        lfo(I.mod === 'rotary' ? 6.3 : .7 + i * .13, side * (I.mod === 'rotary' ? .00045 : .0016), d.delayTime); if (I.mod === 'rotary') lfo(6.3, side * .22, g.gain); });
      n = mix;
    } else if (I.mod === 'pan') { const p = ctx.createStereoPanner(); lfo(4.6, .45, p.pan); n = line(n, p); }
    n.connect(vol); vol.connect(pan).connect(M.inp); pan.connect(send).connect(M.revIn);
    pan.connect(eIn).connect(dl); dl.connect(filt(ctx, 'lowpass', 2800, .5)).connect(M.inp); dl.connect(fb).connect(dl);
    const ch = {id, inp, voices: new Map(), set(s) {
      const t = ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, .02);
      if (s.drive !== ch.dr) { ch.dr = s.drive; sh.oversample = s.drive > .3 ? '4x' : '2x'; sh.curve = s.drive > .01 ? curve(s.drive) : null; const k = 1 + s.drive * s.drive * 38; post.gain.value = s.drive > .01 ? I.gain / Math.max(1, Math.min(4.6, k * .55)) : I.gain; }
      to(tone.frequency, 350 * 2 ** (s.tone * 5.4)); to(send.gain, s.room * .9); to(eIn.gain, s.echo * .8);
      dl.delayTime.value = Math.min(1.4, s.echoT || .375); to(vol.gain, s.mute ? 0 : s.vol * s.vol * 1.5); pan.pan.value = s.pan || 0; ch.sus = s.sustain;
    }, close() { oscs.forEach(o => o.stop()); vol.disconnect(); pan.disconnect(); dl.disconnect(); fb.disconnect(); }};
    ch.set(s); return ch;
  }
  let rr = 0;
  // ham: a hammered or tapped note, which has no pick attack. bends: [[seconds after the note, cents]...]
  function play(ctx, ch, midi, v, when, sid, pan = 0, ham = 0, bends = null, unit = 1) {
    when = Math.max(when, ctx.currentTime);
    const src = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
    src.buffer = buffer(ctx, ch.id, midi, rr++ & 1); const base = Math.sin(rr * 12.9) * 1.5; src.detune.setValueAtTime(base + (bends?.length && bends[0][0] <= 0 ? bends[0][1] : 0), when);
    if (bends) for (const [dt, c] of bends) if (dt > 0) src.detune.setTargetAtTime(base + c, when + dt * unit, .012);
    lp.type = 'lowpass'; lp.Q.value = .3; lp.frequency.value = Math.min(ctx.sampleRate * .45, 900 + v * v * 15000);
    p.pan.value = pan; const a = .25 + .85 * v, skip = ham ? byId[ch.id].kind === 'bow' ? .07 : .014 : 0; if (ham) { lp.frequency.value *= .6; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a, when + .006); } else g.gain.setValueAtTime(a, when);
    const life = Math.min(src.buffer.duration, .25 + ch.sus * ch.sus * 5);
    if (life < src.buffer.duration) g.gain.setTargetAtTime(0, when + life * .6, life * .12);
    line(src, lp, g, p, ch.inp); src.onended = () => p.disconnect(); src.start(when, skip); src.stop(when + Math.min(src.buffer.duration, life * 1.4) + .01);
    if (sid != null) { const old = ch.voices.get(sid); if (old && old.end > when) { old.g.gain.cancelScheduledValues(when); old.g.gain.setTargetAtTime(0, when, .012); try { old.src.stop(when + .1); } catch {} } ch.voices.set(sid, {src, g, base, end: when + life * 1.4}); }
  }
  const each = (ch, s, f) => { for (let i = 0; i < 4; i++) { const v = ch.voices.get(s + ':' + i); if (v) f(v); } };
  function bend(ctx, ch, s, cents) { each(ch, s, v => v.src.detune.setTargetAtTime(v.base + cents, ctx.currentTime, .012)); }
  function ringing(ctx, ch, s) { return (ch.voices.get(s + ':0')?.end || 0) > ctx.currentTime + .05; }
  function hush(ctx, ch) { for (const {g, src} of ch.voices.values()) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, .03); try { src.stop(ctx.currentTime + .3); } catch {} } ch.voices.clear(); }

  // Vocal chain, voiced after well-known microphones
  const MICS = [
    {id:'u87', name:'Neumann U 87', note:'Full studio vocal', eq:[['highpass',85,.7,0],['peaking',300,1,-2],['peaking',4200,.8,2.5],['highshelf',9500,.7,3]], th:-26, ratio:3.5},
    {id:'sm58', name:'Shure SM58', note:'Live rock vocal', eq:[['highpass',120,.7,0],['peaking',400,1,-2],['peaking',5200,1,5],['lowpass',12500,.7,0]], th:-28, ratio:4.5},
    {id:'rca44', name:'RCA 44 ribbon', note:'Warm crooner', eq:[['highpass',60,.7,0],['lowshelf',220,.7,3],['highshelf',5500,.7,-6]], th:-24, ratio:2.5},
    {id:'c12', name:'AKG C 12', note:'Airy and bright', eq:[['highpass',110,.7,0],['peaking',3000,.8,1.5],['highshelf',7500,.7,6]], th:-26, ratio:3},
    {id:'phone', name:'Telephone', note:'Thin lo-fi effect', eq:[['highpass',480,1,0],['highpass',480,.7,0],['peaking',1500,1,5],['lowpass',3100,1,0]], th:-32, ratio:8},
    {id:'dry', name:'Untreated', note:'Your voice as recorded', eq:[], th:0, ratio:1}
  ];
  function vocal(ctx, M, s) {
    const m = MICS.find(x => x.id === s.mic) || MICS[0], inp = gain(ctx, 1), vol = gain(ctx, 1), pan = ctx.createStereoPanner(), send = gain(ctx, 0), eIn = gain(ctx, 0), dl = ctx.createDelay(1.5), fb = gain(ctx, .3);
    let n = inp; for (const [t, f, q, g] of m.eq) n = line(n, filt(ctx, t, f, q, g));
    if (m.ratio > 1) { const c = ctx.createDynamicsCompressor(); c.threshold.value = m.th; c.ratio.value = m.ratio; c.attack.value = .006; c.release.value = .14; c.knee.value = 8; n = line(n, c); }
    line(n, vol, pan, M.inp); pan.connect(send).connect(M.revIn); pan.connect(eIn).connect(dl).connect(M.inp); dl.connect(fb).connect(dl);
    const ch = {inp, set(s) { const t = ctx.currentTime; vol.gain.setTargetAtTime(s.mute ? 0 : s.vol * s.vol * 1.6, t, .02); send.gain.setTargetAtTime(s.room * .8, t, .02); eIn.gain.setTargetAtTime(s.echo * .7, t, .02); dl.delayTime.value = Math.min(1.4, s.echoT || .25); pan.pan.value = s.pan || 0; }, close() { pan.disconnect(); dl.disconnect(); fb.disconnect(); }};
    ch.set(s); return ch;
  }
  function click(ctx, when, accent, out) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = accent ? 1760 : 1175; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(accent ? .5 : .3, when + .001); g.gain.exponentialRampToValueAtTime(.0001, when + .05); o.connect(g).connect(out || ctx.destination); o.start(when); o.stop(when + .06); return o; }
  return {INST, byId, MICS, hz, render, buffer, master, channel, play, bend, ringing, hush, vocal, click};
})();
if (typeof module !== 'undefined') module.exports = Synth;
