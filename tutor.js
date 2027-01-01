/* Tutorial, shown each time the page is opened until it is closed. Each step notices when the player has done the move; the player goes on with Next and back with Previous. */
const Tutor = (() => {
  const $ = i => document.getElementById(i), S = Studio, still = matchMedia('(prefers-reduced-motion: reduce)').matches, mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const POSE = {pinch: [[-0.521,0.886],[-0.304,0.75],[-0.156,0.485],[-0.049,0.256],[0.011,0.065],[-0.412,0.205],[-0.281,0.009],[-0.14,-0.046],[-0.011,-0.065],[-0.559,0.137],[-0.491,-0.147],[-0.381,-0.329],[-0.27,-0.487],[-0.719,0.147],[-0.737,-0.171],[-0.705,-0.411],[-0.652,-0.621],[-0.876,0.226],[-0.995,-0.01],[-1.057,-0.173],[-1.088,-0.321]], open: [[0.17,1.91],[0.48,1.72],[0.71,1.4],[0.82,1.12],[0.88,0.9],[0.24,0.95],[0.25,0.61],[0.26,0.4],[0.27,0.23],[0.03,0.92],[-0.01,0.5],[-0.01,0.23],[0,0],[-0.15,0.97],[-0.22,0.56],[-0.21,0.29],[-0.19,0.06],[-0.35,1.09],[-0.47,0.8],[-0.54,0.61],[-0.58,0.43]], point: [[0.72,2.06],[0.42,1.86],[0.22,1.49],[0.24,1.19],[0.33,0.96],[0.23,1.05],[0.08,0.53],[0.02,0.24],[0,0],[0.48,1.08],[0.49,0.79],[0.51,1.13],[0.52,1.38],[0.72,1.16],[0.75,0.85],[0.7,1.16],[0.66,1.4],[0.93,1.26],[0.92,1.07],[0.83,1.25],[0.78,1.42]]};
  let steps = [], n = -1, count = 0, since = 0, done = false, practice = [], tipT;
  let fresh = true; // opens on every page load

  const STEP = {
    hands: {t: 'Show both hands', d: 'Prop the phone up and step back until both hands are in the picture.', ok: 'I can see both hands.', tip: 'Move back a little and face a light. Keep your palms towards the phone.', art: 'open2'},
    stretch: {t: 'Stretch a string', d: 'Touch thumb to finger on both hands, close together. Pull your hands apart, then let go.', ok: 'That is your first string.', on: 'made', tip: 'Start with the two pinches almost touching, and hold them for a moment before you pull.', art: 'stretch'},
    flick: {t: 'Flick it to play', d: 'Open your hand and sweep your fingers through the string, three times.', on: 'pluck', need: 3, ok: 'A faster flick plays louder.', tip: 'Flick quickly. Slow movements pass through without a sound.', art: 'flick', strings: 1},
    point: {t: 'Change its length', d: 'Point at the dot on one end until its ring fills. Move your finger, then open your hand.', on: 'resized', ok: 'Shorter is higher, longer is lower.', tip: 'Curl your other fingers in, and keep your fingertip on the dot while the ring fills.', art: 'point', strings: 1},
    bend: {t: 'Bend a note', d: 'Flick the string. While it rings, pinch it and pull it sideways.', on: 'bend', ok: 'Pull further for a higher note.', tip: 'Pinch right on the string soon after the flick, away from the end dots.', art: 'bend', strings: 1},
    tap: {t: 'Tap and hammer on', d: 'Point one finger and tap it down on the string, at different spots.', on: 'hammer', need: 3, ok: 'Lift off and the note drops back.', tip: 'Curl your other fingers in. Spots further right play higher.', art: 'tap', strings: 1},
    press: {t: 'Bend a note', d: 'Press a string and hold it for a moment, then slide up or down.', on: 'bend', ok: 'Slide further for a higher note.', tip: 'Keep still for a moment first, so it does not count as a swipe.', art: 'press', strings: 1},
    tap2: {t: 'Tap and hammer on', d: mouse ? 'Hold Shift and click along the string, at different spots.' : 'Hold the left of the string with one finger. Tap further along it with another.', on: 'hammer', need: 3, ok: 'Lift off and the note drops back.', tip: 'Dots along the string show where to tap.', art: 'tap2', strings: 1},
    swipe: {t: 'Swipe to play', d: mouse ? 'Hold the mouse button and drag across the strings, three times.' : 'Swipe a finger across the strings, three times.', on: 'pluck', need: 3, ok: 'A faster swipe plays louder.', tip: 'You can also tap a string.', art: 'swipe', strings: 3},
    two: {t: 'Add a string', d: 'Put two fingers down on an empty spot, spread them apart, then lift them.', on: 'made', ok: 'That is your own string.', tip: 'Start both fingers in a clear space, away from the other string.', art: 'two', strings: 1, clear: true},
    sets: {t: 'Choose more strings', d: 'Open String sets at the top left and pick one.', on: 'layout', ok: 'You can swap sets at any time.', spot: 'layout', art: 'swipe', strings: 3},
    drag: {t: 'Change its length', d: 'Drag the dot at the end of a string, then let go.', on: 'resized', ok: 'Shorter is higher, longer is lower.', tip: 'Start right on the round dot at either end.', art: 'drag', strings: 1},
    inst: {t: 'Change instrument', d: 'Slide the instrument row and tap a new one. Then play a string to hear it.', on: 'pluck', gate: () => S.song.inst !== step().was, ok: 'There are 13 to try.', spot: 'insts', strings: 1},
    record: {t: 'Record yourself', d: 'Tap Record and wait for the count of four. Play something, then tap Stop.', on: 'take', ok: 'Here is what you played.', spot: 'rec', tip: 'Nothing is saved until you play at least one note after the count.', strings: 1},
    loop: {t: 'Make a loop', d: 'Draw a circle in the air with one finger. After the count, play a few notes, then circle again.', on: 'loop', ok: 'It repeats in the corner while you play on. Tap it to pause.', tip: 'Any size or speed works. Keep your other fingers curled in. You can also press Loop below.', art: 'loop', strings: 1},
    loop2: {t: 'Make a loop', d: 'Press Loop. After the count, play a few notes, then press it again.', on: 'loop', ok: 'It repeats in the corner while you play on. Tap it to pause.', spot: 'loopB', strings: 1},
    end: {t: 'You are ready to play', d: 'Tap Songs to learn a famous tune. Tap the microphone to sing, and open Studio to save your music. Tap ? to see this again.', spot: 'songsB', last: true}
  };
  const PATH = {cam: ['hands', 'stretch', 'flick', 'bend', 'tap', 'point', 'inst', 'loop', 'record', 'end'], touch: ['swipe', mouse ? 'sets' : 'two', 'press', 'tap2', 'drag', 'inst', 'loop2', 'record', 'end']};
  const step = () => steps[n];

  function start(kind) { if (n >= 0) finish(); fresh = false; App.borrow(); App.setStrings([]); UI.say(''); steps = PATH[kind].map(k => ({k, ...STEP[k]})); $('tut').hidden = false; go(0); }
  function halt() { if (S.recording) { const k = S.tracks.length; S.stop(); practice.push(...S.tracks.slice(k)); } else if (S.playing) S.stop(); }
  function go(i) {
    clearTimeout(tipT); halt(); n = i; count = 0; since = 0; done = false; const s = step(); if (!s) return finish();
    s.was = S.song.inst; const side = App.W > App.H * 1.6; if (s.strings && (s.clear || !App.list.length)) App.setStrings(Array.from({length: s.strings}, (_, j) => ({x1: (side ? .56 : .16) + j * .02, x2: (side ? .95 : .84) - j * .02, y1: (s.strings > 1 ? .8 : s.clear ? .88 : .7) - j * .13, y2: (s.strings > 1 ? .74 : s.clear ? .82 : .64) - j * .13, d: j * 2, ch: false, id: 'tut' + j + Date.now()})));
    if (S.ctx) S.warm();
    const real = steps.length - 1; $('tutN').textContent = s.last ? 'Finished' : `Step ${n + 1} of ${real}`; $('tutBar').style.width = Math.min(100, n / real * 100) + '%'; $('tutT').textContent = s.t; $('tutD').textContent = s.d; $('tutD').className = '';
    $('tutNext').textContent = s.last ? 'Start playing' : 'Next'; $('tutNext').className = s.last ? 'pri' : ''; $('tutPrev').disabled = !n; $('tutArt').hidden = !s.art;
    document.querySelectorAll('.spot').forEach(e => e.classList.remove('spot')); if (s.spot) $(s.spot).classList.add('spot');
    if (s.tip) tipT = setTimeout(() => { if (!done) { $('tutD').textContent = s.tip; } }, 14000);
  }
  function good() { const s = step(); done = true; clearTimeout(tipT); $('tutD').textContent = s.ok + ' Try it again, or press Next.'; $('tutD').className = 'ok'; $('tutNext').className = 'pri'; $('tutBar').style.width = (n + 1) / (steps.length - 1) * 100 + '%'; }
  function event(type, d) {
    const s = step(); if (!s) return;
    if (type === 'take') { practice.forEach(t => t.solo = false); practice.push(...d); if (s.on !== type) return; // play the take back by itself
      d.forEach(t => t.solo = true); S.seek(d[0].at ?? d[0].start * S.beat()); S.start(false).catch(() => {}); return good(); }
    if (type === 'loop') practice.push(...d);
    if (done || s.on !== type || (s.gate && !s.gate())) return;
    if (++count < (s.need || 1)) { $('tutD').textContent = `${s.d} ${s.need - count} more.`; return; }
    good();
  }
  function finish() { // the practice take goes, and the player's own strings come back
    clearTimeout(tipT); halt(); n = -1; $('tut').hidden = true; document.querySelectorAll('.spot').forEach(e => e.classList.remove('spot'));
    for (const t of practice) if (S.tracks.includes(t)) S.remove(t); practice = []; S.seek(0); App.giveBack(); UI.tracks(); UI.sync();
  }
  $('tutNext').onclick = () => go(n + 1); $('tutPrev').onclick = () => { if (n > 0) go(n - 1); }; $('tutX').onclick = finish;

  // Small moving pictures of each gesture
  const cv = $('tutArt'), c = cv.getContext('2d'), RATIO = Math.min(2, devicePixelRatio || 1); cv.width = 132 * RATIO; cv.height = 104 * RATIO; c.scale(RATIO, RATIO);
  const ease = t => t * t * (3 - 2 * t), clamp = v => Math.max(0, Math.min(1, v));
  function hand(pose, x, y, size, flip = 1, pinch) { const p = POSE[pose].map(([a, b]) => ({x: x + a * size * flip, y: y + b * size})); App.drawHand(c, p, pinch, .62); }
  function str(x1, y1, x2, y2, a = 0, t = 0) { c.strokeStyle = '#fff7ea'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + a * Math.sin(t * 40), x2, y2); c.stroke(); c.fillStyle = '#ff5a4a'; for (const [x, y] of [[x1, y1], [x2, y2]]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } }
  function pulled(x, y) { c.strokeStyle = '#fff7ea'; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(8, 42); c.lineTo(x, y); c.lineTo(124, 38); c.stroke(); c.fillStyle = '#ff5a4a'; for (const [a, b] of [[8, 42], [124, 38]]) { c.beginPath(); c.arc(a, b, 5, 0, 7); c.fill(); } }
  function tip(x, y) { c.fillStyle = '#ffffff40'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); }
  const ART = {
    open2(t) { const o = still ? 0 : Math.sin(t * 6.28) * 3; hand('open', 38, 26 + o, 30, 1); hand('open', 94, 26 - o, 30, -1); },
    stretch(t) { const k = ease(clamp((t - .15) / .5)), x1 = 60 - 26 * k, x2 = 72 + 26 * k; if (k > .02) str(x1, 52, x2, 46); hand('pinch', x1, 52, 30, 1, true); hand('pinch', x2, 46, 30, -1, true); },
    flick(t) { const k = ease(clamp((t - .1) / .35)), y = 6 + 52 * k, hit = clamp((t - .27) / .7); str(8, 62, 124, 52, t > .27 ? 9 * (1 - hit) : 0, t); hand('open', 66, y, 30); },
    point(t) { const w = clamp(t / .3), k = ease(clamp((t - .35) / .45)), x = 104 - 44 * k; str(12, 40, x, 32); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, 32, 11, -1.57, -1.57 + w * 6.28); c.stroke(); hand('point', x, 34, 30); },
    bend(t) { const k = ease(clamp((t - .15) / .4)) * (t > .85 ? 0 : 1), y = 40 + 34 * k; pulled(66, y); hand('pinch', 66, y, 30, 1, true); },
    press(t) { const k = ease(clamp((t - .25) / .4)) * (t > .85 ? 0 : 1), y = 40 + 34 * k; pulled(66, y); if (t < .85) tip(66, y); },
    tap(t) { const n = t < .5 ? 0 : 1, q = (t * 2) % 1, y = 52 - 22 * Math.abs(Math.cos(q * 3.14)); str(8, 56, 124, 50, 5 * (1 - q), t); hand('point', 48 + n * 34, y, 28); },
    tap2(t) { const n = t < .5 ? 0 : 1, q = (t * 2) % 1; str(8, 56, 124, 50, 0, t); tip(28, 55); if (q > .25 && q < .85) tip(68 + n * 30, 53 - n); },
    loop(t) { const a = clamp((t - .05) / .7) * 6.283 - 1.571, x = 58 + 22 * Math.cos(a), y = 34 + 22 * Math.sin(a); c.strokeStyle = '#e8ff5a'; c.lineWidth = 4; c.beginPath(); c.arc(58, 34, 22, -1.571, a); c.stroke(); hand('point', x, y, 26); },
    swipe(t) { const k = ease(clamp((t - .05) / .5)), y = 8 + 88 * k; [28, 52, 76].forEach((v, i) => { const h = (y - v) / 60; str(12 + i * 5, v + 4, 120 - i * 5, v - 4, h > 0 && t < .95 ? 7 * (1 - clamp((t - .1 - i * .12) / .7)) : 0, t); }); if (t < .7) tip(66, y); },
    two(t) { const k = ease(clamp((t - .15) / .5)), a = 58 - 36 * k, b = 74 + 36 * k; if (k > .02) str(a, 58, b, 48); if (t < .85) { tip(a, 58); tip(b, 48); } },
    drag(t) { const k = ease(clamp((t - .15) / .6)), x = 116 - 46 * k; str(14, 58, x, 50); tip(x, 50); }
  };
  function frame(now) {
    if (n < 0) return; const s = step();
    if (s.k === 'hands' && !done) { if (App.handsNow.length > 1) { since ||= now; if (now - since > 700) good(); } else since = 0; }
    if (s.art && !document.hidden) { c.clearRect(0, 0, 132, 104); ART[s.art](still ? .62 : (now / 2200) % 1); }
  }
  return {start, finish, event, frame, get due() { return fresh; }, get active() { return n >= 0; }, get step() { return step()?.k; }};
})();
window.UI = {event: Tutor.event}; // ui.js adds the rest
