/* Studio: song clock, multitrack takes, singing, looping, saving. */
const Studio = (() => {
  const S = {ctx: null, M: null, tracks: [], playing: false, recording: false, pos: 0, live: {}, mic: null, loop: null,
    song: {bpm: 96, beats: 4, click: true, countIn: true, loop: 0, quant: 0, inst: 'strat', key: 0, scale: 'major', oct: 0, chord: false, sing: false, phones: true, hear: false, vox: {mic: 'u87', room: .3, echo: 0}, knobs: {}, lat: null}};
  let t0 = 0, timer, cursor = 0, clickN = 0, srcs = [], clicks = [], take = null, clickOut, uid = 1, onchange = () => {}, saveT;
  const chans = new Map(), beat = () => 60 / S.song.bpm, bar = () => beat() * S.song.beats;
  const emit = () => onchange();

  function knobs(id) { const I = Synth.byId[id]; return S.song.knobs[id] ||= {tone: I.tone, drive: I.drive, room: I.room, echo: I.echo, sustain: I.sustain, vol: .8}; }
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // iPhones mute web audio when the silent switch is on, unless a media element is playing. This one plays silence.
  let quiet; function silence() {
    if (!IOS) return; if (!quiet) { const n = 4000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer); [...'RIFF'].forEach((c, i) => b[i] = c.charCodeAt()); v.setUint32(4, 36 + n, true); [...'WAVEfmt '].forEach((c, i) => b[8 + i] = c.charCodeAt()); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); [...'data'].forEach((c, i) => b[36 + i] = c.charCodeAt()); v.setUint32(40, n, true);
      quiet = document.createElement('audio'); quiet.loop = true; quiet.setAttribute('playsinline', ''); quiet.src = 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b)); }
    if (quiet.paused) quiet.play().catch(() => {});
  }
  // Everything that must happen inside the tap runs before the first await. Safari can leave resume() waiting for ever, so never wait long for it.
  async function audio() {
    if (!S.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      const c = S.ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'interactive'}); S.M = Synth.master(c);
      clickOut = c.createGain(); clickOut.connect(c.destination);
      c.onstatechange = () => { if (c !== S.ctx) return; if (c.state !== 'running' && S.recording) stop(); emit(); };
    }
    silence();
    if (S.ctx.state !== 'running') {
      const c = S.ctx, n = c.createBufferSource(); n.buffer = c.createBuffer(1, 1, c.sampleRate); n.connect(c.destination); n.start();
      await Promise.race([Promise.resolve(c.resume()).catch(() => {}), new Promise(r => setTimeout(r, 700))]);
    }
    warm(); return S.ctx.state === 'running';
  }
  // Last resort when iOS never gives the sound back: throw the audio engine away and start a new one, inside a tap.
  function rebuild() { if (S.playing) stop(); closeMic(); const c = S.ctx; S.ctx = null; S.M = null; S.live = {}; chans.clear(); try { c?.close(); } catch {} return audio(); }
  for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, () => { if (S.ctx && S.ctx.state !== 'running') audio(); }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.ctx && S.ctx.state !== 'running') audio(); });
  let warmId = 0;
  function warm() { // render the notes ahead of time so that the first touch is instant
    const id = S.song.inst, me = ++warmId, todo = [...new Set(App.allNotes())]; let i = 0;
    const step = () => { if (me !== warmId || i >= todo.length * 2 || !S.ctx) return; Synth.buffer(S.ctx, id, todo[i >> 1], i & 1); i++; setTimeout(step, 4); }; step();
  }
  const withEcho = k => ({...k, echoT: beat() * .75});
  function liveChan(id) { return S.live[id] ||= Synth.channel(S.ctx, S.M, id, withEcho(knobs(id))); }
  function applyKnobs() { if (S.ctx) for (const id in S.live) S.live[id].set(withEcho(knobs(id))); for (const t of S.tracks) chans.get(t.id)?.set(tset(t)); save(); }
  const tset = t => ({...t.set, vol: t.vol, mute: t.mute || (S.tracks.some(x => x.solo) && !t.solo), pan: t.pan, echoT: beat() * (t.kind === 'voice' ? .5 : .75)});

  function sound(chan, ctx, ev, when, unit = 1) { ev.n.forEach((m, i) => Synth.play(ctx, chan, m, ev.v * (ev.n.length > 1 ? .62 : 1), when + i * .014, ev.s + ':' + i, ev.p || 0, ev.h, ev.c, unit)); }
  // A note played on the stage right now
  const last = new Map(); // the recorded note now sounding on each string, so that bends can be added to it
  function pluck(ev) {
    last.delete(ev.s);
    if (!S.ctx || S.ctx.state !== 'running') return;
    const now = S.ctx.currentTime; sound(liveChan(S.song.inst), S.ctx, ev, now);
    const lp = S.loop; if (lp && now - t0 > lp.from - .12) { const e = {...ev, t: Math.max(lp.from, now - t0), i: S.song.inst}; if (lp.tail) { if (e.t < lp.tail) addTo(lp, e); } else lp.hold.push(e); last.set(ev.s, {e, at: now}); }
    if (S.recording && take) { const t = now - t0; if (t > take.from - .12) { const e = {...ev, t: Math.max(take.from, t), i: S.song.inst}; take.ev.push(e); last.set(ev.s, {e, at: now}); } }
  }
  function bend(s, cents) {
    if (!S.ctx) return; const c = S.live[S.song.inst]; if (c) Synth.bend(S.ctx, c, s, cents);
    const l = last.get(s); if (l) { const a = l.e.c ||= [], dt = (S.ctx.currentTime - l.at) / (l.e.t == null ? beat() : 1), z = a.at(-1); if (z && dt - z[0] < .015) z[1] = cents; else if (!z || Math.abs(z[1] - cents) > 1) a.push([dt, cents]); }
  }
  const ringing = s => !!S.ctx && !!S.live[S.song.inst] && Synth.ringing(S.ctx, S.live[S.song.inst], s);

  // Loops: circle a finger or press Loop, count in, play a few notes, finish. The phrase then repeats, in whole bars, on the song's own clock.
  const isLoop = t => t.loop && t.g, allLoops = () => S.tracks.length > 0 && S.tracks.every(t => t.loop), MAXL = 8;
  const loops = () => { const m = new Map(); for (const t of S.tracks) if (isLoop(t)) m.set(t.g, [...(m.get(t.g) || []), t]); return m; };
  async function loopPress(circled) { // circled: seconds spent drawing the circle, whose own stray taps do not belong in the loop
    if (circled && S.loop && !S.loop.tail) { const since = S.ctx.currentTime - t0 - circled - .05; S.loop.hold = S.loop.hold.filter(e => !(e.h && e.t > since)); }
    if (S.recording) return 'busy'; if (S.loop) { if (S.loop.tail) return; if (S.ctx.currentTime - t0 < S.loop.from) { S.loop = null; if (!loops().size) stop(); emit(); return 'cancelled'; } return closeLoop() ? 'made' : 'empty'; }
    if (loops().size >= MAXL) return 'full';
    if (S.playing) { const p = S.ctx.currentTime - t0; S.loop = {from: Math.ceil(p / bar() + .5) * bar(), hold: []}; S.endless = true; emit(); } else { S.pos = 0; await start(false, true); }
    return 'count';
  }
  function addTo(lp, e) { // turn a played note into a loop note: its place in the loop, in beats
    const B = beat(), id = e.i, L = lp.bars * S.song.beats; let t = lp.made.find(x => x.inst === id);
    if (!t) { const k = knobs(id); t = {id: 't' + Date.now() + uid++, kind: 'inst', inst: id, name: Synth.byId[id].name, ev: [], loop: lp.bars, g: lp.g, start: 0, end: L, q: S.song.quant, set: {...k}, vol: k.vol, pan: 0}; lp.made.push(t); S.tracks.push(t); chans.set(t.id, chanOf(S.ctx, S.M, t)); }
    e.b = (e.t / B) % L; if (e.c) for (const z of e.c) z[0] /= B; delete e.t; delete e.i; t.ev.push(e);
  }
  function closeLoop() {
    const lp = S.loop, B = beat(), R = bar(); if (!lp) return null; if (!lp.hold.length) { S.loop = null; if (!loops().size) stop(); emit(); return null; }
    const end = lp.hold.at(-1).t - lp.from, k = Math.round(end / R); let n = Math.floor(end / R) + 1;
    if (!S.song.loop && k && lp.hold.length > 1 && Math.abs(end - k * R) < .15 * B) { // the last note landed on the next bar line: that is the loop coming round again
      n = k; const z = lp.hold.at(-1); if (lp.hold.some(e => e !== z && e.s === z.s && e.t - lp.from < .2 * B)) lp.hold.pop(); }
    lp.bars = S.song.loop || Math.min(16, n); lp.g = 'g' + Date.now(); lp.made = []; const early = S.song.loop && lp.from + lp.bars * R; lp.hold.forEach(e => addTo(lp, e));
    if (early > S.ctx.currentTime - t0) lp.tail = early; else S.loop = null;
    save(); emit(); S.onloop?.(lp.made); return lp.made;
  }
  function dropLoop(g) { const out = S.tracks.map((t, i) => [t, i]).filter(([t]) => t.g === g); out.forEach(([t]) => remove(t)); if (S.playing && S.endless && !S.loop && !S.tracks.length) stop(); emit(); return () => { out.forEach(([t, i]) => restore(t, i)); emit(); }; }

  const loopSec = t => t.loop * bar();
  const quantise = (t, q) => { if (!q) return t; const g = beat() * 4 / q; return Math.round(t / g) * g; };
  // Song times (seconds) at which a track sounds between a and b. Notes are stored in beats, so tempo can change.
  function* events(tr, a, b) {
    const L = loopSec(tr);
    for (const e of tr.ev) {
      let t = quantise(e.b * beat(), tr.q);
      if (!L) { if (t >= a && t < b) yield [t, e]; continue; }
      for (let x = t + Math.max(0, Math.ceil((a - t) / L - 1e-9)) * L; x < b; x += L) yield [x, e]; // repeats from where it was first played
    }
  }
  function chanOf(ctx, M, t) { return t.kind === 'voice' ? Synth.vocal(ctx, M, tset(t)) : Synth.channel(ctx, M, t.inst, tset(t)); }
  function startVoices(ctx, from, base, get) {
    const out = [];
    for (const t of S.tracks) if (t.kind === 'voice') {
      const off = t.at + (t.nudge || 0) / 1000, len = t.audio.length / t.sr, end = off + len; if (end <= from) continue;
      const b = ctx.createBuffer(1, t.audio.length, t.sr), s = ctx.createBufferSource(); b.copyToChannel(t.audio, 0); s.buffer = b; s.connect(get(t).inp);
      const skip = Math.max(0, from - off); s.start(base + Math.max(off, from), skip); out.push(s);
    }
    return out;
  }
  function tick() {
    const now = S.ctx.currentTime, to = now + .22 - t0, lp = S.loop;
    if (lp?.tail) { if (now - t0 >= lp.tail) { S.loop = null; emit(); } }
    else if (lp) { const z = lp.hold.at(-1)?.t, R = bar(), after = z == null ? lp.from + 4 * R : lp.from + (Math.floor((z - lp.from) / R) + 3) * R; // left alone, it finishes by itself
      if (S.song.loop && z != null ? to >= lp.from + S.song.loop * R : now - t0 >= after) { closeLoop(); if (!S.playing) return; if (z == null) S.onloop?.(null); } }
    if (to > cursor) {
      for (const t of S.tracks) if (t.kind !== 'voice') { const c = chans.get(t.id); if (c) for (const [x, e] of events(t, cursor, to)) sound(c, S.ctx, e, t0 + x, beat()); }
      cursor = to;
    }
    while (clickN * beat() < to) { const at = clickN * beat(), lc = S.loop && !S.loop.tail && at > S.loop.from - bar() - .01 && (S.song.click || at < S.loop.from - .01); if ((S.song.click && S.recording) || lc || clickN < clickFree) clicks.push(Synth.click(S.ctx, t0 + clickN * beat(), ((clickN % S.song.beats) + S.song.beats) % S.song.beats === 0, clickOut)); clickN++; }
    S.pos = Math.max(0, now - t0);
    if (!S.recording && !S.endless && S.pos > length() + .6) { stop(); S.pos = 0; emit(); }
  }
  let clickFree = 0;
  function length() { let m = 0; for (const t of S.tracks) m = Math.max(m, t.kind === 'voice' ? t.at + t.audio.length / t.sr : t.end * beat()); return m; }

  const mixLen = () => allLoops() ? length() * 4 : length(); // a song made only of loops plays its longest one four times
  async function start(rec, looping) {
    if (!await audio()) throw Object.assign(Error('sound is off'), {name: 'SoundError'}); if (S.playing) stop();
    if (rec && S.song.sing && !S.mic) { await openMic(); }
    let from = rec ? Math.round(S.pos / bar()) * bar() : S.pos; if (!rec && from >= length() - .05) from = 0;
    for (const t of S.tracks) if (!chans.has(t.id)) chans.set(t.id, chanOf(S.ctx, S.M, t));
    for (const t of S.tracks) if (t.kind !== 'voice') for (const m of new Set(t.ev.flatMap(e => e.n))) { Synth.buffer(S.ctx, t.inst, m, 0); Synth.buffer(S.ctx, t.inst, m, 1); }
    const lead = looping === true || (rec && S.song.countIn) ? bar() : 0;
    t0 = S.ctx.currentTime + .15 + lead - from; cursor = from; clickFree = Math.round(from / beat()); clickN = lead ? clickFree - S.song.beats : Math.ceil(from / beat() - .001); if (!lead) clickFree = -1e9;
    S.pos = from; S.playing = true; S.recording = !!rec; S.endless = !rec && (!!looping || allLoops()); S.loop = looping === true ? {from, hold: []} : null;
    if (rec) take = {from, ev: [], voice: S.song.sing && S.mic ? [] : null};
    srcs = startVoices(S.ctx, from, t0, t => chans.get(t.id));
    timer = setInterval(tick, 25); tick(); emit();
    try { S.wake = await navigator.wakeLock?.request('screen'); } catch {}
  }
  function stop() {
    if (!S.playing) return; if (S.loop) { if (S.loop.hold.length && !S.loop.tail) closeLoop(); S.loop = null; } clearInterval(timer); const end = S.ctx.currentTime - t0;
    srcs.forEach(s => { try { s.stop(); } catch {} }); clicks.forEach(o => { try { o.stop(); } catch {} }); srcs = []; clicks = [];
    for (const c of chans.values()) if (c.voices) Synth.hush(S.ctx, c);
    const tk = take, rec = S.recording; take = null; S.playing = S.recording = false; S.pos = Math.max(0, end);
    if (rec && tk && end > tk.from) { if (finish(tk, end)) S.pos = tk.from; else S.pos = tk.from; }
    if (S.endless) { S.pos = 0; S.endless = false; }
    try { S.wake?.release(); } catch {} emit();
  }
  function finish(tk, end) {
    let made = 0; const B = beat();
    for (const id of new Set(tk.ev.map(e => e.i))) {
      const ev = tk.ev.filter(e => e.i === id).map(e => ({b: e.t / B, n: e.n, v: e.v, s: e.s, p: e.p, ...(e.h && {h: 1}), ...(e.c && {c: e.c.map(([t, c]) => [t / B, c])})}));
      const k = knobs(id); S.tracks.push({id: 't' + Date.now() + uid++, kind: 'inst', inst: id, name: Synth.byId[id].name, ev, loop: 0, start: tk.from / B, end: Math.max(1, Math.ceil(Math.max(end / bar() - .3, tk.ev.at(-1).t / bar() + .01))) * S.song.beats, q: S.song.quant, set: {...k}, vol: k.vol, pan: 0}); made++;
    }
    if (tk.voice?.length) {
      const sr = S.ctx.sampleRate, n = tk.voice.reduce((a, c) => a + c.d.length, 0), all = new Float32Array(n); let o = 0; for (const c of tk.voice) { all.set(c.d, o); o += c.d.length; }
      let at = tk.voice[0].t - t0 - latency(), cut = Math.max(0, Math.round((tk.from - at) * sr)); // drop the count-in
      if (cut < n) { let audio = all.slice(cut); at = Math.max(at, at + cut / sr); let pk = 0; for (const v of audio) pk = Math.max(pk, Math.abs(v)); const g = pk > .004 ? Math.min(12, .6 / pk) : 1; if (g !== 1) for (let i = 0; i < audio.length; i++) audio[i] *= g;
        const f = Math.min(audio.length, Math.floor(sr * .008)); for (let i = 0; i < f; i++) { audio[i] *= i / f; audio[audio.length - 1 - i] *= i / f; }
        S.tracks.push({id: 't' + Date.now() + uid++, kind: 'voice', name: 'Vocal', audio, sr, at, nudge: 0, set: {...S.song.vox}, vol: .8, pan: 0, hot: pk > .985, quiet: pk < .01}); made++; }
    }
    if (made) save(); return made;
  }

  // Microphone
  async function openMic() {
    await audio(); closeMic();
    const raw = S.song.phones; try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}
    const st = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: !raw, noiseSuppression: false, autoGainControl: false, channelCount: 1}});
    const src = S.ctx.createMediaStreamSource(st), mon = S.ctx.createGain(); mon.gain.value = 0;
    if (!S.ctx.tapReady) { await S.ctx.audioWorklet.addModule('recorder-worklet.js?v=10'); S.ctx.tapReady = true; }
    const tap = new AudioWorkletNode(S.ctx, 'tap', {numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit'}), sink = S.ctx.createGain(); sink.gain.value = 0;
    src.connect(tap).connect(sink).connect(S.ctx.destination);
    const mc = Synth.vocal(S.ctx, S.M, {...S.song.vox, vol: .8, mute: false}); src.connect(mon).connect(mc.inp);
    S.mic = {st, src, tap, mon, mc, level: 0, lat: st.getAudioTracks()[0].getSettings?.().latency || 0, tapFn: null};
    tap.port.onmessage = ({data}) => { if (!S.mic) return; let p = 0; for (const v of data.d) p = Math.max(p, Math.abs(v)); S.mic.level = Math.max(p, S.mic.level * .8); S.mic.tapFn?.(data); if (S.recording && take?.voice) take.voice.push(data); };
    monitor(); emit();
  }
  function closeMic() { if (!S.mic) return; S.mic.st.getTracks().forEach(t => t.stop()); S.mic.src.disconnect(); S.mic.tap.disconnect(); S.mic.mc.close(); S.mic = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} emit(); }
  function monitor() { if (S.mic) { S.mic.mon.gain.value = S.song.hear && S.song.phones ? 1 : 0; S.mic.mc.set({...S.song.vox, vol: .8}); } }
  function latency() { return S.song.lat != null ? S.song.lat / 1000 : (S.ctx.outputLatency || .02) + (S.ctx.baseLatency || 0) + (S.mic?.lat || .012); }
  // Plays six clicks through the speaker and times how late the microphone hears them.
  async function calibrate() {
    const had = !!S.mic, ph = S.song.phones; S.song.phones = true; await openMic(); const got = []; S.mic.tapFn = c => got.push(c);
    const c = S.ctx, sr = c.sampleRate, st = c.currentTime + .4, at = [0, .43, .81, 1.27, 1.66, 2.1];
    at.forEach(t => { const b = c.createBuffer(1, 480, sr), d = b.getChannelData(0), s = c.createBufferSource(); for (let i = 0; i < 480; i++) d[i] = .9 * Math.sin(2 * Math.PI * 2200 * i / sr) * Math.exp(-i / 90); s.buffer = b; s.connect(c.destination); s.start(st + t); });
    await new Promise(r => setTimeout(r, 3300)); S.song.phones = ph; const first = got[0]?.t; if (had) await openMic(); else closeMic();
    if (!got.length) return null;
    const all = new Float32Array(got.length * 2048); got.forEach((g, i) => all.set(g.d, i * 2048));
    const env = new Float32Array(all.length); let co = 0, si = 0; for (let i = 0; i < all.length; i++) { const w = 2 * Math.PI * 2200 * i / sr; co += (all[i] * Math.cos(w) - co) * .02; si += (all[i] * Math.sin(w) - si) * .02; env[i] = Math.hypot(co, si); }
    const score = l => at.reduce((a, t) => a + Math.log(1e-6 + (env[Math.round((st + t + l - first) * sr)] || 0)), 0) / at.length;
    let best = -99, bl = 0, sum = 0, n = 0; for (let l = 0; l < .4; l += .0005) { const v = score(l); sum += v; n++; if (v > best) { best = v; bl = l; } }
    if (best - sum / n < 1.5) return null; S.song.lat = Math.round(Math.max(0, bl - .0015) * 1000); save(); return S.song.lat;
  }

  // Export
  async function bounce(only, on, sr = 48000) {
    const full = mixLen(), len = full + 2.2, off = new OfflineAudioContext(2, Math.ceil(len * sr), sr), M = Synth.master(off), tr = only ? [only] : S.tracks, cs = new Map();
    for (const t of tr) { const c = chanOf(off, M, t); if (only) c.set({...tset(t), mute: false}); cs.set(t.id, c); }
    // Notes are handed over a few seconds at a time, so a long song mixes quickly
    const todo = tr.flatMap(t => t.kind === 'voice' ? [] : [...events(t, 0, full - .001)].map(([x, e]) => [x, e, cs.get(t.id)])).sort((a, b) => a[0] - b[0]); let i = 0;
    const feed = to => { while (i < todo.length && todo[i][0] < to) { const [x, e, c] = todo[i++]; sound(c, off, e, x + .02, beat()); } }, step = off.suspend ? 3 : 1e9;
    feed(step + .2); for (let t = step; t < len; t += step) off.suspend(t).then(() => { on?.(t / len); feed(t + step + .2); off.resume(); });
    const keep = S.tracks; S.tracks = tr; startVoices(off, 0, .02, t => cs.get(t.id)); S.tracks = keep;
    const b = await off.startRendering(); let pk = 0; const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
    return {L, R, sr, pk};
  }
  function wav({L, R, sr, pk}, norm) {
    const g = norm && pk ? .891 / pk : Math.min(1, .99 / (pk || 1)), n = L.length, b = new ArrayBuffer(44 + n * 6), v = new DataView(b), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt()));
    s(0, 'RIFF'); v.setUint32(4, 36 + n * 6, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); s(36, 'data'); v.setUint32(40, n * 6, true);
    let o = 44; for (let i = 0; i < n; i++) for (const x of [L[i], R[i]]) { const q = Math.round(Math.max(-1, Math.min(1, x * g)) * 8388607); v.setUint8(o++, q); v.setUint8(o++, q >> 8); v.setUint8(o++, q >> 16); }
    return new Blob([b], {type: 'audio/wav'});
  }

  // The song is kept in this browser, so that a reload or a phone call does not lose it.
  const db = () => new Promise((r, j) => { const q = indexedDB.open('air-strings', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  function save() { clearTimeout(saveT); saveT = setTimeout(async () => { try { const d = await db(); d.transaction('s', 'readwrite').objectStore('s').put({song: S.song, tracks: S.tracks, strings: App.strings()}, 'song'); } catch {} }, 400); }
  async function load() { try { const d = await db(); return await new Promise(r => { const q = d.transaction('s').objectStore('s').get('song'); q.onsuccess = () => { const v = q.result; if (v) { Object.assign(S.song, v.song); S.tracks = v.tracks || []; } r(v); }; q.onerror = () => r(); }); } catch {} }
  function refresh(t) { chans.get(t.id)?.set(tset(t)); S.tracks.forEach(x => x !== t && chans.get(x.id)?.set(tset(x))); save(); }
  function remove(t) { const i = S.tracks.indexOf(t); S.tracks.splice(i, 1); chans.get(t.id)?.close(); chans.delete(t.id); save(); return i; }
  function restore(t, i) { S.tracks.splice(i, 0, t); if (S.playing) { chans.set(t.id, chanOf(S.ctx, S.M, t)); } save(); }
  function retune(t) { chans.get(t.id)?.close(); chans.delete(t.id); save(); }
  function seek(p) { const was = S.playing && !S.recording; if (S.recording) return; if (was) stop(); S.pos = Math.max(0, p); if (was) start(false); emit(); }
  Object.assign(S, {audio, rebuild, IOS, knobs, applyKnobs, pluck, bend, ringing, loopPress, loops, dropLoop, start, stop, seek, length, beat, bar, openMic, closeMic, monitor, calibrate, latency, bounce, wav, save, load, refresh, remove, restore, retune, warm, events, liveChan});
  Object.defineProperties(S, {onchange: {set(f) { onchange = f; }}, t0: {get: () => t0}, recFrom: {get: () => take ? take.from : 0}});
  return S;
})();
