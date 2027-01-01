/* Controls: dock, sheets, tracks, export, start screen. */
window.UI ||= {};
// A browser can hold an older index.html than these scripts. If so, fetch the matching page once.
const BUILD = '10';
if (document.querySelector('meta[name=build]')?.content !== BUILD) { let again; try { again = sessionStorage.getItem('build') === BUILD; sessionStorage.setItem('build', BUILD); } catch { again = true; } if (!again) location.replace(location.pathname + '?b=' + BUILD); }
{
  const $ = i => document.getElementById(i), S = Studio, song = S.song, cap = s => Math.round(s * 100) + '%';
  const I = d => `<svg viewBox="0 0 20 20"><path d="${d}"/></svg>`, PLAY = I('M5 3l12 7-12 7z'), STOP = I('M4 4h12v12H4z'), BACK = I('M4 3h3v14H4zM17 3v14L7 10z');
  const inClaude = window.top !== window;
  let toastT, msgT;
  function toast(t, act, fn) { const el = $('toast'), b = el.querySelector('button'); el.querySelector('span').textContent = t; b.hidden = !act; b.textContent = act || ''; b.onclick = () => { el.hidden = true; fn(); }; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, act ? 7000 : 4500); }
  function msg(t, ms) { $('msg').innerHTML = t ? '<span></span>' : ''; if (t) $('msg').firstChild.textContent = t; clearTimeout(msgT); if (ms) msgT = setTimeout(() => msg(''), ms); }

  // Instruments
  $('insts').innerHTML = Synth.INST.map(i => `<button data-i="${i.id}" style="--c:${i.color}"><span>${i.name}</span><small>${i.maker}, ${i.fam.toLowerCase()}</small></button>`).join('');
  $('insts').onclick = e => { const b = e.target.closest('button'); if (!b) return; song.inst = b.dataset.i; sync(); S.save(); b.scrollIntoView({inline: 'center', block: 'nearest', behavior: 'smooth'}); S.audio().catch(() => {}); };
  const KN = [['vol', 'Level'], ['tone', 'Tone'], ['drive', 'Drive'], ['sustain', 'Sustain'], ['room', 'Room'], ['echo', 'Echo']];
  function drawKnobs() {
    const k = S.knobs(song.inst); $('soundT').textContent = Synth.byId[song.inst].maker + ' ' + Synth.byId[song.inst].name;
    $('knobs').innerHTML = KN.map(([id, n]) => `<label>${n} <output>${cap(k[id])}</output><input type="range" id="k-${id}" min="0" max="1" step=".01" value="${k[id]}"></label>`).join('');
    $('knobs').oninput = e => { const id = e.target.id.slice(2); k[id] = +e.target.value; e.target.previousElementSibling.textContent = cap(k[id]); S.applyKnobs(); };
  }
  $('resetB').onclick = () => { delete song.knobs[song.inst]; drawKnobs(); S.applyKnobs(); };
  $('key').innerHTML = App.NOTES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  $('scale').innerHTML = Object.entries(App.SCALES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
  $('mic').innerHTML = Synth.MICS.map(m => `<option value="${m.id}">${m.name}: ${m.note.toLowerCase()}</option>`).join('');
  const bind = (id, get, set) => { $(id).onchange = e => { set(e.target.value); sync(); S.applyKnobs(); if (S.ctx) S.warm(); }; bind.all.push(() => { if (document.activeElement !== $(id) || $(id).tagName === 'SELECT') $(id).value = get(); }); }; bind.all = [];
  bind('key', () => song.key, v => song.key = +v); bind('scale', () => song.scale, v => song.scale = v); bind('oct', () => song.oct, v => song.oct = +v); bind('chord', () => +song.chord, v => song.chord = v === '1');
  bind('bpm', () => song.bpm, v => { song.bpm = Math.min(220, Math.max(40, Math.round(+v) || 96)); $('bpm').value = song.bpm; }); bind('beats', () => song.beats, v => song.beats = +v); bind('loop', () => song.loop, v => song.loop = +v); bind('quant', () => song.quant, v => song.quant = +v);
  $('mic').onchange = e => { song.vox.mic = e.target.value; if (S.mic) S.openMic(); S.save(); };
  for (const [id, k] of [['vroom', 'room'], ['vecho', 'echo']]) $(id).oninput = e => { song.vox[k] = +e.target.value; $(id + 'O').textContent = cap(song.vox[k]); S.monitor(); S.save(); };

  let taps = []; $('tap').onclick = () => { const n = performance.now(); if (n - taps.at(-1) > 2000) taps = []; taps.push(n); taps = taps.slice(-6); if (taps.length > 2) { song.bpm = Math.min(220, Math.max(40, Math.round(60000 * (taps.length - 1) / (n - taps[0])))); $('bpm').value = song.bpm; S.applyKnobs(); } };
  const tog = (id, k, after) => $(id).onclick = () => { song[k] = !song[k]; sync(); S.save(); after?.(); };
  tog('clickB', 'click'); tog('countB', 'countIn'); tog('phones', 'phones', () => { if (S.mic) S.openMic(); }); tog('hear', 'hear', () => S.monitor());
  $('sync').onclick = async () => { if (S.playing) S.stop(); $('sync').disabled = true; $('syncN').textContent = 'Playing six clicks. Hold still for three seconds.'; try { const l = await S.calibrate(); $('syncN').textContent = l == null ? 'The microphone could not hear the clicks. Unplug headphones, turn the volume up, and try again.' : `Done. Your voice is moved ${l} ms earlier so that it lands on the beat.`; } catch { $('syncN').textContent = 'The microphone is not available here.'; } $('sync').disabled = false; };

  // Transport
  $('playB').onclick = () => S.playing ? S.stop() : S.pos > .05 && S.pos >= S.length() - .05 ? S.seek(0) : S.start(false).catch(() => toast('Sound is off. Press the red bar at the top.'));
  $('rec').onclick = async () => {
    if (S.recording) { const n = S.tracks.length; S.stop(); const m = S.tracks.length - n; if (Tutor.active && m) UI.event('take', S.tracks.slice(n)); else if (m) { const t = S.tracks.slice(n), v = t.find(x => x.kind === 'voice'); toast(v?.hot ? 'Take saved, but the voice was too loud and distorted.' : v?.quiet ? 'Take saved, but the voice is very quiet.' : 'Take saved.', 'Discard', () => { t.forEach(x => S.remove(x)); drawTracks(); }); } else toast('Nothing was played, so no take was saved.'); drawTracks(); return; }
    msg(''); try { await S.start(true); } catch (e) { if (e.name === 'SoundError') { sync(); return toast('Sound is off, so nothing can be recorded. Press the red bar at the top first.'); } song.sing = false; sync(); toast(micErr(e)); }
  };
  const micErr = () => inClaude ? 'The microphone is blocked here. Paste this page’s link into Safari or Chrome to sing.' : 'The microphone is not available. Allow it in the browser’s site settings, then try again.';
  $('sing').onclick = async () => { if (S.recording) return toast('Stop recording first.'); if (song.sing && S.mic) { song.sing = false; S.closeMic(); } else { try { await S.openMic(); song.sing = true; msg(song.phones ? 'Wear wired headphones so the mic hears only you. No headphones? Switch that off in Studio.' : 'Your voice will be recorded with the next take.', 6000); } catch (e) { song.sing = false; toast(micErr(e)); } } sync(); S.save(); };

  // Stage tools
  $('layout').onchange = e => { if (e.target.value) App.layout(e.target.value); e.target.value = ''; };
  $('undoB').onclick = App.undo; $('clearB').onclick = () => { App.clear(); toast('Strings cleared.', 'Undo', App.undo); };
  $('camB').onclick = () => document.body.classList.contains('cam') ? App.camOff() : camOn();
  async function camOn() {
    $('help').hidden = true; msg('Starting the camera…');
    try { await App.camera(p => msg(p < 1 ? `Loading hand tracking, ${Math.round(p * 100)}%` : 'Starting hand tracking…')); msg('Prop the phone up and show both hands. Pinch and pull to stretch a string. To resize one, point at an end dot, hold for a moment, then move.', 12000); sync(); if (S.ctx?.state !== 'running') S.audio(); }
    catch (e) { console.warn(e); msg(''); sync(); camHelp(e.name, e); return false; }
    if (Game.active) msg('Flick your fingers through the lit string.', 5000); else if (Tutor.due) Tutor.start('cam'); return true;
  }
  const touchHint = () => { if (Tutor.due) Tutor.start('touch'); else msg('Swipe across the strings. Hold two fingers down and spread them to add a string. Drag an end dot to make a string longer or shorter.', 8000); };
  function camHelp(why, err) {
    const ios = S.IOS, inApp = inClaude || /Instagram|FBAN|FBAV|Line\//.test(navigator.userAgent), blocked = /NotAllowed|Security|NoCameraApi/.test(why);
    const [t, steps] = !blocked ? why === 'NotFoundError' ? ['No camera was found', ['This device has no camera that the browser can use.']] : /NotReadable|Abort/.test(why) ? ['The camera is busy', ['Close other apps that use the camera, such as FaceTime or the Camera app.', 'Then press Try again.']] : ['Hand tracking did not load', ['Reload this page and try again.', 'If it happens again, send a screenshot of this message.']]
      : inApp ? ['The camera is blocked in this view', [inClaude ? 'The Claude phone app does not give pages the camera or microphone.' : 'This app does not give pages the camera.', `Copy this page’s link and paste it into the address bar of ${ios ? 'Safari' : 'Chrome'}. Tapping the link can bring you back to the app.`, 'If you are already in a browser, allow the camera when asked, then press Try again.']]
      : ios ? ['The camera is blocked', ['Tap the button at the left of Safari’s address bar, then Website Settings, and set Camera to Allow.', 'If it is not there, open the iPhone’s Settings, then Apps, Safari, Camera.', 'Reload this page.']]
      : ['The camera is blocked', ['Tap the icon at the left of the address bar, then Permissions, and allow Camera.', 'Reload this page.']];
    $('helpT').textContent = t; $('helpL').replaceChildren(...steps.map(x => Object.assign(document.createElement('li'), {textContent: x}))); $('helpE').textContent = blocked || why === 'NotFoundError' ? '' : 'Details: ' + String(err?.message || err || why).slice(0, 160); $('help').hidden = false; $('helpR').focus();
  }
  $('helpR').onclick = () => { S.audio(); camOn(); }; $('helpX').onclick = () => { $('help').hidden = true; touchHint(); };

  // Sound: a bar that stays until sound is really running
  let tries = 0; $('sndB').onclick = async () => { const ok = ++tries > 1 ? await S.rebuild() : await S.audio(); if (ok) { tries = 0; testSound(); } sync(); };
  function testSound() { const c = S.liveChan(song.inst), b = Synth.byId[song.inst].base; [0, 4, 7, 12].forEach((n, i) => Synth.play(S.ctx, c, b + n, .8, S.ctx.currentTime + .05 + i * .22, 'test' + i)); }
  $('testB').onclick = async () => { const ok = await S.audio(); if (ok) testSound(); $('testN').textContent = ok ? 'Four notes are playing now. If you hear nothing, turn the volume up while they play, check the silent switch, and check that sound is not going to Bluetooth headphones.' : 'The phone is holding the sound back. Close any call or other audio app, then press the red bar at the top.'; sync(); };

  // Sheets
  // Loops: small round pictures in a corner of the stage. Tap or pinch one to pause it, drag to use another corner.
  const LOOPI = I('M6 4h8a5 5 0 0 1 0 12h-3v2.500L6.500 15l4.500-3.500V14h3a3 3 0 0 0 0-8H6a3 3 0 0 0-2.200 5l-1.500 1.400A5 5 0 0 1 6 4z'.replace(/(\.\d)00/g, '$1')); $('loopB').innerHTML = LOOPI + '<span>Loop</span>';
  const say = (t, ms) => { if (!Tutor.active) msg(t, ms); };
  async function loopNow(circled) {
    if (Game.active || !$('intro').hidden) return; show(); let r; try { r = await S.loopPress(circled); } catch { return toast('Sound is off. Press the red bar at the top first.'); }
    if (r === 'count') say(song.loop ? `Get ready. Play for ${song.loop} bar${song.loop > 1 ? 's' : ''} after the count.` : `Get ready. Play a few notes after the count, then ${circled ? 'draw a circle again' : 'press Loop again'}.`, 9000);
    else if (r === 'busy') { if (!circled) toast('Stop recording first.'); } else if (r === 'full') toast('Eight loops is the most. Delete one to add another.'); else if (r === 'empty') { msg(''); toast('Nothing was played, so no loop was made.'); } else if (r === 'cancelled') msg('');
  }
  $('loopB').onclick = () => loopNow(false); UI.circle = s => loopNow(s);
  S.onloop = made => { if (!made) { msg(''); return toast('Nothing was played, so no loop was made.'); } say(`Loop ${S.loops().size} is playing. Keep playing over it, or make another.`, 5000); UI.event('loop', made); };
  const box = $('loops'); let tileKey = ''; const seen = new Set();
  function flip(g) { const ts = S.loops().get(g); if (!ts) return; if (!S.playing) { ts.forEach(t => t.mute = false); S.start(false, 'on').catch(() => toast('Sound is off. Press the red bar at the top first.')); } else { const m = !ts[0].mute; ts.forEach(t => t.mute = m); } ts.forEach(S.refresh); }
  function tiles() {
    const L = S.loops(), c = Tutor.active && !/b/.test(song.corner || '') ? 'br' : song.corner || 'tr', key = [...L].map(([g, t]) => g + t.map(x => x.inst + x.ev.length + !!x.mute)).join() + c + S.playing;
    if (key === tileKey) return; tileKey = key; box.className = c;
    box.replaceChildren(...[...L].map(([g, ts], i) => {
      const d = document.createElement('div'), n = ts[0].loop, off = ts[0].mute || !S.playing; d.className = 'loop' + (off ? ' off' : '') + (seen.has(g) ? '' : ' new'); seen.add(g); d.dataset.g = g; d.style.setProperty('--c', Synth.byId[ts[0].inst].color);
      d.innerHTML = `<button class="t" aria-pressed="${!off}" aria-label="Loop ${i + 1}, ${ts.map(t => t.name).join(' and ')}, ${n} bar${n > 1 ? 's' : ''}. ${off ? 'Play' : 'Pause'}"><canvas width="128" height="128"></canvas></button><button class="x" aria-label="Delete loop ${i + 1}">${I('M5 3.6L3.6 5l5 5-5 5L5 16.4l5-5 5 5 1.4-1.4-5-5 5-5L15 3.6l-5 5z')}</button>`;
      d.querySelector('.x').onclick = () => { const back = S.dropLoop(g); toast('Loop deleted.', 'Undo', back); }; d.querySelector('.t').onclick = e => { if (!e.detail) flip(g); }; return d; }));
  }
  function drawTiles() { // each note is a dot on a dial; the hand shows where the loop is
    const L = S.loops(), now = S.playing ? S.ctx.currentTime - S.t0 : 0;
    for (const d of box.children) { const ts = L.get(d.dataset.g), c = d.querySelector('canvas'), x = c.getContext('2d'); if (!ts) continue; const len = ts[0].loop * song.beats, p = (((now / S.beat()) % len) + len) % len / len, off = d.classList.contains('off'); x.clearRect(0, 0, 128, 128);
      x.lineWidth = 9; x.strokeStyle = '#ffffff33'; x.beginPath(); x.arc(64, 64, 55, 0, 7); x.stroke(); if (!off) { x.strokeStyle = '#fff'; x.beginPath(); x.arc(64, 64, 55, -1.571, -1.571 + p * 6.283); x.stroke(); }
      const all = ts.flatMap(t => t.ev.flatMap(e => e.n)), lo = Math.min(...all), hi = Math.max(...all, lo + 1); for (const t of ts) for (const e of t.ev) { const a = e.b / len * 6.283 - 1.571, r = 22 + 20 * (e.n[0] - lo) / (hi - lo), hit = !off && ((p - e.b / len + 1) % 1) * len < .4; x.fillStyle = off ? '#ffffff80' : hit ? '#fff' : Synth.byId[t.inst].color; x.beginPath(); x.arc(64 + r * Math.cos(a), 64 + r * Math.sin(a), hit ? 11 : 7, 0, 7); x.fill(); } }
  }
  // Coordinates are stage pixels, shared by fingers on the glass and pinches on camera
  UI.tileAt = (x, y) => { if (Game.active) return null; const v = $('stage').getBoundingClientRect(); for (const d of box.children) { const r = d.getBoundingClientRect(); if (Math.hypot(r.left + r.width / 2 - v.left - x, r.top + r.height / 2 - v.top - y) < r.width * .75) return {g: d.dataset.g, x, y, cx: x, cy: y}; } return null; };
  UI.tileDrag = (q, x, y) => { q.cx = x; q.cy = y; if (Math.hypot(x - q.x, y - q.y) > 24) q.moved = true; if (q.moved) box.style.transform = `translate(${x - q.x}px,${y - q.y}px)`; };
  UI.tileDrop = q => { box.style.transform = ''; if (!q.moved) return flip(q.g); song.corner = (q.cy > App.H / 2 ? 'b' : 't') + (q.cx > App.W / 2 ? 'r' : 'l'); S.save(); };
  let tq = null; const sp = e => { const v = $('stage').getBoundingClientRect(); return [e.clientX - v.left, e.clientY - v.top]; };
  box.addEventListener('pointerdown', e => { const t = e.target.closest('.t'); if (!t) return; t.setPointerCapture(e.pointerId); const [x, y] = sp(e); tq = {g: t.parentNode.dataset.g, x, y, cx: x, cy: y}; });
  box.addEventListener('pointermove', e => { if (tq) UI.tileDrag(tq, ...sp(e)); }); box.addEventListener('pointerup', () => { if (tq) { const q = tq; tq = null; UI.tileDrop(q); } }); box.addEventListener('pointercancel', () => { tq = null; box.style.transform = ''; });

  const sheets = ['sound', 'studio', 'songs'], show = id => { sheets.forEach(s => $(s).hidden = s !== id); if (id === 'studio') drawTracks(); if (id === 'sound') drawKnobs(); };
  $('soundB').onclick = () => show('sound'); $('studioB').onclick = () => show('studio'); document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => show()); $('view').addEventListener('pointerdown', () => show(), true);

  // Tracks
  const KT = {inst: [['tone', 'Tone'], ['drive', 'Drive'], ['sustain', 'Sustain'], ['room', 'Room'], ['echo', 'Echo']], voice: [['room', 'Room'], ['echo', 'Echo']]};
  function drawTracks() {
    $('tracks').innerHTML = S.tracks.length ? '' : '<p class="note">No takes yet. Press Record, wait for the count-in, and play. Each take becomes a track, and the next take plays along with the ones before it.</p>';
    ['bounceB', 'stemsB', 'newB'].forEach(b => $(b).disabled = !S.tracks.length);
    for (const t of S.tracks) {
      const v = t.kind === 'voice', el = document.createElement('div'); el.className = 'trk'; el.style.setProperty('--c', v ? '#fff1dc' : Synth.byId[t.inst].color);
      el.innerHTML = `<div class="top"><b></b><button data-a="mute" aria-label="Mute" aria-pressed="${!!t.mute}">M</button><button data-a="solo" aria-label="Solo" aria-pressed="${!!t.solo}">S</button><button data-a="del" aria-label="Delete">${I('M5 3.6L3.6 5l5 5-5 5L5 16.4l5-5 5 5 1.4-1.4-5-5 5-5L15 3.6l-5 5z')}</button></div><canvas></canvas>
        <label>Level <output>${cap(t.vol)}</output><input type="range" data-t="vol" min="0" max="1" step=".01" value="${t.vol}"></label>
        <details><summary>Edit</summary><div class="grid">
        ${v ? `<label>Microphone sound<select data-s="mic">${Synth.MICS.map(m => `<option value="${m.id}" ${m.id === t.set.mic ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label><label>Move earlier or later <output>${t.nudge} ms</output><input type="range" data-t="nudge" min="-300" max="300" step="5" value="${t.nudge}"></label>` :
        `<label>Instrument<select data-s="inst">${Synth.INST.map(i => `<option value="${i.id}" ${i.id === t.inst ? 'selected' : ''}>${i.name}</option>`).join('')}</select></label><label>Tighten timing<select data-s="q">${[[0, 'As played'], [4, 'Beat'], [8, 'Eighths'], [12, 'Triplets'], [16, 'Sixteenths']].map(([q, n]) => `<option value="${q}" ${q === t.q ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`}
        <label>Left or right <output>${pan(t.pan)}</output><input type="range" data-t="pan" min="-1" max="1" step=".05" value="${t.pan}"></label>
        ${KT[t.kind].map(([k, n]) => `<label>${n} <output>${cap(t.set[k])}</output><input type="range" data-k="${k}" min="0" max="1" step=".01" value="${t.set[k]}"></label>`).join('')}</div></details>${t.hot ? '<div class="warn">This take was too loud for the microphone. Move back and try again.</div>' : t.quiet ? '<div class="warn">This take is very quiet. Move closer and try again.</div>' : ''}`;
      el.querySelector('b').textContent = t.name + (t.loop ? `, ${t.loop}-bar loop` : ''); $('tracks').append(el); lane(el.querySelector('canvas'), t);
      el.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; if (a === 'del') { const i = S.remove(t); drawTracks(); toast('Track deleted.', 'Undo', () => { S.restore(t, i); drawTracks(); }); } else { t[a] = !t[a]; e.target.closest('button').setAttribute('aria-pressed', t[a]); S.refresh(t); } };
      el.oninput = e => { const d = e.target.dataset, x = +e.target.value, o = e.target.previousElementSibling; if (d.t) { t[d.t] = x; o.textContent = d.t === 'vol' ? cap(x) : d.t === 'pan' ? pan(x) : x + ' ms'; } else if (d.k) { t.set[d.k] = x; o.textContent = cap(x); } S.refresh(t); };
      el.onchange = e => { const k = e.target.dataset.s; if (!k) return; const was = S.playing; if (was) S.stop(); if (k === 'q') t.q = +e.target.value; else if (k === 'mic') t.set.mic = e.target.value; else { const n = Synth.byId[e.target.value], o = Synth.byId[t.inst], sh = n.base - o.base; t.ev.forEach(v => v.n = v.n.map(m => m + sh)); t.inst = n.id; t.name = n.name; t.set = {...S.knobs(n.id)}; } S.retune(t); drawTracks(); };
    }
  }
  const pan = p => p ? Math.round(Math.abs(p) * 100) + (p < 0 ? ' left' : ' right') : 'centre';
  function lane(c, t) {
    const w = c.width = c.clientWidth * 2 || 600, h = c.height = 72, x = c.getContext('2d'), T = Math.max(S.bar() * 4, S.length()); x.fillStyle = '#ffffff1c'; for (let b = 0; b * S.bar() < T; b++) x.fillRect(b * S.bar() / T * w, 0, 2, h);
    x.fillStyle = t.kind === 'voice' ? '#fff1dc' : Synth.byId[t.inst].color;
    if (t.kind === 'voice') { const n = t.audio.length, px = Math.max(1, n / t.sr / T * w), st = Math.ceil(n / px / 40); for (let i = 0; i < px; i += 3) { let p = 0; for (let k = Math.floor(i / px * n), e = Math.min(n, k + 3 * n / px); k < e; k += st) p = Math.max(p, Math.abs(t.audio[k])); const a = Math.max(2, p * h); x.fillRect(t.at / T * w + i, (h - a) / 2, 2, a); } }
    else { const all = t.ev.flatMap(e => e.n), lo = Math.min(...all), hi = Math.max(...all, lo + 6); for (const [s, e] of S.events(t, 0, T)) for (const m of e.n) x.fillRect(s / T * w, h - 8 - (m - lo) / (hi - lo) * (h - 12), 8, 6); }
  }

  // Finish and save
  async function encode(b, kind, on) {
    if (kind === 'wav') return S.wav(b, true);
    if (!window.lamejs) await new Promise((r, j) => { const s = document.createElement('script'); s.src = 'vendor/lame.js'; s.onload = r; s.onerror = j; document.head.append(s); });
    const en = new lamejs.Mp3Encoder(2, b.sr, 256), g = .891 / (b.pk || 1) * 32767, out = [], N = 1152, l = new Int16Array(N), r = new Int16Array(N);
    for (let i = 0; i < b.L.length; i += N) { l.fill(0); r.fill(0); for (let k = 0; k < N && i + k < b.L.length; k++) { l[k] = b.L[i + k] * g; r[k] = b.R[i + k] * g; } const m = en.encodeBuffer(l, r); if (m.length) out.push(new Uint8Array(m)); if (i % (N * 80) === 0) { on?.(i / b.L.length); await new Promise(q => setTimeout(q)); } }
    out.push(new Uint8Array(en.flush())); return new Blob(out, {type: 'audio/mpeg'});
  }
  let dl; window.claude?.use?.('downloads').then(d => dl = d);
  async function saveFile(blob, name) { if (inClaude) { if (!dl) return toast('Saving files works on the shared web link, not inside Claude.'); try { await dl.save({filename: name, data: blob}); } catch { toast('The file was not saved.'); } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `air-strings-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
  const busy = t => { $('out').hidden = false; $('out').textContent = t; $('out').scrollIntoView({block: 'nearest'}); };
  let lastUrl;
  $('bounceB').onclick = async () => {
    S.stop(); busy('Mixing the song…'); $('bounceB').disabled = true;
    try { const b = await S.bounce(null, p => $('out').textContent = `Mixing the song, ${Math.round(p * 100)}%`); if (!b.pk) { busy('Every track is muted, so there is nothing to mix.'); return; } const mp3 = await encode(b, 'mp3', p => $('out').textContent = `Making the MP3, ${Math.round(p * 100)}%`), wav = await encode(b, 'wav'), n = stamp();
      URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(mp3); const f = new File([mp3], n + '.mp3', {type: 'audio/mpeg'}), can = navigator.canShare?.({files: [f]}) && !inClaude;
      $('out').innerHTML = `<b>Your song is ready.</b><audio controls src="${lastUrl}"></audio><div class="row">${can ? '<button class="pri" id="shareF">Send to someone</button>' : ''}<button id="mp3F">Save MP3</button><button id="wavF">Save WAV, 24-bit</button></div>`;
      $('mp3F').onclick = () => saveFile(mp3, n + '.mp3'); $('wavF').onclick = () => saveFile(wav, n + '.wav'); if (can) $('shareF').onclick = () => navigator.share({files: [f], title: 'My Air Strings song'}).catch(() => {}); $('out').scrollIntoView({block: 'nearest'});
    } catch (e) { console.error(e); busy('The mix did not finish. Close other apps and try again. Your takes are safe.'); } finally { $('bounceB').disabled = false; }
  };
  $('stemsB').onclick = async () => { S.stop(); const n = stamp(), list = [...S.tracks]; for (const [i, t] of list.entries()) { busy(`Saving track ${i + 1} of ${list.length}…`); const b = await S.bounce(t); await saveFile(S.wav(b, false), `${n}-${i + 1}-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`); await new Promise(r => setTimeout(r, 500)); } busy('Separate tracks saved. They all start at the same moment, so they line up in any music software.'); };
  $('newB').onclick = () => { S.stop(); S.pos = 0; const old = S.tracks.splice(0); old.forEach(t => {}); $('out').hidden = true; drawTracks(); S.save(); toast('Started a new song.', 'Undo', () => { S.tracks.push(...old); drawTracks(); S.save(); }); };

  // State to screen
  function sync() {
    document.querySelectorAll('#insts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.i === song.inst)); bind.all.forEach(f => f());
    $('playB').innerHTML = S.playing ? STOP : S.pos > .05 && S.pos >= S.length() - .05 ? BACK : PLAY; $('playB').setAttribute('aria-label', S.playing ? 'Stop' : 'Play song'); $('playB').disabled = S.recording || (!S.tracks.length && !S.playing);
    $('rec').setAttribute('aria-pressed', S.recording); $('rec').querySelector('span').textContent = S.recording ? 'Stop' : 'Record';
    $('loopB').setAttribute('aria-pressed', !!S.loop); $('loopB').querySelector('span').textContent = S.loop ? 'Finish' : 'Loop'; $('rec').disabled = !!S.loop; $('bpm').disabled = $('beats').disabled = S.playing;
    $('sing').setAttribute('aria-pressed', song.sing && !!S.mic); $('lvl').hidden = !S.mic; $('camB').setAttribute('aria-pressed', document.body.classList.contains('cam'));
    for (const [id, v] of [['clickB', song.click], ['countB', song.countIn], ['phones', song.phones], ['hear', song.hear]]) $(id).setAttribute('aria-pressed', !!v); $('hear').disabled = !song.phones;
    $('vroom').value = song.vox.room; $('vecho').value = song.vox.echo; $('vroomO').textContent = cap(song.vox.room); $('vechoO').textContent = cap(song.vox.echo); $('mic').value = song.vox.mic;
    if (!$('syncN').textContent) $('syncN').textContent = 'With headphones on, the mic hears only your voice. Bluetooth headphones play late, so use wired ones or the phone speaker while recording. “Line up my voice” measures this phone’s delay: press it once with the speaker on.';
  }
  $('songsB').onclick = () => { if (!$('intro').hidden) return; show(); if (S.recording) return toast('Stop recording first.'); if (S.playing) S.stop(); Game.open(); };
  UI.camOn = camOn; UI.show = show; UI.toast = toast;
  UI.trackFail = e => { Tutor.active && Tutor.finish(); camHelp('TrackError', e); };
  $('tutB').onclick = () => { if (!$('intro').hidden) return; show(); if (S.playing) S.stop(); Tutor.start(document.body.classList.contains('cam') ? 'cam' : 'touch'); };
  UI.say = msg; UI.tracks = drawTracks; UI.sync = sync; S.onchange = sync;
  let offAt = 0;
  UI.frame = now => {
    Tutor.frame(now); Game.frame(now); tiles(); if (box.children.length) drawTiles();
    const off = $('intro').hidden && S.ctx?.state !== 'running'; if (!off) offAt = 0; else offAt ||= now; const showS = off && now - offAt > 900; if ($('sndB').hidden === showS) $('sndB').hidden = !showS;
    if (S.recording && innerWidth <= 430) { const l = 'Stop ' + $('clock').textContent, e = $('rec').querySelector('span'); if (e.textContent !== l) e.textContent = l; } // narrow screens have no separate clock
    if (S.playing) { const rel = S.ctx.currentTime - S.t0, b = Math.floor(rel / S.beat() + 1e-6), n = song.beats, from = Math.round((S.loop ? S.loop.from : S.recFrom) / S.beat()); $('clock').textContent = `${Math.floor(Math.max(0, b) / n) + 1}.${Math.max(0, b) % n + 1}`; $('count').textContent = (S.recording || S.loop) && b < from && b >= from - n ? b - from + n + 1 : ''; }
    else { const b = Math.floor(S.pos / S.beat() + 1e-6); $('clock').textContent = `${Math.floor(b / song.beats) + 1}.${b % song.beats + 1}`; if ($('count').textContent) $('count').textContent = ''; }
    if (S.mic) { const l = S.mic.level; $('lvl').style.transform = `scaleX(${Math.min(1, Math.sqrt(l))})`; $('lvl').className = l > .97 ? 'hot' : ''; }
  };

  // Keyboard, for a laptop
  addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !$('intro').hidden || e.repeat) return; if (/^[1-9]$/.test(e.key)) { const s = App.list[e.key - 1]; if (s) S.audio().then(() => App.pluck(s, .7, .3)); } else if (Game.active) return; else if (e.key === 'l') $('loopB').click(); else if (e.key === 'r') $('rec').click(); else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('playB').click(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) Game.pause(); if (document.hidden && (S.recording || S.loop)) { S.stop(); drawTracks(); } });

  // Start screen
  const HAND = /*HAND*/[[-0.521,0.886],[-0.304,0.75],[-0.156,0.485],[-0.049,0.256],[0.011,0.065],[-0.412,0.205],[-0.281,0.009],[-0.14,-0.046],[-0.011,-0.065],[-0.559,0.137],[-0.491,-0.147],[-0.381,-0.329],[-0.27,-0.487],[-0.719,0.147],[-0.737,-0.171],[-0.705,-0.411],[-0.652,-0.621],[-0.876,0.226],[-0.995,-0.01],[-1.057,-0.173],[-1.088,-0.321]]/*END*/;
  function poster() {
    const c = $('poster'), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = r.width, h = r.height; if (!w || !h) return; c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.scale(d, d); x.lineCap = 'round';
    x.fillStyle = '#b51f18'; x.beginPath(); x.arc(w * .5, h * 1.25, Math.max(w, h) * .85, 0, 7); x.fill(); x.fillStyle = '#8f1511'; x.beginPath(); x.arc(w * .5, h * 1.35, Math.max(w, h) * .62, 0, 7); x.fill();
    const m = Math.min(w, h * 1.7), sz = m * .27, L = {x: w / 2 - m * .27, y: h * .62}, R = {x: w / 2 + m * .27, y: h * .5};
    for (let i = 0; i < 4; i++) { const y = h * (.1 + i * .085); x.strokeStyle = ['#ffcfa1', '#fff1dc', '#ffcfa1', '#fff1dc'][i]; x.lineWidth = 5 - i; x.beginPath(); x.moveTo(-10, y + w * .06); x.lineTo(w + 10, y - w * .06); x.stroke(); }
    for (const [a, l] of [[0, 5], [1, 2], [-1, 2], [.5, 1.5], [-.5, 1.5]]) { x.strokeStyle = '#fff'; x.lineWidth = l; x.beginPath(); x.moveTo(L.x, L.y); x.quadraticCurveTo((L.x + R.x) / 2 + 6, (L.y + R.y) / 2 + a * h * .16, R.x, R.y); x.stroke(); }
    if (HAND.length) for (const [o, f] of [[L, 1], [R, -1]]) { const p = HAND.map(([a, b]) => ({x: o.x + a * sz * f, y: o.y + b * sz})), palm = [0, 1, 5, 9, 13, 17]; x.strokeStyle = x.fillStyle = '#17090c'; x.lineJoin = 'round'; x.lineWidth = sz * .2; x.beginPath(); palm.forEach((i, k) => x[k ? 'lineTo' : 'moveTo'](p[i].x, p[i].y)); x.closePath(); x.fill(); x.stroke(); for (const q of [[0,1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]) { x.beginPath(); q.forEach((i, k) => x[k ? 'lineTo' : 'moveTo'](p[i].x, p[i].y)); x.stroke(); } App.drawHand(x, p, true, 1.2); }
  }
  new ResizeObserver(poster).observe($('poster'));
  const enter = () => { $('intro').hidden = true; sync(); document.querySelector('#insts [aria-pressed=true]')?.scrollIntoView({inline: 'center', block: 'nearest'}); };
  $('go').onclick = () => { S.audio().catch(() => {}); enter(); camOn(); };
  $('byhand').onclick = () => { S.audio().catch(() => {}); enter(); touchHint(); };

  S.load().then(v => { if (v?.strings?.length) App.setStrings(v.strings); else App.layout('scale'); song.sing = false; sync(); if (S.tracks.length) $('introN').textContent = 'Your last song is still here. Video and singing stay on this device.'; });
  sync();
  if ('serviceWorker' in navigator && !inClaude && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
