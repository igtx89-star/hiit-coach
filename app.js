{
const $ = id => document.getElementById(id), HTML = (id, h) => { $(id).innerHTML = h; }, T = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hiit-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hiit-' + k, JSON.stringify(v)); } catch {} } };
const dur = s => s < 60 ? s + ' s' : s % 60 ? Math.floor(s / 60) + ' min ' + s % 60 + ' s' : s / 60 + ' min';
const clockFmt = s => s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : String(s);
const num = v => Number(v).toLocaleString('de-DE', { maximumFractionDigits: 1, useGrouping: false });
const mins = s => { const m = s / 60; return num(m >= 10 ? Math.round(m) : m); };
// Sessions saved before the app was German carry English names: translate them on display, leave the log as saved.
const oldName = s => s.kind === 'manual' ? (s.name === 'Other session' ? 'Anderes Training' : s.name)
  : String(s.name ?? '').replace(/^Treadmill, ([\d.]+) km\/h/, (_, v) => `Laufband, ${num(v)} km/h`).replace(/^Custom(?=:|$)/, 'Eigene Intervalle').replace(/^4 × 4 minutes/, '4 × 4 Minuten');

let P = { start: 1, since: 0, goal: 3, low: false, voice: true, beep: true, warm: 300, tEasy: 5, tHard: 9, tInc: 1, at: 0, ...store.get('profile', {}) };
let log = store.get('log', []);            // cached copy of the saved log
let pend = store.get('pend', {});          // id -> 'set' | 'del', not yet confirmed by the store
// UI state that should survive a reload: a running or unrated session included
let S = { mode: 'coach', c: { work: 30, rest: 30, rounds: 10 }, picks: null, key: '', run: null, form: {} };
const keep = () => { store.set('ui', S); window.claude?.hot?.snapshot?.(() => ({ S })); };

/* ---------- plan ---------- */
let plan;
function makePlan() {
  const lv = level(log, P, Date.now(), S.mode === 'treadmill' ? 'treadmill' : 'coach'), seed = log.filter(s => s.kind !== 'manual').length;
  let work, rest, rounds, name;
  if (S.mode === 'coach') { [work, rest, rounds] = LADDER[lv.step - 1]; name = 'Level ' + lv.step; }
  else if (S.mode === 'treadmill') { [work, rest, rounds] = TREAD[lv.step - 1]; name = `Laufband, ${num(P.tHard)} km/h`; }
  else if (S.mode === 'tabata') { [work, rest, rounds] = [20, 10, 8]; name = 'Tabata'; }
  else if (S.mode === '4x4') { [work, rest, rounds] = [240, 180, 4]; name = '4 × 4 Minuten'; }
  else { ({ work, rest, rounds } = S.c); name = 'Eigene Intervalle'; }
  const n = S.mode === '4x4' || S.mode === 'treadmill' ? 0 : S.mode === 'tabata' ? 4 : Math.max(1, Math.min(8, Math.ceil(rounds / 2)));
  const key = [S.mode, n, lv.step, seed].join();
  if (S.key !== key || !S.picks) { S.key = key; S.picks = pickMoves(n, lv.step, seed); }
  plan = { kind: S.mode, name, work, rest, rounds, step: lv.step, warm: P.warm, picks: S.picks, low: P.low, easy: P.tEasy, hard: P.tHard, inc: P.tInc };
  return lv;
}
const pace = v => `${v < 7 ? 'Gehen' : 'Laufen'} mit ${num(v)} km/h`;
const moveAt = (pl, r) => pl.kind === 'treadmill' ? { name: pace(pl.hard), cue: `Steigung ${num(pl.inc)} %. Bleib aufrecht und im vorderen Teil des Bandes.` } : pl.picks.length ? showMove(pl.picks[r % pl.picks.length], pl.low) : { name: 'Laufen, Rad, Rudern oder Treppe', cue: 'Hart, aber gleichmäßig. Ein paar Wörter gehen noch, ein ganzer Satz nicht.' };
const skyline = pl => phases(pl).map(p => `<i class="${p.type}" style="flex:${p.sec} 1 0"></i>`).join('');

function today() {
  const lv = makePlan(), now = Date.now(), rest = restAdvice(log, P, now), tread = S.mode === 'treadmill', coach = S.mode === 'coach' || tread;
  T('head', `${plan.rounds} ${plan.rounds === 1 ? 'Runde' : 'Runden'} à ${plan.work < 60 ? plan.work + ' Sekunden' : dur(plan.work)}`);
  T('why', rest ? rest + (coach ? ' Diese Einheit wartet auf dich.' : '') : coach ? lv.why : { tabata: 'Kurz und sehr hart. Am besten erst, wenn dir Runden mit 40 Sekunden leichtfallen.', '4x4': 'Lange Intervalle für die Ausdauer. Geeignet sind Laufen, Rad, Rudergerät oder Treppe.', custom: 'Deine eigenen Intervalle. Sie zählen im Log, ändern aber dein Level nicht.' }[S.mode]);
  HTML('sky', skyline(plan));
  T('k1', P.warm ? 'Aufwärmen ' + dur(P.warm) : 'Ohne Aufwärmen'); T('k2', `${dur(plan.work)} hart, ${plan.rest ? dur(plan.rest) + ' locker' : 'keine Pause'}`); T('k3', 'Abkühlen 3 min');
  T('total', Math.round(phases(plan).reduce((a, p) => a + p.sec, 0) / 60) + ' Minuten insgesamt');
  $('go').textContent = rest ? 'Trotzdem starten' : 'Training starten';
  $('custom').hidden = S.mode !== 'custom'; $('tread').hidden = !tread;
  T('movesh', plan.picks.length ? 'Deine Übungen, der Reihe nach' : 'So geht es');
  HTML('moves', plan.picks.length ? plan.picks.map((p, i) => { const m = showMove(p, P.low); return `<li><div><strong>${m.name}</strong><p>${m.cue}</p></div><button data-swap="${i}" aria-label="${m.name} tauschen">Tauschen</button></li>`; }).join('')
    : tread ? `<li><div><strong>Schnell: ${pace(P.tHard)}</strong><p>${dur(plan.work)} bei ${num(P.tInc)} % Steigung. Wenn du eine Runde nicht schaffst, senke das Tempo.</p></div></li><li><div><strong>Locker: ${pace(P.tEasy)}</strong><p>${dur(plan.rest)} zum Durchatmen. Bleib in Bewegung.</p></div></li><li><div><strong>Stell das Band selbst ein</strong><p>Die App sagt jedes Tempo an, steuert das Laufband aber nicht. Fang bei den Pieptönen an, es umzustellen.</p></div></li><li><div><strong>Sicherheitsclip anstecken</strong><p>Wenn du den Timer pausierst, läuft das Band weiter. Brems es ab, bevor du absteigst.</p></div></li>`
    : `<li><div><strong>4 Minuten hart</strong><p>Steigere dich in der ersten Minute und halte dann das Tempo. Mehr als ein paar Wörter am Stück gehen nicht.</p></div></li><li><div><strong>3 Minuten locker</strong><p>Beweg dich langsam weiter, bis sich dein Atem beruhigt.</p></div></li>`);
}

/* ---------- progress ---------- */
function progress() {
  const now = Date.now(), lv = level(log, P, now), wk = inWeek(log, now, 0).length, st = streak(log, P, now);
  T('s-week', wk + '/' + P.goal); T('s-streak', String(st)); T('s-streakl', (st === 1 ? 'Woche' : 'Wochen') + ' in Folge am Ziel');
  T('s-min', mins(log.filter(s => s.t > now - 28 * DAY).reduce((a, s) => a + s.workSec, 0)));
  const w = Array.from({ length: 8 }, (_, i) => { const b = 7 - i; return { t: weekStart(now, b), s: inWeek(log, now, b).reduce((a, x) => a + x.workSec, 0), b }; }), max = Math.max(60, ...w.map(x => x.s));
  HTML('bars', w.map(x => `<div class="${x.b ? '' : 'now'}"><b>${x.s ? mins(x.s) : ''}</b><i style="height:${Math.round(150 * x.s / max)}px"></i>${x.b ? new Date(x.t).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) : 'Jetzt'}</div>`).join(''));
  const f = ([a, b, c]) => `${c} Runden, ${a} s hart und ${b} s locker`;
  T('lvl', `Level ${lv.step} von ${LADDER.length}`); T('lvlwhy', lv.why);
  HTML('ladder', LADDER.map((l, i) => `<i class="${i + 1 === lv.step ? 'on' : i + 1 > lv.step ? 'up' : ''}" style="height:${Math.round(18 + 82 * l[0] * l[2] / 720)}%"></i>`).join(''));
  T('lvlnext', `Jetzt: ${f(LADDER[lv.step - 1])}.` + (LADDER[lv.step] ? ` Danach: ${f(LADDER[lv.step])}.` : ' Das ist das höchste Level.'));
  const tl = level(log, P, now, 'treadmill');
  T('lvltread', `Das Laufband hat ein eigenes Level: ${tl.step} von ${TREAD.length}, ${f(TREAD[tl.step - 1])}.`);
  if (!$('log').contains(document.activeElement)) HTML('log', [...log].sort((a, b) => b.t - a.t).map(s => `<li><div><strong>${esc(oldName(s))}</strong><small>${new Date(s.t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${mins(Number(s.workSec) || 0)} min intensiv${s.kind !== 'manual' && s.pct < .9 ? ', ' + Math.round(s.pct * 100) + ' % geschafft' : ''}${s.hurt ? ', etwas tat weh' : ''}</small>${s.note ? `<small>${esc(s.note)}</small>` : ''}</div>
<select data-rpe="${esc(s.id)}" aria-label="Anstrengung">${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}"${i + 1 === s.rpe ? ' selected' : ''}>${i + 1}/10</option>`).join('')}</select><button data-del="${esc(s.id)}">Löschen</button></li>`).join('') || '<li style="display:block"><strong>Noch keine Einheiten</strong><small>Deine erste erscheint hier, sobald du sie speicherst.</small></li>');
}
function render() { today(); progress(); }
function route() {
  const pr = location.hash === '#progress';
  for (const id of ['v-stats', 'b-progress']) $(id).hidden = !pr;
  for (const id of ['v-today', 'b-today']) $(id).hidden = pr;
  $('n-today').toggleAttribute('aria-current', !pr); $('n-progress').toggleAttribute('aria-current', pr);
}
function fillSettings() {
  for (const k of ['start', 'goal', 'warm']) document.querySelectorAll(`[name=${k}]`).forEach(e => e.checked = +e.value === P[k]);
  for (const k of ['tEasy', 'tHard', 'tInc']) $('t-' + k).value = P[k];
  $('p-l0').checked = !P.low; $('p-l1').checked = P.low; $('p-voice').checked = P.voice; $('p-beep').checked = P.beep;
}

/* ---------- saving ---------- */
let col = null, prof = null, synced = false, busy = false;
const status = t => T('sync', t);
function cache() { store.set('log', log); store.set('pend', pend); store.set('profile', P); }
async function flush() {
  if (!col || !synced || busy) return;
  busy = true;
  try {
    for (const id of Object.keys(pend)) {
      const op = pend[id], s = log.find(x => x.id === id), body = JSON.stringify(s);
      if (op === 'del') await col.doc(id).delete(); else if (s) await col.doc(id).set(JSON.parse(body));
      if (pend[id] === op && (op === 'del' || body === JSON.stringify(log.find(x => x.id === id)))) delete pend[id];
    }
    if (P.at > (P.saved || 0)) { const { saved, ...b } = P; await prof.set(b); P.saved = b.at; }
    status('');
  } catch (e) { status('Noch nicht in deinem Konto gespeichert. Die Daten bleiben in diesem Browser und werden beim nächsten Öffnen der Seite übertragen.'); busy = false; cache(); return; }
  busy = false; cache();
  if (Object.keys(pend).length || P.at > (P.saved || 0)) flush();
}
function put(s) { log = log.filter(x => x.id !== s.id).concat(s); pend[s.id] = 'set'; cache(); render(); flush(); }
function del(id) { log = log.filter(x => x.id !== id); pend[id] = 'del'; cache(); render(); flush(); }
function setP(x) { P = { ...P, ...x, at: Date.now() }; cache(); render(); flush(); }
async function connect() {
  const off = () => status('Nur in diesem Browser gespeichert. Öffne die Seite angemeldet bei Claude, damit dein Log auf allen Geräten verfügbar ist.');
  try {
    if (!window.claude?.use) return off();
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id();
    if (!db || !id) return off();
    prof = db.doc(`data/users/${id}/profile`); col = db.collection(`data/users/${id}/lists/sessions`);
    const slow = setTimeout(() => status('Dein gespeichertes Log wird noch geladen. Diese Ansicht ist vielleicht nicht aktuell.'), 1e4);
    let a = false, b = false;
    const err = () => { clearTimeout(slow); col = null; status('Dein gespeichertes Log ist nicht erreichbar. Neue Einheiten bleiben vorerst in diesem Browser.'); };
    const ready = () => { if (a && b && !synced) { synced = true; clearTimeout(slow); status(''); } if (synced) flush(); };
    prof.onSnapshot(s => {
      const d = s.exists && s.data();
      if (d && d.at > P.at) { P = { ...P, ...d, saved: d.at }; fillSettings(); cache(); render(); }
      if (!s.metadata.fromCache) { a = true; ready(); }
    }, err);
    col.onSnapshot(q => {
      if (q.metadata.fromCache) return;
      const mine = log.filter(s => pend[s.id] === 'set');
      log = q.docs.map(d => ({ ...d.data(), id: d.id })).filter(s => !pend[s.id]).concat(mine);
      b = true; cache(); render(); ready();
    }, err);
  } catch { off(); }
}

/* ---------- sound ---------- */
let ac, tts = null, lock;
function beep(f = 880, len = .12) {
  if (!P.beep || !ac) return;
  try { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.value = f; g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); } catch {}
}
function say(text) {
  if (!P.voice) return;
  text = text.replace(/km\/h/g, 'Kilometer pro Stunde');
  const local = () => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.speak(u); } catch {} };
  if (tts) tts.speak(text, { language: 'de-DE', rate: 1.15 }).catch(e => { if (['not_granted', 'rate_limited', 'unavailable', 'capability_disabled'].includes(e?.code)) { tts = null; local(); } }); else local();
}
const hush = () => { try { tts?.stop(); } catch {} try { speechSynthesis.cancel(); } catch {} };
async function awake(on) { try { if (on) lock = await navigator.wakeLock.request('screen'); else { await lock?.release(); lock = null; } } catch {} }
function unlock() { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} }

/* ---------- player ---------- */
const WARM = [['Auf der Stelle marschieren', 'Schwing die Arme und atme durch die Nase.'], ['Armkreisen und Seitschritte', 'Große Kreise, erst vorwärts, dann rückwärts.'], ['Langsame Kniebeugen', 'Geh jedes Mal etwas tiefer.'], ['Locker traben oder zügig marschieren', 'Bring deinen Puls hoch. Gleich geht es los.']];
const COOL = [['Locker auslaufen', 'Langsame Schritte, lang ausatmen.'], ['Oberschenkel und Waden dehnen', 'Halte jede Seite etwa 20 Sekunden.'], ['Brust und Hüfte dehnen', 'Geh sanft hinein, nicht wippen.']];
const T_WARM = [['Lockeres Gehen', 'Fang langsam an und lass die Arme schwingen.'], ['Zügiges Gehen', 'Stell das Tempo etwas höher.'], ['Lockeres Tempo', 'Etwas schneller, aber noch angenehm.'], ['Einpendeln', 'Stell deine Steigung ein. Gleich kommt die erste schnelle Runde.']];
const T_COOL = [['Band abbremsen', 'Runter auf lockeres Gehen, Steigung auf null.'], ['Lockeres Gehen', 'Langsame Schritte, lang ausatmen.'], ['Ganz langsames Gehen', 'Lass deinen Atem ruhig werden und halte das Band an, bevor du absteigst.']];
let ph = [], on = false, last = 0, timer, lastSec = -1, lastCue = '';
function part(p, pos) { const tr = S.run.plan.kind === 'treadmill', a = p.type === 'warm' ? (tr ? T_WARM : WARM) : tr ? T_COOL : COOL; return a[Math.min(a.length - 1, Math.floor(pos / 1000 / p.sec * a.length))]; }
function face() {
  const R = S.run, p = ph[R.i], pl = R.plan;
  if (p.type === 'work') { const m = moveAt(pl, p.r); return [m.name, m.cue]; }
  if (p.type === 'rest' && pl.kind === 'treadmill') return [pace(pl.easy), 'Brems das Band ab und komm wieder zu Atem.'];
  if (p.type === 'rest') return ['Locker', 'Bleib in Bewegung und atme ruhiger.'];
  if (p.type === 'ready') return ['Mach dich bereit', moveAt(pl, 0).cue];
  return part(p, R.pos);
}
function nextWork() { for (let k = S.run.i + 1; k < ph.length; k++) if (ph[k].type === 'work') return moveAt(S.run.plan, ph[k].r).name; return ''; }
function announce() {
  const p = ph[S.run.i], [w, c] = face(), n = nextWork();
  beep(p.type === 'work' ? 1320 : 520, .45); try { navigator.vibrate?.(p.type === 'work' ? [200, 80, 200] : 200); } catch {}
  say(p.type === 'work' ? w + '. Los!' : p.type === 'rest' ? (S.run.plan.kind === 'treadmill' ? `Locker. ${w}.` : `Locker. Als Nächstes: ${n}.`) : p.type === 'ready' ? `Mach dich bereit. ${n}.` : p.type === 'warm' ? `Aufwärmen. ${w}.` : `Das war die letzte Runde. Gut gemacht! ${w}.`);
  lastCue = w;
}
function draw() {
  const R = S.run; if (!R) return;
  const p = ph[R.i], left = Math.max(0, Math.ceil(p.sec - R.pos / 1000)), [w, c] = face(), n = nextWork();
  $('dlg').classList.toggle('work', p.type === 'work');
  T('round', p.r != null ? `Runde ${p.r + 1} von ${R.plan.rounds}` : { warm: 'Aufwärmen', ready: oldName(R.plan), cool: 'Abkühlen' }[p.type]);
  T('what', w); T('cue', R.note || c); T('clock', clockFmt(left)); T('next', p.type === 'cool' ? '' : n ? 'Danach: ' + n : 'Letzte Runde');
  T('pause', on ? 'Pause' : 'Fortsetzen');
  $('back').disabled = !R.i && R.pos < 1000;
  [...$('psky').children].forEach((e, i) => e.style.setProperty('--f', i < R.i ? 1 : i > R.i ? 0 : Math.min(1, R.pos / 1000 / p.sec)));
  if (on && left !== lastSec) {
    lastSec = left;
    if (left <= 3 && left > 0) beep();
    else if (w !== lastCue) { lastCue = w; say(w); }
    else if (p.type === 'work' && p.sec >= 40 && left === Math.floor(p.sec / 2)) say('Halbzeit.');
    if (left % 5 === 0) keep();
  }
}
function tick() {
  const now = Date.now(), R = S.run; let dt = now - last; last = now;
  if (!on || !R) return;
  if (dt > 10000 || dt < 0) { stop(); R.note = 'Pausiert, weil der Bildschirm ausging.'; return draw(); }
  while (dt > 0) {
    const p = ph[R.i], use = Math.min(dt, p.sec * 1000 - R.pos);
    R.pos += use; dt -= use; if (p.type === 'work') R.workMs += use;
    if (R.pos >= p.sec * 1000) { if (R.i === ph.length - 1) return finish(); R.i++; R.pos = 0; lastSec = -1; announce(); }
  }
  draw();
}
function play() { unlock(); on = true; last = Date.now(); S.run.note = ''; awake(true); clearInterval(timer); timer = setInterval(tick, 100); draw(); }
function stop() { on = false; clearInterval(timer); awake(false); hush(); keep(); }
function jump(i) { const R = S.run; if (i >= ph.length) return finish(); R.i = Math.max(0, i); R.pos = 0; last = Date.now(); lastSec = -1; hush(); if (on) announce(); draw(); keep(); }
function openRun() { ph = phases(S.run.plan); HTML('psky', ph.map(p => `<i class="${p.type}" style="flex:${p.sec} 1 0"></i>`).join('')); lastCue = face()[0]; $('play').hidden = false; $('done').hidden = true; if (!$('dlg').open) $('dlg').showModal(); draw(); }
function finish() {
  stop(); const R = S.run; R.over = true;
  const need = R.plan.work * R.plan.rounds, got = Math.min(need, Math.round(R.workMs / 1000)), all = got >= need * .98;
  T('doneh', all ? 'Training geschafft' : got ? 'Gut gemacht, auch wenn du früher aufgehört hast' : 'Noch keine intensive Runde absolviert'); T('donep', got ? `${all ? mins(got) : `${mins(got)} von ${mins(need)}`} intensive Minuten. Deine Antwort bestimmt das nächste Training.` : 'Geh zurück zum Training oder verwirf es.');
  $('save').hidden = !got; $('resume').hidden = R.i === ph.length - 1;
  $('dlg').classList.remove('work'); $('play').hidden = true; $('done').hidden = false; keep();
}
function closeRun() { stop(); S.run = null; S.form = {}; $('done').reset(); $('dlg').close(); keep(); render(); }

/* ---------- events ---------- */
let undo; const toast = (t, fn) => { clearTimeout(undo); $('toast').hidden = false; $('toast').firstChild.textContent = t; const b = $('toast').lastChild; b.hidden = !fn; b.onclick = () => { fn(); $('toast').hidden = true; }; undo = setTimeout(() => $('toast').hidden = true, 8000); };
HTML('rpe', Array.from({ length: 10 }, (_, i) => `<label><input type="radio" name="rpe" id="r-${i + 1}" value="${i + 1}" required>${i + 1}</label>`).join(''));
$('go').onclick = () => { makePlan(); S.run = { plan: { ...plan }, i: 0, pos: 0, workMs: 0, note: '' }; openRun(); play(); announce(); keep(); };
$('pause').onclick = () => { on ? stop() : play(); draw(); };
$('skip').onclick = () => jump(S.run.i + 1);
$('back').onclick = () => jump(S.run.pos > 3000 ? S.run.i : S.run.i - 1);
$('end').onclick = finish;
$('resume').onclick = () => { S.run.over = false; openRun(); keep(); };
$('drop').onclick = () => { const R = S.run; closeRun(); toast('Training verworfen', () => { S.run = R; openRun(); finish(); }); };
$('dlg').addEventListener('cancel', e => { e.preventDefault(); if (!$('play').hidden) { stop(); draw(); } });
document.addEventListener('keydown', e => { if (!$('dlg').open || $('play').hidden) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('pause').click(); } if (e.key === 'ArrowRight') $('skip').click(); if (e.key === 'ArrowLeft') $('back').click(); });
document.addEventListener('visibilitychange', () => { if (on && !document.hidden) awake(true); });
$('done').oninput = () => { S.form = { rpe: $('done').elements.rpe.value, hurt: $('d-hurt').checked, note: $('d-note').value }; keep(); };
$('done').onsubmit = e => {
  e.preventDefault(); const R = S.run, pl = R.plan, need = pl.work * pl.rounds, got = Math.min(need, Math.round(R.workMs / 1000)), t = Date.now();
  if (!got) return;
  const lk = pl.kind === 'treadmill' ? 'treadmill' : 'coach', before = level(log, P, t, lk).step;
  put({ id: 's' + t, t, kind: pl.kind, name: `${oldName(pl)}: ${pl.rounds} × ${dur(pl.work)}`, work: pl.work, rest: pl.rest, rounds: pl.rounds, step: pl.step, pct: got / need, workSec: got, rpe: +$('done').elements.rpe.value, hurt: $('d-hurt').checked, note: $('d-note').value.trim() });
  closeRun(); S.mode = lk; $('m-' + lk).checked = true; keep(); render();
  const after = level(log, P, t, lk).step; location.hash = 'progress'; scrollTo(0, 0);
  toast(after > before ? `Gespeichert. Du steigst auf Level ${after} auf.` : after < before ? `Gespeichert. Nächstes Mal wird es leichter: Level ${after}.` : `Gespeichert. Du bleibst auf Level ${after}.`);
};
$('modes').onchange = e => { S.mode = e.target.value; keep(); today(); };
$('custom').oninput = () => { for (const [k, lo, hi] of [['work', 5, 600], ['rest', 0, 600], ['rounds', 1, 50]]) { const v = parseInt($('c-' + k).value); if (v >= lo && v <= hi) S.c[k] = v; } keep(); today(); };
$('tread').onchange = e => { const t = e.target, v = t.valueAsNumber, k = t.id.slice(2); if (Number.isFinite(v)) setP({ [k]: Math.round(Math.max(+t.min, Math.min(+t.max, v)) * 10) / 10 }); t.value = P[k]; };
$('custom').onchange = () => { for (const k in S.c) $('c-' + k).value = S.c[k]; };
$('moves').onclick = e => { const i = e.target.dataset.swap; if (i == null) return; S.picks[i] = nextMove(S.picks, +i, plan.step); keep(); today(); $('moves').querySelector(`[data-swap="${i}"]`).focus(); };
$('plan').onchange = e => { const t = e.target; if (t.type === 'checkbox') setP({ [t.id.slice(2)]: t.checked }); else if (t.name === 'low') setP({ low: !!t.value }); else if (t.name === 'start') setP({ start: +t.value, since: Date.now() }); else setP({ [t.name]: +t.value }); };
$('log').onclick = e => { const id = e.target.dataset.del; if (!id) return; const s = log.find(x => x.id === id); e.target.blur(); del(id); toast('Einheit gelöscht', () => put(s)); };
$('log').onchange = e => { const s = log.find(x => x.id === e.target.dataset.rpe); if (s) { put({ ...s, rpe: +e.target.value }); } };
$('add').onsubmit = e => {
  e.preventDefault(); const now = Date.now(), d = $('a-date').value, t = d ? +new Date(d + 'T12:00') : now;
  if (dayDiff(t, now) > 0) return toast('Wähle heute oder ein früheres Datum');
  put({ id: 's' + now, t: Math.min(t, now), kind: 'manual', name: $('a-name').value.trim() || 'Anderes Training', workSec: Math.round($('a-min').value * 60), pct: 1, rpe: +$('a-rpe').value, hurt: false, note: '' });
  e.target.reset(); S.add = null; keep(); toast('Ins Log eingetragen');
};
$('add').oninput = () => { S.add = ['a-name', 'a-date', 'a-min', 'a-rpe'].map(i => $(i).value); keep(); };
addEventListener('hashchange', route);

function start(d) {
  const from = d?.S || store.get('ui', null); if (from) S = { ...S, ...from };
  for (const k in S.c) $('c-' + k).value = S.c[k];
  $('m-' + S.mode).checked = true;
  if (S.add) { S.add.forEach((v, i) => $(['a-name', 'a-date', 'a-min', 'a-rpe'][i]).value = v); }
  fillSettings(); route(); render();
  if (S.run) {
    openRun();
    if (S.run.over) { const f = S.form; finish(); if (f.rpe) $('r-' + f.rpe).checked = true; $('d-hurt').checked = !!f.hurt; $('d-note').value = f.note || ''; }
    else { S.run.note = 'Pausiert, wo du aufgehört hast.'; draw(); }
  }
  connect(); window.claude?.use?.('tts').then(t => { tts = t; }).catch(() => {});
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
