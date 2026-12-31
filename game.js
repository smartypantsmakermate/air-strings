/* Song lessons. Learn waits for each note; Play along keeps time and gives stars; Hear it plays the tune. */
const Game = (() => {
  const $ = i => document.getElementById(i), S = Studio, STEP = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}, KEY = 'air-strings-stars';
  const midi = t => 12 * (+t.at(-1) + 1) + STEP[t[0]] + (t[1] === '#' ? 1 : t[1] === 'b' ? -1 : 0);
  let song = null, mode = '', notes = [], chords = [], parts = [], total = 0, low = 0, i = 0, part = 0, end = 0, t0 = 0, ci = 0, timer = 0, chan = null, last = 0, pops = [], res = null, speed = .75, waitT = 0, beatSec = .5, hint = 0;
  let best = {}; try { best = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}

  function load(s) {
    song = s; notes = []; chords = []; parts = []; let b = 0;
    for (const [n, c, w] of s.parts) {
      const from = notes.length, ws = w?.split(' '); let k = 0, x = b, y = b;
      for (const t of n.split(' ')) { const [p, d] = t.split('*'), len = +(d || 1); if (p !== 'r') notes.push({b: x, len, m: midi(p), w: ws?.[k++], part: parts.length}); x += len; }
      for (const t of c.split(' ')) { const [p, d] = t.split('*'); if (p !== 'r') chords.push({b: y, len: +d, root: STEP[p[0]] + (/[#b]/.test(p[1] || '') ? (p[1] === '#' ? 1 : -1) : 0), minor: /m$/.test(p)}); y += +(d || 1); }
      parts.push({from, to: notes.length, b0: b}); b = x;
    }
    total = b; low = Math.min(...notes.map(n => n.m));
  }
  const shift = () => 12 * (S.song.oct + (Synth.byId[S.song.inst].base === 36 ? -1 : 0));
  let laid = '';
  function lay() { // one string for each note the tune uses, lowest and longest at the bottom
    const u = [...new Set(notes.map(n => n.m))].sort((a, b) => a - b), side = $('game').classList.toggle('side', App.W > App.H * 1.5), box = $('game').getBoundingClientRect(), v = $('view').getBoundingClientRect();
    const top = side ? .12 : Math.min(.6, (box.bottom - v.top + 34) / App.H), x0 = side ? .53 : .1, x1 = side ? .96 : .9, n = u.length;
    const key = [song.id, shift(), S.song.inst, App.W | 0, App.H | 0, Math.round(top * 20)].join(); if (key === laid) return; laid = key;
    App.setStrings(u.map((m, k) => { const y = .95 - (.95 - top) * (n < 2 ? .5 : k / (n - 1)), t = (x1 - x0) * .16 * k / n; return {x1: x0 + t, x2: x1 - t, y1: y + .008, y2: y - .008, d: k, ch: false, m: m + shift(), g: m, id: 'g' + m}; })); if (S.ctx) S.warm();
  }
  const str = m => App.list.find(s => s.g === m), cam = () => document.body.classList.contains('cam');
  const lag = () => (S.ctx.outputLatency || .02), stars = p => p >= .9 ? 3 : p >= .7 ? 2 : p >= .45 ? 1 : 0;
  const STAR = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;

  function open() { // the song list
    const L = $('songL'); L.innerHTML = SONGS.map(s => `<div class="song"><div><b>${s.name}</b><small>${s.by}. ${s.level}.</small></div>${STAR(best[s.id] || 0)}<div class="row"><button data-g="learn" data-s="${s.id}" class="pri">Learn</button><button data-g="play" data-s="${s.id}">Play along</button><button data-g="hear" data-s="${s.id}">Hear it</button></div></div>`).join('');
    $('how').innerHTML = [[.5, 'Slow'], [.75, 'Medium'], [1, 'Full speed']].map(([v, n]) => `<button data-v="${v}" aria-pressed="${v === speed}">${n}</button>`).join(''); UI.show('songs');
  }
  $('how').onclick = e => { const v = +e.target.dataset.v; if (!v) return; speed = v; open(); };
  $('songL').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.audio(); start(b.dataset.s, b.dataset.g); };

  function start(id, m) {
    if (Tutor.active) Tutor.finish(); UI.show(); UI.say(''); halt(); load(SONGS.find(s => s.id === id)); App.borrow(); App.lock = true; document.body.classList.add('game'); $('game').hidden = false; $('gT').textContent = song.name; laid = '';
    UI.gate = gate; UI.paint = paint; ({learn: () => learn(0), play: () => run('play'), hear: () => run('hear')})[m]();
  }
  function halt() { clearInterval(timer); timer = 0; if (chan && S.ctx) { Synth.hush(S.ctx, chan); chan.close(); } chan = null; pops = []; }
  function exit() { halt(); mode = ''; song = null; UI.gate = UI.paint = null; App.lock = false; document.body.classList.remove('game'); $('game').hidden = true; App.giveBack(); UI.say(''); UI.sync(); }
  $('gX').onclick = exit;
  function pause() { if (timer) { halt(); card('Paused', [['Start again', () => run(mode === 'hear' ? 'hear' : 'play')]]); mode = 'idle'; } }
  function card(text, btns, big = '') { $('gD').innerHTML = big; $('gD').append(text); $('gB').replaceChildren(...btns.map(([t, f, pri]) => { const b = document.createElement('button'); b.textContent = t; b.disabled = !f; b.onclick = f; if (pri) b.className = 'pri'; return b; })); }
  const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  function words() { // the words of this part, or its note names, with the current one marked
    const n = notes[Math.min(i, notes.length - 1)], p = parts[mode === 'learn' ? part : n.part]; $('gW').replaceChildren(...notes.slice(p.from, p.to).map((x, k) => { const e = document.createElement('span'); e.textContent = x.w || NAMES[x.m % 12]; const at = p.from + k; e.className = at < i ? 'done' : at === i ? 'now' : ''; return e; }));
    $('gBar').style.width = i / notes.length * 100 + '%';
  }

  // Learn: one part at a time, waiting as long as it takes
  function learn(p) { halt(); mode = 'learn'; part = p; i = parts[p].from; end = parts[p].to; last = 0; hint = 0; words(); steps(cam() ? 'Flick through the lit string.' : 'Swipe or tap the lit string.'); lay(); }
  function steps(t, done) { card(`Part ${part + 1} of ${parts.length}. ${t}`, [['Previous', part ? () => learn(part - 1) : null], ['Hear part', () => run('part')], done && part === parts.length - 1 ? ['Play along', () => run('play'), 1] : ['Next', part < parts.length - 1 ? () => learn(part + 1) : null, done]]); }
  function gate(s) {
    if (mode === 'learn') {
      const n = notes[i], now = performance.now(); if (i >= end) return true;
      if (s.g !== n.m) { if (cam()) return false; if (++hint > 2) { hint = 0; steps(`Look for the lit string, ${NAMES[n.m % 12]}.`); } return true; }
      if (now - last < (cam() ? 210 : 70)) return false; last = now; hint = 0; i++; pop(s, ''); words();
      if (i >= end) steps(part === parts.length - 1 ? 'That is the whole song! Practise it again, or play along.' : 'You played it! Repeat it as you like, or press Next.', true);
      return true;
    }
    if (mode === 'play') {
      const t = S.ctx.currentTime - lag() - t0 - (cam() ? .06 + Math.min(.06, App.stats.ms / 1000) : .01), W = Math.min(.26, .16 + .1 / speed * .75);
      const n = notes.find(x => !x.r && x.m === s.g && Math.abs(x.b * beatSec - t) < W); if (!n) return !cam();
      const d = t - n.b * beatSec; n.r = Math.abs(d) < .11 ? 'perfect' : 'good'; pop(s, n.r === 'perfect' ? 'Perfect' : d < 0 ? 'Early' : 'Late'); return true;
    }
    return mode !== 'hear' && mode !== 'part';
  }
  const pop = (s, t) => pops.push({x: (s.x1 + s.x2) / 2, y: s.y1, t, at: performance.now()});

  // Play along and Hear it share one clock
  function run(m) {
    halt(); if (S.ctx?.state !== 'running') { S.audio().then(ok => ok ? run(m) : card('Sound is off. Press the red bar, then try again.', [['Try again', () => run(m), 1]])); return; }
    const only = m === 'part' ? parts[part] : null; mode = m; beatSec = 60 / (song.bpm * speed); notes.forEach(n => { n.r = null; n.played = false; }); i = only ? only.from : 0; end = only ? only.to : notes.length;
    const b0 = only ? only.b0 : 0, lead = m === 'play' ? song.bar : 1; t0 = S.ctx.currentTime + .2 + (lead - b0) * beatSec; ci = b0 - lead; words();
    card(m === 'play' ? 'Play each string as its ring closes.' : 'Watch which strings light up.', m === 'part' ? [['Stop', () => learn(part)]] : [['Stop', () => { halt(); mode = 'idle'; menu(); }]]); lay();
    const k = S.knobs('d28'); chan = Synth.channel(S.ctx, S.M, m === 'play' ? 'd28' : 'd28', {...k, vol: .5, tone: .55, echoT: .3, pan: -.15}); const stopB = only ? only.b0 + partLen(only) : total;
    let cursor = 0; const tick = () => {
      const now = S.ctx.currentTime, to = now + .15 - t0;
      while (ci * beatSec < to && ci < stopB) { // count-in, then a simple accompaniment on every beat
        const at = t0 + ci * beatSec; if (ci < b0) { if (m === 'play') Synth.click(S.ctx, at, ci === b0 - lead); } else { const c = chords.find(c => ci >= c.b - .01 && ci < c.b + c.len - .01); if (c) { const r = 48 + (c.root + 12) % 12, first = Math.abs(ci - c.b) < .01, set = first ? [r - 12, r + 7] : [r + (c.minor ? 3 : 4), r + 7, r + 12]; set.forEach((n, j) => Synth.play(S.ctx, chan, n, first ? .4 : .2, at + j * .012, 'b' + j + first)); } }
        ci++;
      }
      if (m !== 'play') for (let k = i; k < end; k++) { const n = notes[k]; if (n.played || n.b * beatSec > to) continue; n.played = true; const s = str(n.m); Synth.play(S.ctx, S.liveChan(S.song.inst), n.m + shift(), .7, t0 + n.b * beatSec, 'h' + n.m); setTimeout(() => { if (s) { s.a = 1; s.u = .5; } }, Math.max(0, (t0 + n.b * beatSec - S.ctx.currentTime) * 1000)); }
      const t = now - lag() - t0; let c = i; while (c < end && (m === 'play' ? notes[c].r || t > notes[c].b * beatSec + .3 : t > notes[c].b * beatSec + .05)) { if (m === 'play' && !notes[c].r) notes[c].r = 'miss'; c++; }
      if (c !== i) { i = c; words(); }
      if (t > stopB * beatSec + .5) { halt(); if (m === 'play') score(); else if (m === 'part') learn(part); else { mode = 'idle'; menu(); } }
    }; timer = setInterval(tick, 25); tick();
  }
  const partLen = p => (parts[parts.indexOf(p) + 1]?.b0 ?? total) - p.b0;
  function menu(t = 'What next?', big) { card(t, [['Learn it', () => learn(0)], ['Play along', () => run('play'), 1], ['All songs', open]], big); lay(); }
  function score() {
    mode = 'idle'; const c = k => notes.filter(n => n.r === k).length, p = c('perfect'), g = c('good'), m = notes.length - p - g, v = (p + g * .6) / notes.length, n = stars(v), rec = n > (best[song.id] || 0);
    if (rec) { best[song.id] = n; try { localStorage.setItem(KEY, JSON.stringify(best)); } catch {} }
    res = {p, g, m, n}; $('gW').textContent = ''; menu(`${rec ? 'New best! ' : ''}${p} perfect, ${g} good, ${m} missed.${n < 2 && speed > .5 ? ' Try a slower speed in All songs.' : ''}`, STAR(n));
  }

  // Cues on the strings
  function paint(g, now) {
    const W = App.W, H = App.H, col = '#e8ff5a', mid = s => [(s.x1 + s.x2) / 2 * W, (s.y1 + s.y2) / 2 * H];
    const glow = (s, a, w) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(s.x1 * W, s.y1 * H); g.lineTo(s.x2 * W, s.y2 * H); g.stroke(); g.globalAlpha = 1; };
    const tag = (s, t) => { const [x, y] = mid(s); const fs = Math.max(17, Math.min(26, H * .31 / App.list.length)); g.font = `800 ${fs}px Gabarito, system-ui, sans-serif`; const w = g.measureText(t).width + fs * 1.2; g.fillStyle = col; g.beginPath(); g.roundRect(x - w / 2, y - fs * .8, w, fs * 1.6, fs * .8); g.fill(); g.fillStyle = '#17090c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + 1); };
    if (mode === 'learn' && i < end) { const n = notes[i], s = str(n.m), nx = i + 1 < end && notes[i + 1]; if (nx && nx.m !== n.m && str(nx.m)) glow(str(nx.m), .28, 5); if (s) { glow(s, .5 + .3 * Math.sin(now / 180), 14); glow(s, 1, 5); tag(s, NAMES[n.m % 12] + (nx && nx.m === n.m ? ' again' : '')); } }
    if (mode === 'play' && S.ctx) {
      const t = S.ctx.currentTime - lag() - t0, ahead = Math.max(1.1, 2 * beatSec); let first = true, shown = 0;
      for (let k = Math.max(0, i - 1); k < notes.length; k++) { const n = notes[k], d = n.b * beatSec - t; if (d > ahead || shown > 2) break; if (n.r || d < -.25) continue; const s = str(n.m); if (!s) continue; shown++; const [x, y] = mid(s), f = Math.max(0, d / ahead); if (first) { glow(s, .85, 6); tag(s, NAMES[n.m % 12]); first = false; } g.globalAlpha = 1 - f * .75; g.strokeStyle = d < .11 ? '#fff' : col; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 20 + 42 * f, 0, 7); g.stroke(); g.globalAlpha = 1; }
      const b = Math.floor(t / beatSec + .001); if (b < 0) { g.fillStyle = '#fff'; g.font = '800 90px Gabarito, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.min(song.bar, b + song.bar + 1) || 1, W / 2, H * .68); }
    }
    pops = pops.filter(p => now - p.at < 700); for (const p of pops) { const k = (now - p.at) / 700; g.globalAlpha = 1 - k; if (p.t) { g.fillStyle = '#fff'; g.font = '800 24px Gabarito, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.t, p.x * W, p.y * H - 28 - 26 * k); } g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(p.x * W, p.y * H, 18 + 34 * k, 0, 7); g.stroke(); g.globalAlpha = 1; }
  }
  let laidAt = 0; function frame(now) { if (song && now - laidAt > 400) { laidAt = now; lay(); } }
  return {open, start, exit, pause, frame, get active() { return !!song; }, get state() { return {mode, i, end, part, notes, t0, beatSec, res, lag: S.ctx ? lag() : 0}; }, set speed(v) { speed = v; }, stars};
})();
