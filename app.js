/* Air Strings stage: strings, hands, touch and drawing. Coordinates are 0..1 of the stage. */
const App = (() => {
  const $ = i => document.getElementById(i), song = Studio.song, cv = $('stage'), g = cv.getContext('2d'), video = $('cam');
  const SCALES = {major: ['Major', [0,2,4,5,7,9,11]], minor: ['Minor', [0,2,3,5,7,8,10]], pentmaj: ['Major pentatonic', [0,2,4,7,9], 'major'], pentmin: ['Minor pentatonic', [0,3,5,7,10], 'minor'], blues: ['Blues', [0,3,5,6,7,10], 'minor'], dorian: ['Dorian', [0,2,3,5,7,9,10]], mixo: ['Mixolydian', [0,2,4,5,7,9,10]], harm: ['Harmonic minor', [0,2,3,5,7,8,11]], chrom: ['Chromatic', [0,1,2,3,4,5,6,7,8,9,10,11], 'major']};
  const NOTES = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
  const tell = (t, d) => globalThis.UI?.event?.(t, d);
  let lock = false; // true while a song lesson owns the strings: they can be played but not moved
  let keep = null; // the player's own strings while the tutorial borrows the stage
  let W = 1, H = 1, strs = [], sid = 1, parts = [], hist = [];

  // Notes. A string remembers its step in the scale, so key and scale changes retune it.
  const sc = () => SCALES[song.scale], root = () => Synth.byId[song.inst].base + song.key + 12 * song.oct;
  const at = (sca, d) => sca[((d % sca.length) + sca.length) % sca.length] + 12 * Math.floor(d / sca.length);
  function notes(s) {
    if (s.m != null) return [s.m];
    const semi = at(sc()[1], s.d), r = root(); if (!s.ch) return [r + semi];
    const par = SCALES[sc()[2]]?.[1] || sc()[1], pc = ((semi % 12) + 12) % 12, oc = Math.floor(semi / 12), i = par.indexOf(pc);
    if (i < 0) return [r + semi, r + semi + 7, r + semi + 12];
    return [0, 4, 7, 9].map(k => r + 12 * oc + at(par, i + k));
  }
  function name(s) {
    const n = notes(s), a = NOTES[n[0] % 12]; if (!s.ch) return a + (Math.floor(n[0] / 12) - 1); if (n.length < 4) return a + '5';
    const t = (n[3] - n[0]) % 12, f = n[1] - n[0]; return a + (f === 6 ? '°' : t === 3 ? 'm' : '');
  }
  const allNotes = () => { const o = strs.flatMap(notes), n = 2 * sc()[1].length; for (let d = 0; d <= n; d++) o.push(root() + at(sc()[1], d)); for (const s of strs) if (s.m == null) for (let k = 1; k <= sc()[1].length; k++) o.push(...notes({...s, d: s.d + k})); return o; };
  const ref = () => Math.min(W, H * 1.15);
  const len = s => Math.hypot((s.x2 - s.x1) * W, (s.y2 - s.y1) * H);
  const toDeg = L => Math.round((1 - Math.min(1, Math.max(0, (L / ref() - .16) / .7))) * 2 * sc()[1].length);

  const snap = () => { hist.push(JSON.stringify(strs.map(({x1, y1, x2, y2, d, ch, id}) => ({x1, y1, x2, y2, d, ch, id})))); if (hist.length > 40) hist.shift(); };
  const add = o => { const s = {a: 0, u: .5, h: 0, hot: {}, ...o, id: 's' + Date.now() + sid++}; strs.push(s); return s; };
  function layout(kind) {
    snap(); strs = [];
    const n = sc()[1].length, set = {scale: Array.from({length: Math.min(8, n + 1)}, (_, i) => [i, 0]), pop: [[0, 1], [4 % n, 1], [5 % n, 1], [3 % n, 1]], fifties: [[0, 1], [5 % n, 1], [3 % n, 1], [4 % n, 1]], minor: [[5 % n, 1], [3 % n, 1], [0, 1], [4 % n, 1]], empty: []}[kind];
    const use = kind !== 'scale' && kind !== 'empty' && n !== 7 ? set.map(([d]) => { // chord degrees come from the parent scale
      const par = SCALES[sc()[2]][1], order = {pop: [0, 4, 5, 3], fifties: [0, 5, 3, 4], minor: [5, 3, 0, 4]}[kind]; return order; })[0].map(k => { const p = SCALES[sc()[2]][1][k]; let b = 0, bd = 99; sc()[1].forEach((v, i) => { if (Math.abs(v - p) < bd) { bd = Math.abs(v - p); b = i; } }); return [b, 1]; }) : set;
    use.forEach(([d, ch], i) => { const y = .2 + .6 * (use.length < 2 ? .5 : i / (use.length - 1)), l = kind === 'scale' ? .4 - .15 * i / use.length : .36; add({x1: .5 - l, x2: .5 + l, y1: 1 - y + .035, y2: 1 - y - .035, d, ch: !!ch}); });
    tell('layout'); Studio.save(); if (Studio.ctx) Studio.warm();
  }
  function undo() { const h = hist.pop(); if (h == null) return; strs = JSON.parse(h).map(s => ({a: 0, u: .5, h: 0, hot: {}, ...s})); Studio.save(); }
  function clear() { if (strs.length) { snap(); strs = []; Studio.save(); } }

  function pluck(s, v, u) {
    if (lock && globalThis.UI?.gate?.(s) === false) return; // in a song lesson, stray strings can stay silent
    for (const h of hands) if (h.pull?.s === s && !h.pull.bend) { h.pull.bend = true; tug(s, h.pull, h.pull.x, h.pull.y, .16); } // plucked by the other hand while held
    sound(s, notes(s), v, u);
    beat = 1; tell('pluck');
  }
  function sound(s, n, v, u, ham) {
    v = Math.min(1, Math.max(.12, v)); s.a = Math.max(s.a, .35 + v * .65); s.u = u; s.h = performance.now();
    const mx = s.x1 + (s.x2 - s.x1) * u, my = s.y1 + (s.y2 - s.y1) * u;
    Studio.pluck({s: s.id, n, v, p: (mx - .5) * .7, ...(ham && {h: 1}), ...(s.bend?.c && {c: [[0, s.bend.c]]})});
    if (!still) for (let i = 0; i < 6 + v * 12; i++) parts.push({x: mx * W, y: my * H, vx: (Math.random() - .5) * 260 * v, vy: (Math.random() - .7) * 260 * v, t: 1});
    if (parts.length > 160) parts.splice(0, parts.length - 160);
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let beat = 0;

  // Bending: pull a string sideways and its pitch rises, up to a step and a half, resting a little on each semitone.
  function tug(s, q, x, y, reach) {
    const x1 = s.x1 * W, y1 = s.y1 * H, rx = s.x2 * W - x1, ry = s.y2 * H - y1, L = Math.hypot(rx, ry) || 1, off = Math.abs((x - x1) * ry - (y - y1) * rx) / L, k = Math.min(3, Math.max(0, off - 5) / (ref() * reach) * 2);
    const c = 100 * (k - .13 * Math.sin(2 * Math.PI * k)); s.bend = {x, y, c}; s.a = Math.max(s.a, .1); Studio.bend(s.id, c); if (c > 60 && Studio.ringing(s.id)) tell('bend');
  }
  function slack(s) { if (!s.bend) return; s.bend = null; Studio.bend(s.id, 0); }

  // Tapping and hammer-ons: a finger set down on a string raises it by a step for each fret; lifting it pulls off again.
  const nut = s => s.x1 <= s.x2, frets = () => sc()[1].length, fretAt = k => .14 + .74 * (k - .5) / frets();
  const fret = (s, u, was) => { const n = frets(), f = ((nut(s) ? u : 1 - u) - .14) / .74 * n + .5; return was && Math.abs(f - was) < .7 ? was : Math.min(n, Math.max(1, Math.round(f))); };
  const downs = s => [...hands.map(h => h.tap), ...[...touch.values()].map(t => t.ham)].filter(q => q?.s === s);
  function hammer(q, v) { const s = q.s, f = fretAt(q.k); s.fret = q.k; sound(s, notes({...s, d: s.d + q.k}), v, nut(s) ? f : 1 - f, true); beat = 1; tell('hammer'); }
  function lift(q, off = true) { const s = q.s, o = downs(s).filter(x => x !== q).at(-1); s.fret = o ? o.k : 0; if (off && o?.k !== q.k && strs.includes(s) && Studio.ringing(s.id)) { if (o) hammer(o, .4); else sound(s, notes(s), .4, .5, true); } }
  const along = (s, x, y) => { const x1 = s.x1 * W, y1 = s.y1 * H, rx = s.x2 * W - x1, ry = s.y2 * H - y1, u = ((x - x1) * rx + (y - y1) * ry) / (rx * rx + ry * ry || 1), v = Math.min(1, Math.max(0, u)); return {u, d: Math.hypot(x1 + v * rx - x, y1 + v * ry - y)}; };
  // A pointing hand taps: its fingertip lands on a string, may slide along it, and lifts away. Very fast sweeps still pluck.
  function tapAt(h, p, now, dt) {
    const R = ref(), x = p[8].x, y = p[8].y, turning = curving(h, now), ok = pointing(p) && !h.point && !turning, q = h.tap;
    if (q) {
      if (ok) q.ok = now; const {u, d} = along(q.s, x, y);
      if (!strs.includes(q.s) || now - q.ok > 130 || d > R * .06 || u < -.03 || u > 1.03) { h.tap = null; h.last[q.s.id] = now; lift(q, now - q.at > 90 && !turning); return ok || turning; }
      if (ok) { const k = fret(q.s, u, q.k); if (k !== q.k) { q.k = k; hammer(q, .5); } } return true;
    }
    if (turning) return true; if (!ok || !h.prev || dt > .2) return false;
    const a = h.prev[8], sp = Math.hypot(x - a.x, y - a.y) / dt / R; if (sp > 5) return false; const slow = sp < .5; if (!slow) h.mv = now; else if (now - (h.mv || 0) > 150) return true; // must have just moved in
    let b = null, bd = 1e9; for (const s of strs) { if (s.m != null || held(s) || now - (h.last[s.id] || 0) < 100) continue; const c = cross(a.x, a.y, x, y, s), {u, d} = along(s, x, y); if ((c >= 0 || d < R * (slow ? .045 : .018)) && u > 0 && u < 1 && d < bd) { bd = d; b = {s, k: fret(s, u), at: now, ok: now}; } }
    if (b) { h.tap = b; hammer(b, .4 + Math.max(.8, sp) / 6); } return true;
  }

  // Where does the move a→b cross string s? Returns 0..1 along the string, or -1. Pixels.
  function cross(ax, ay, bx, by, s) {
    const x1 = s.x1 * W, y1 = s.y1 * H, rx = s.x2 * W - x1, ry = s.y2 * H - y1, dx = bx - ax, dy = by - ay, q = dx * ry - dy * rx; if (Math.abs(q) < 1e-6) return -1;
    const t = ((x1 - ax) * ry - (y1 - ay) * rx) / q, u = ((x1 - ax) * dy - (y1 - ay) * dx) / q; return t >= 0 && t <= 1 && u >= -.02 && u <= 1.02 ? Math.min(1, Math.max(0, u)) : -1;
  }
  function near(x, y, R) { // nearest end, or nearest point on a string
    let e = null, ed = R, b = null, bd = R * .8;
    for (const s of strs) {
      for (const k of [1, 2]) { const d = Math.hypot(s['x' + k] * W - x, s['y' + k] * H - y); if (d < ed) { ed = d; e = {s, k}; } }
      const x1 = s.x1 * W, y1 = s.y1 * H, rx = s.x2 * W - x1, ry = s.y2 * H - y1, u = Math.min(1, Math.max(0, ((x - x1) * rx + (y - y1) * ry) / (rx * rx + ry * ry || 1))), d = Math.hypot(x1 + u * rx - x, y1 + u * ry - y); if (d < bd) { bd = d; b = {s, u}; }
    }
    return {e, b};
  }
  const held = s => hands.some(h => h.grab?.s === s || (h.point?.on && h.point.s === s)) || [...touch.values()].some(t => t.grab?.s === s);
  function moveEnd(gr, x, y) { const s = gr.s; s['x' + gr.k] = Math.min(1, Math.max(0, x / W)); s['y' + gr.k] = Math.min(1, Math.max(0, y / H)); s.d = toDeg(len(s)); s.a = Math.max(s.a, .12); }
  function drop(gr) { const s = gr.s; if (!strs.includes(s) || held(s)) return; if (len(s) < ref() * .13) strs = strs.filter(x => x !== s); else { const fresh = s.fresh; s.fresh = 0; if (!Studio.recording) pluck(s, .4, .5); tell(fresh ? 'made' : 'resized'); } Studio.save(); if (Studio.ctx) Studio.warm(); }
  function stretch(a, b, ax, ay, bx, by) { if (strs.length >= 14) return; snap(); const s = add({x1: ax / W, y1: ay / H, x2: bx / W, y2: by / H, d: 0, ch: song.chord}); s.fresh = 1; s.d = toDeg(len(s)); a.grab = {s, k: 1}; b.grab = {s, k: 2}; a.free = b.free = a.pull = b.pull = null; }

  // Drawing a circle in the air with one pointing finger starts or finishes a loop. Follows the heading of the fingertip until it has turned all the way round.
  let spunAt = -1e9; const TURN = .74; // three quarters of the way round is enough
  const curving = (h, now) => { const c = h.circ; if (!(c?.turn > .55)) return false; const z = c.pts.at(-1), q = c.pts.find(q => now - q.t < 450); return !!q && q !== z && Math.abs(z.a - q.a) > .63; }; // still going round, not a straight slide or a tap
  function circleAt(h, p, now) {
    const R = ref(), {x, y} = p[8]; let c = h.circ;
    // The hand only has to look roughly like pointing, for most of the way: fingers that are not stretched out flat
    const from0 = i => Math.hypot(p[i].x - p[0].x, p[i].y - p[0].y), curled = [[12, 10], [16, 14], [20, 18]].filter(([t, k]) => from0(t) < from0(k) * 1.12 || from0(t) < from0(8) * .8).length;
    if (curled >= 2 && !h.point?.on) h.ptAt = now; else if (h.point?.on || now - (h.ptAt ?? -1e9) > 420) { h.circ = null; return; }
    if (!c) { h.circ = {pts: [{x, y, t: now, a: 0}], head: null}; return; }
    const z = c.pts.at(-1), dx = x - z.x, dy = y - z.y, d = Math.hypot(dx, dy);
    if (d < R * .022) { if (now - z.t > 450) h.circ = null; return; }
    const head = Math.atan2(dy, dx); let turn = c.head == null ? 0 : head - c.head; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (Math.abs(turn) > 1.9) { if (c.odd) h.circ = null; else c.odd = true; return; } c.odd = false; // one stray reading is skipped; a sharp corner is not a circle
    c.head = head; c.pts.push({x, y, t: now, a: z.a + turn}); while (now - c.pts[0].t > 3600) c.pts.shift();
    const last = c.pts.at(-1).a, k = c.pts.reduce((b, q, i) => Math.abs(last - q.a) > Math.abs(last - c.pts[b].a) ? i : b, 0), part = c.pts.slice(k); c.turn = Math.abs(last - c.pts[k].a) / 6.283; c.from = c.pts[k].t;
    if (c.turn < TURN || c.done) return;
    const mx = part.reduce((a, q) => a + q.x, 0) / part.length, my = part.reduce((a, q) => a + q.y, 0) / part.length, rs = part.map(q => Math.hypot(q.x - mx, q.y - my)), m = rs.reduce((a, b) => a + b, 0) / rs.length, sd = Math.sqrt(rs.reduce((a, b) => a + (b - m) ** 2, 0) / rs.length);
    if (m < R * .04 || m > R * .45 || sd > m * .45 || part.length < 5) return;
    c.done = true; if (now - spunAt < 1500) return; spunAt = now; globalThis.UI?.circle?.((now - c.from) / 1000);
  }

  // Hands. found: [[{x,y} × 21] ...] in stage pixels; now in ms.
  let hands = [];
  function track(found, now) {
    const pool = [...hands], R = ref();
    for (const p of found) {
      const cx = p[9].x, cy = p[9].y; let h = null, bd = R * .55; for (const q of pool) { const d = Math.hypot(q.cx - cx, q.cy - cy); if (d < bd) { bd = d; h = q; } }
      if (h) pool.splice(pool.indexOf(h), 1); else { h = {seen: now, prev: null, pinch: false, last: {}}; hands.push(h); }
      const palm = Math.max(Math.hypot(p[5].x - p[17].x, p[5].y - p[17].y), Math.hypot(p[0].x - p[9].x, p[0].y - p[9].y) * .62, 8), gap = Math.hypot(p[4].x - p[8].x, p[4].y - p[8].y) / palm;
      const was = h.pinch; h.pinch = !lock && (was ? gap < .52 : gap < .36); h.gap = gap;
      const mx = (p[4].x + p[8].x) / 2, my = (p[4].y + p[8].y) / 2, k = h.pinch && was ? .55 : 1; h.px = h.px == null ? mx : h.px + (mx - h.px) * k; h.py = h.py == null ? my : h.py + (my - h.py) * k;
      if (h.pinch && !was) { h.px = mx; h.py = my; h.tile = globalThis.UI?.tileAt?.(mx, my); const n = h.tile ? {} : near(mx, my, R * .085); const o = hands.find(q => q !== h && q.pinch && q.seen >= now - 100), close = o && Math.hypot(o.px - mx, o.py - my) < R * .45;
        // Two hands pinching close together always start a new string, even beside an old one
        if (h.tile) { /* holding a loop */ } else if (close && !o.free && !o.tile && now - o.since < 450) { if (o.grab) undo(); o.grab = o.pull = null; o.free = true; } h.since = now;
        if (h.tile) { /* holding a loop */ } else if (close && o.free) h.free = true; else if (n.e && !held(n.e.s)) { snap(); h.grab = n.e; } else if (n.b && !held(n.b.s)) h.pull = {...n.b, x: mx, y: my, bend: Studio.ringing(n.b.s.id)}; else h.free = true; h.off = 0; }
      if (!h.pinch && was) release(h);
      const dt = Math.max(8, now - h.seen) / 1000, prev = h.prev;
      if (!lock && !h.tile && (!h.pinch || (h.free && !hands.some(q => q !== h && q.pinch)))) circleAt(h, p, now); else h.circ = null;
      if (h.tile) UI.tileDrag(h.tile, h.px, h.py); else if (h.grab) moveEnd(h.grab, h.px, h.py); else if (h.pull) { h.pull.x = h.px; h.pull.y = h.py; if (h.pull.bend) tug(h.pull.s, h.pull, h.px, h.py, .16); }
      else if (h.pinch) { if (h.tap) { const q = h.tap; h.tap = null; lift(q); } if (h.point?.on) letGo(h); h.point = null; }
      else if (!lock && pointAt(h, p, now)) { if (h.tap) { const q = h.tap; h.tap = null; lift(q); } }
      else if (!lock && tapAt(h, p, now, dt)) { /* tapping with one finger */ }
      else if ((lock || gap > .5) && prev && dt < .2) for (const f of [8, 12, 16, 20, 4]) {
        const a = prev[f], b = p[f], sp = Math.hypot(b.x - a.x, b.y - a.y) / dt / R; if (sp < (lock ? .6 : .75)) continue;
        for (const s of strs) { if (held(s) || now - (h.last[s.id] || 0) < 130) continue; const u = cross(a.x, a.y, b.x, b.y, s); if (u >= 0) { h.last[s.id] = now; pluck(s, (lock ? .35 : .2) + (sp - .75) / 5.5, u); } }
      }
      h.prev = p; h.cx = cx; h.cy = cy; h.seen = now; h.pts = p;
    }
    for (const h of pool) if (now - h.seen > (h.pinch ? 260 : 140)) { release(h); hands = hands.filter(x => x !== h); }
    const fr = hands.filter(h => h.pinch && h.free); if (fr.length === 2 && fr.every(h => h.seen === now)) stretch(fr[0], fr[1], fr[0].px, fr[0].py, fr[1].px, fr[1].py);
  }
  // Pointing: index finger out, at least two of the other three curled in.
  function pointing(p) { const d = i => Math.hypot(p[i].x - p[0].x, p[i].y - p[0].y); return d(8) > d(6) * 1.12 && [[12, 10], [16, 14], [20, 18]].filter(([t, k]) => d(t) < d(k) * 1.08).length >= 2; }
  const endHeld = (s, k) => hands.some(h => (h.grab?.s === s && h.grab.k === k) || (h.point?.on && h.point.s === s && h.point.k === k)) || [...touch.values()].some(t => t.grab?.s === s && t.grab.k === k);
  const HOLD = 350, STILL = 900;
  // Point at an end dot and hold to pick it up; move to resize; hold still, or open the hand, to let go.
  function pointAt(h, p, now) {
    const R = ref(), x = p[8].x, y = p[8].y, ok = pointing(p), q = h.point;
    if (q?.on) {
      if (!ok) { if (now - q.ok > 160) letGo(h); return true; } // ends stay where they were last pointed
      q.ok = now; q.x += (x - q.x) * .5; q.y += (y - q.y) * .5; moveEnd(q, q.x, q.y);
      if (Math.hypot(q.x - q.rx, q.y - q.ry) > R * .03) { q.rx = q.x; q.ry = q.y; q.rt = now; q.moved = true; } else if (q.moved && now - q.rt > STILL) letGo(h);
      return true;
    }
    if (h.spent) { const {s, k} = h.spent; if (!strs.includes(s) || Math.hypot(s['x' + k] * W - x, s['y' + k] * H - y) > R * .12) h.spent = null; else return true; }
    if (!ok) { h.point = null; return false; }
    let e = null, bd = R * .075; for (const s of strs) for (const k of [1, 2]) { const d = Math.hypot(s['x' + k] * W - x, s['y' + k] * H - y); if (d < bd && !endHeld(s, k)) { bd = d; e = {s, k}; } }
    if (!e) { h.point = null; return false; }
    if (q?.s !== e.s || q.k !== e.k) h.point = {...e, t0: now};
    else if (now - q.t0 >= HOLD) { snap(); Object.assign(q, {on: true, ok: now, x: e.s['x' + e.k] * W, y: e.s['y' + e.k] * H, rt: now, rx: x, ry: y, moved: false}); }
    return false;
  }
  function letGo(h) {
    const {s, k} = h.point; h.point = null; h.spent = {s, k}; if (!strs.includes(s)) return;
    const L = len(s), min = ref() * .15; if (L < min) { const o = 3 - k, a = L > 1 ? Math.atan2((s['y' + k] - s['y' + o]) * H, (s['x' + k] - s['x' + o]) * W) : 0, f = Math.cos(a) * min / W, g = Math.sin(a) * min / H, q = v => Math.min(1, Math.max(0, v)); s['x' + k] = q(s['x' + o] + f); s['y' + k] = q(s['y' + o] + g); s.d = toDeg(len(s)); }
    if (!Studio.recording) pluck(s, .4, .5); tell('resized'); Studio.save(); if (Studio.ctx) Studio.warm();
  }
  function release(h) {
    if (h.tile) { UI.tileDrop(h.tile); h.tile = null; }
    if (h.point?.on) letGo(h); h.point = null; if (h.tap) { const q = h.tap; h.tap = null; lift(q); }
    if (h.grab) { const q = h.grab; h.grab = null; drop(q); }
    if (h.pull) { const {s, u, x, y} = h.pull, d = Math.hypot((s.x1 + (s.x2 - s.x1) * u) * W - x, (s.y1 + (s.y2 - s.y1) * u) * H - y) / ref(), bent = h.pull.bend; h.pull = null; if (bent) slack(s); else if (d > .02 && strs.includes(s)) pluck(s, .25 + d * 4, u); }
    h.free = false;
  }

  // Touch and mouse: one finger plays, two fingers stretch a string, a string's end can be dragged.
  const touch = new Map(), pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', async e => {
    try { cv.setPointerCapture(e.pointerId); } catch {} const [x, y] = pt(e), q0 = near(x, y, 30), n = lock ? {b: q0.b || (q0.e && {s: q0.e.s, u: .1})} : q0, t = {x, y, sx: x, sy: y, t: e.timeStamp, t0: e.timeStamp, last: {}, moved: 0, far: 0}, on = n.b?.s || n.e?.s, tap = !lock && on && on.m == null && (e.shiftKey || [...touch.values()].some(q => q.str === on || q.ham?.s === on)); touch.set(e.pointerId, t);
    if (Studio.ctx?.state !== 'running') Studio.audio();
    if (tap && !held(on)) { t.ham = {s: on, k: fret(on, along(on, x, y).u)}; hammer(t.ham, .6); return; }
    if (n.e && !held(n.e.s)) { snap(); t.grab = n.e; t.tap = n.e.s; } else if (n.b) { pluck(n.b.s, .6, n.b.u); t.last[n.b.s.id] = e.timeStamp; t.hit = 1; t.str = n.b.s; } else t.free = true;
    const fr = [...touch.values()].filter(q => q.free && !q.moved); if (!lock && fr.length === 2 && e.pointerType === 'touch') stretch(fr[0], fr[1], fr[0].x, fr[0].y, fr[1].x, fr[1].y);
  });
  cv.addEventListener('pointermove', e => {
    const t = touch.get(e.pointerId); if (!t) return;
    for (const c of (e.getCoalescedEvents?.() || []).concat(e)) {
      const [x, y] = pt(c), d = Math.hypot(x - t.x, y - t.y); if (d < 1) continue;
      if (t.grab) { if (t.tap && Math.hypot(x - t.sx, y - t.sy) < 8) continue; t.tap = null; moveEnd(t.grab, x, y); }
      else if (t.ham) { const k = fret(t.ham.s, along(t.ham.s, x, y).u, t.ham.k); if (k !== t.ham.k) { t.ham.k = k; hammer(t.ham, .5); } }
      else if (t.bend || (t.str && !lock && t.far < 10 && c.timeStamp - t.t0 > 110)) { t.bend = true; tug(t.str, t, x, y, .13); } // pressed, then moved: a bend, not a strum
      else { const dt = Math.max(1, c.timeStamp - t.t) / 1000; for (const s of strs) { if (c.timeStamp - (t.last[s.id] || -1e9) < 60) continue; const u = cross(t.x, t.y, x, y, s); if (u >= 0) { t.last[s.id] = c.timeStamp; t.hit = 1; pluck(s, .3 + d / dt / ref() / 7, u); } } t.far = Math.max(t.far, Math.hypot(x - t.sx, y - t.sy)); if (t.far > 14) t.str = null; if (Math.hypot(x - t.sx, y - t.sy) > 24) t.moved = 1; }
      t.x = x; t.y = y; t.t = c.timeStamp;
    }
  });
  const up = e => { const t = touch.get(e.pointerId); touch.delete(e.pointerId); if (t?.ham) lift(t.ham); if (t?.bend) slack(t.str); if (t?.grab) { if (t.tap) { hist.pop(); pluck(t.tap, .6, .1); } else drop(t.grab); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  // Drawing
  const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
  function drawHand(c, p, pinch, k = 1) { c.lineWidth = 2 * k; c.strokeStyle = '#ff4b3e'; c.beginPath(); for (const [a, b] of BONES) { c.moveTo(p[a].x, p[a].y); c.lineTo(p[b].x, p[b].y); } c.stroke(); c.fillStyle = '#e8ff5a'; for (let i = 0; i < 21; i++) { c.beginPath(); c.arc(p[i].x, p[i].y, (pinch && (i === 4 || i === 8) ? 6 : 3) * k, 0, 7); c.fill(); } }
  let lt = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - lt) / 1000 || 0); lt = now; g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round'; const col = Synth.byId[song.inst].color;
    for (const s of strs) {
      s.a *= Math.exp(-dt * 2.4); const x1 = s.x1 * W, y1 = s.y1 * H, x2 = s.x2 * W, y2 = s.y2 * H, L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L, ny = (x2 - x1) / L, pl = s.bend || hands.find(h => h.pull?.s === s)?.pull;
      const path = (amp) => { g.beginPath(); g.moveTo(x1, y1); if (pl) g.lineTo(pl.x, pl.y); else if (Math.abs(amp) > .3) for (let i = 1; i < 20; i++) { const u = i / 20, o = amp * (Math.sin(Math.PI * u) + .35 * Math.sin(3 * Math.PI * u + now * .02)); g.lineTo(x1 + (x2 - x1) * u + nx * o, y1 + (y2 - y1) * u + ny * o); } g.lineTo(x2, y2); g.stroke(); };
      const A = still ? 0 : s.a * Math.min(16, L * .05), w = Math.max(1.6, 4.6 - 1.4 * (s.d / sc()[1].length));
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = w + 5; path(0);
      g.strokeStyle = col; g.globalAlpha = .22 + .3 * s.a; g.lineWidth = w + 9 + 8 * s.a; path(A * Math.sin(now * .09));
      g.globalAlpha = .5; g.lineWidth = w; if (A > .5) { path(A); path(-A); } g.globalAlpha = 1; g.strokeStyle = '#fff7ea'; g.lineWidth = w * .8; path(A * Math.sin(now * .09));
      g.fillStyle = col; for (const [x, y] of [[x1, y1], [x2, y2]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
      for (const h of hands) if (h.point?.s === s) { const q = h.point, x = s['x' + q.k] * W, y = s['y' + q.k] * H, f = q.on ? 1 : Math.min(1, (now - q.t0) / HOLD); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI); g.stroke(); if (q.on) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); } }
      const press = downs(s), ready = press.length || [...touch.values()].some(t => t.str === s) || hands.some(h => h.pts && !h.pinch && !h.point && !lock && s.m == null && pointing(h.pts) && along(s, h.pts[8].x, h.pts[8].y).d < ref() * .1);
      if (ready && !lock) for (let k = 1; k <= frets(); k++) { const f = nut(s) ? fretAt(k) : 1 - fretAt(k), on = press.some(q => q.k === k); g.fillStyle = on ? '#e8ff5a' : '#fff'; g.beginPath(); g.arc(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, on ? 13 : 4.5, 0, 7); g.fill(); }
      if (s.bend?.c > 20) { const c = s.bend.c, k = Math.round(c / 100), tuned = k && Math.abs(c - k * 100) < 12, t = `+${tuned ? k : (c / 100).toFixed(1)}`; g.font = '800 18px Gabarito, system-ui, sans-serif'; g.fillStyle = tuned ? '#e8ff5a' : '#fff'; g.textAlign = 'center'; g.fillText(t, s.bend.x, s.bend.y - 44); }
      if (s.fret && press.length) continue; // the note name would cover the frets
      const t = name(s), mx = (x1 + x2) / 2, my = (y1 + y2) / 2; fs = Math.max(14, Math.min(26, H * .31 / strs.length)); g.font = `800 ${fs}px Gabarito, system-ui, sans-serif`; const tw = g.measureText(t).width + fs; g.fillStyle = '#17090c'; g.beginPath(); g.roundRect(mx - tw / 2, my - fs * .72, tw, fs * 1.44, fs * .72); g.fill(); g.fillStyle = s.a > .3 ? '#fff' : col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, mx, my + 1);
    }
    globalThis.UI?.paint?.(g, now);
    for (const h of hands) if (!h.circ?.done && h.circ?.turn > .3) { const q = h.pts[8]; g.strokeStyle = '#e8ff5a'; g.lineWidth = 6; g.beginPath(); g.arc(q.x, q.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.min(1, h.circ.turn / TURN) * 6.283); g.stroke(); }
    for (const h of hands) if (h.pts) drawHand(g, h.pts, h.pinch);
    g.fillStyle = col; parts = parts.filter(p => (p.t -= dt * 1.8) > 0); for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; g.globalAlpha = p.t; g.fillRect(p.x, p.y, 3, 3); } g.globalAlpha = 1;
    requestAnimationFrame(frame); globalThis.UI?.frame?.(now);
  }
  function size() { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width || 1; H = r.height || 1; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
  new ResizeObserver(size).observe(cv); size(); requestAnimationFrame(frame);

  // Camera and hand model
  const S2 = {cpu: null}; let model = null, lastV = -1, stats = {n: 0, run: 0, bad: 0, ms: 0, hands: 0};
  async function bytes(url, on) { const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); const out = []; for (const rd = r.body.getReader();;) { const {done, value} = await rd.read(); if (done) break; out.push(value); on(value.length); } return new Blob(out, {type: 'application/wasm'}); }
  async function loadModel(prog) {
    if (model) return; let got = 0; const on = n => prog(Math.min(1, (got += n) / 17.4e6));
    const [V, wasm, task] = await Promise.all([import('./vendor/vision.mjs'), bytes('vendor/vision_wasm_internal.wasm', on), bytes('vendor/hand_landmarker.task', on)]);
    let bin = URL.createObjectURL(wasm); try { await fetch(bin); } catch { bin = 'vendor/vision_wasm_internal.wasm'; }
    const fs = {wasmLoaderPath: new URL('vendor/vision_wasm_internal.js', location.href).href, wasmBinaryPath: bin}, buf = new Uint8Array(await task.arrayBuffer());
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), make = d => V.HandLandmarker.createFromOptions(fs, {baseOptions: {modelAssetBuffer: buf.slice(), delegate: d}, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .4, minHandPresenceConfidence: .4, minTrackingConfidence: .4});
    S2.iosCpu = ios; const first = ios || new URLSearchParams(location.search).has('cpu') ? 'CPU' : 'GPU'; S2.cpu = () => make(first === 'CPU' ? 'GPU' : 'CPU');
    try { model = await make(first); } catch (e) { const other = S2.cpu; S2.cpu = null; console.warn('Trying the other processor for tracking', e); model = await other(); }
  }
  async function camera(prog) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error('no camera'), {name: 'NoCameraApi'});
    const st = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 30}}});
    try { video.srcObject = st; await video.play(); await loadModel(prog); } catch (e) { st.getTracks().forEach(t => t.stop()); video.srcObject = null; throw e; }
    document.body.classList.add('cam'); st.getVideoTracks()[0].onended = () => camOff(); loop();
  }
  function camOff() { video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; hands.forEach(release); hands = []; document.body.classList.remove('cam'); globalThis.UI?.sync?.(); }
  // New camera frames are announced by requestVideoFrameCallback, but Safari can stop announcing them.
  // So the loop runs on the screen's own clock and falls back to the video's time when announcements dry up.
  let frameNew = false, frameAt = 0, turn = 0, lastRun = 0;
  function announce(me) { if (me !== turn || !video.requestVideoFrameCallback) return; video.requestVideoFrameCallback(() => { frameNew = true; frameAt = performance.now(); announce(me); }); }
  function loop(me) {
    if (!me) { me = ++turn; frameAt = 0; lastV = -1; announce(me); } if (!video.srcObject || me !== turn) return;
    const again = () => requestAnimationFrame(() => loop(me)), t0 = performance.now(), heard = t0 - frameAt < 250;
    if (video.videoWidth && (heard ? frameNew : video.currentTime !== lastV && t0 - lastRun > 28)) {
      frameNew = false; lastRun = t0;
      lastV = video.currentTime; const now = performance.now(); let r; try { r = model.detectForVideo(video, now); } catch (e) { if (++stats.bad === 12) { console.warn(e); stats.bad = 0; if (S2.cpu) { const mk = S2.cpu; S2.cpu = null; mk().then(m => model = m).catch(() => {}); } else { model = null; camOff(); globalThis.UI?.trackFail?.(e); return; } } return again(); } stats.bad = 0;
      const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(W / vw, H / vh), mirror = !$('cam').dataset.flat;
      const f = (r.landmarks || []).map(l => l.map(p => ({x: W / 2 + (mirror ? .5 - p.x : p.x - .5) * vw * k, y: H / 2 + (p.y - .5) * vh * k})));
      track(f, now);
      if (++stats.run === 25 && stats.ms > 90 && S2.cpu && !S2.iosCpu) { const mk = S2.cpu; S2.cpu = null; mk().then(m => { const old = model; model = m; old.close(); stats.ms = 0; }).catch(() => {}); } // slow graphics chip: the main processor is quicker
      stats.n++; stats.ms += (performance.now() - now - stats.ms) * .1; stats.hands = f.length;
    }
    again();
  }
  const plain = () => strs.map(({x1, y1, x2, y2, d, ch, id}) => ({x1, y1, x2, y2, d, ch, id}));
  const api = {SCALES, NOTES, layout, undo, clear, pluck, allNotes, track, camera, camOff, stats, drawHand, pointing, name, notes, get W() { return W; }, get H() { return H; }, get list() { return strs; }, get handsNow() { return hands; },
strings: () => keep || plain(), get lock() { return lock; }, set lock(v) { if (v) { hands.forEach(release); touch.clear(); } lock = v; }, borrow() { keep ||= plain(); hist = []; }, giveBack() { if (!keep) return; const k = keep; keep = null; hist = []; api.setStrings(k); Studio.save(); }, setStrings(a) { strs = a.map(s => ({a: 0, u: .5, h: 0, hot: {}, ...s})); }};
  return api;
})();
