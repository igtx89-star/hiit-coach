// Coaching rules: pure functions, no page access.
const DAY = 864e5;
// [hard seconds, easy seconds, rounds], easiest first
const LADDER = [[20,40,8],[20,40,10],[30,45,8],[30,45,10],[30,30,10],[30,30,12],[40,30,10],[40,20,10],[40,20,12],[45,15,12],[45,15,14],[45,15,16]];
// Treadmill levels: longer intervals, because the belt needs time to change speed
const TREAD = [[30,60,6],[30,60,8],[30,60,10],[45,60,8],[45,60,10],[60,60,8],[60,60,10],[60,45,10],[90,60,8],[90,60,10],[120,60,8],[120,60,10]];
// key, name, cue, low-impact name, low-impact cue, first level it appears at.
// The key is what the browser has saved for a chosen move: never translate or change it.
const MOVES = {
  cardio: [
    ['Jumping jacks','Hampelmänner','Lande weich auf den Fußballen.','Hampelmänner ohne Sprung','Seitlich auftippen, Arme ganz nach oben.',1],
    ['High knees','Kniehebelauf','Knie auf Hüfthöhe, schnelle Füße.','Marschieren mit hohen Knien','Marschiere aufrecht, die Arme schwingen kräftig mit.',1],
    ['Skaters','Skater-Sprünge','Spring von Seite zu Seite und lande auf einem gebeugten Bein.','Seitschritte','Großer Schritt, antippen, tief bleiben.',1],
    ['Fast feet','Schnelle Füße','Winzige schnelle Schritte, Hüfte tief.','Schattenboxen','Schnell schlagen, Hüfte dreht mit, Füße bleiben am Boden.',1],
    ['Burpees','Burpees','Hände auf den Boden, zurückspringen, hochspringen.','Kniebeuge mit Vorlaufen','Kniebeuge, mit den Händen in den Stütz laufen, zurücklaufen, aufstehen.',5]],
  legs: [
    ['Squats','Kniebeugen','Gesäß nach hinten, Fersen am Boden, Brust raus.','Kniebeugen','Gesäß nach hinten, Fersen am Boden, Brust raus.',1],
    ['Reverse lunges','Ausfallschritte rückwärts','Schritt zurück, das vordere Knie bleibt über dem Fuß.','Ausfallschritte rückwärts','Schritt zurück, das vordere Knie bleibt über dem Fuß.',1],
    ['Squat jumps','Sprungkniebeugen','Schwing die Arme mit und lande leise.','Kniebeuge mit Zehenstand','Komm schnell hoch bis auf die Zehenspitzen.',4],
    ['Split jumps','Wechselsprünge','Beine in der Luft wechseln, Knie bleiben weich.','Seitliche Ausfallschritte','Setz dich in eine Hüfte, das andere Bein ist gestreckt. Seiten wechseln.',6]],
  push: [
    ['Push-ups','Liegestütze','Der Körper bildet eine Linie. Geh auf die Knie, wenn die Form nachlässt.','Erhöhte Liegestütze','Hände auf einen stabilen Tisch oder an die Wand.',1],
    ['Plank shoulder taps','Schultertippen im Stütz','Füße breit, Hüfte ruhig.','Schultertippen auf Knien','Knie am Boden, Hüfte ruhig.',1],
    ['Up-down planks','Stütz auf und ab','Erst die Ellbogen, dann die Hände, Hüfte gerade halten.','Stütz auf und ab, auf Knien','Knie am Boden, erst die Ellbogen, dann die Hände.',4]],
  core: [
    ['Mountain climbers','Bergsteiger','Schultern über den Händen, Knie kräftig nach vorn.','Langsame Bergsteiger','Ein Knie nach dem anderen heranziehen, Hüfte gerade.',1],
    ['Bicycle crunches','Fahrrad-Crunches','Ellbogen langsam zum gegenüberliegenden Knie.','Käfer','Auf dem Rücken, unterer Rücken am Boden. Arm und Bein gegengleich strecken.',1],
    ['Plank jacks','Hampelmann im Stütz','Füße weit auseinander und wieder zusammen springen, Hüfte gerade.','Seittippen im Stütz','Einen Fuß nach dem anderen zur Seite und zurück setzen.',4]]
};
const ORDER = ['cardio','legs','push','core'];
const clampStep = n => Math.max(1, Math.min(LADDER.length, n));

// Replays the log to find the current level, so edits and deletions always count.
function level(log, p, now, kind = 'coach') {
  let step = p.start, ok = 0, prev = 0, why = 'Das ist dein Startpunkt. Nach jedem Training bestimmt deine Anstrengung, wie das nächste aussieht.';
  const rows = log.filter(s => s.t >= (p.since || 0) && s.kind !== 'manual').sort((a, b) => a.t - b.t);
  const gap = (from, to) => Math.min(2, Math.floor((to - from) / (14 * DAY)));
  for (const s of rows) {
    if (prev) step = clampStep(step - gap(prev, s.t));
    prev = s.t;
    if (s.hurt) { step = clampStep(step - 1); ok = 0; why = 'Beim letzten Mal tat etwas weh, deshalb ist es heute eine Stufe leichter. Tausche jede Übung, bei der es wiederkommt.'; continue; }
    if (s.kind !== kind) continue;
    if (s.pct < .7 || s.rpe >= 10) { step = clampStep(step - 1); ok = 0; why = 'Das letzte Mal war zu viel, deshalb ist es heute eine Stufe leichter.'; }
    else if (s.pct < .9 || s.rpe === 9) { ok = 0; why = 'Das letzte Mal war etwa dein Limit, deshalb wiederholst du dieses Level.'; }
    else if (s.rpe <= 6) { step = clampStep(step + 1); ok = 0; why = 'Beim letzten Mal hattest du noch viel Reserve, deshalb geht es eine Stufe hoch.'; }
    else if (++ok >= 2) { step = clampStep(step + 1); ok = 0; why = 'Zwei gute Einheiten auf deinem letzten Level, deshalb geht es eine Stufe hoch.'; }
    else why = 'Gute Leistung beim letzten Mal. Noch so eine Einheit und du steigst auf.';
  }
  if (prev && gap(prev, now)) { step = clampStep(step - gap(prev, now)); why = 'Dein letztes Training ist ein paar Wochen her, deshalb steigst du etwas leichter wieder ein.'; }
  return { step, why };
}
const midnight = t => new Date(t).setHours(0, 0, 0, 0);
const dayDiff = (a, b) => Math.round((midnight(a) - midnight(b)) / DAY);
function weekStart(t, back = 0) { const d = new Date(midnight(t)); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * back); return +d; }
const inWeek = (log, t, back) => log.filter(s => s.t >= weekStart(t, back) && s.t < weekStart(t, back - 1));

// Rest advice, or '' when training today is fine.
function restAdvice(log, p, now) {
  const last = log.filter(s => s.t <= now).sort((a, b) => b.t - a.t)[0];
  if (!last) return '';
  const d = dayDiff(now, last.t);
  if (d === 0) return 'Für heute ist es geschafft. Geh spazieren, dehne dich und schlaf gut.';
  if (inWeek(log, now, 0).length >= p.goal) return 'Dein Wochenziel ist erreicht. Alles Weitere ist freiwillig.';
  if (d === 1 && (p.goal < 4 || last.rpe >= 8 || last.hurt)) return 'Du hast gestern hart trainiert. Ein lockerer Spaziergang bringt dir heute mehr.';
  return '';
}
function streak(log, p, now) {
  let n = inWeek(log, now, 0).length >= p.goal ? 1 : 0;
  for (let b = 1; inWeek(log, now, b).length >= p.goal; b++) n++;
  return n;
}
const pool = (group, step) => MOVES[group].filter(m => m[5] <= step);
// Picks n move keys, rotating through the groups; seed changes the mix each session.
function pickMoves(n, step, seed) {
  const used = new Set();
  return Array.from({ length: n }, (_, i) => {
    const g = ORDER[i % 4], opts = pool(g, step);
    let k = seed + Math.floor(i / 4), t = 0;
    while (used.has(opts[k % opts.length][0]) && t++ < opts.length) k++;
    used.add(opts[k % opts.length][0]);
    return [g, opts[k % opts.length][0]];
  });
}
function nextMove(picks, i, step) {
  const [g, name] = picks[i], opts = pool(g, step), at = opts.findIndex(m => m[0] === name);
  for (let k = 1; k < opts.length; k++) {
    const m = opts[(at + k) % opts.length][0];
    if (!picks.some(p => p[1] === m)) return [g, m];
  }
  return [g, opts[(at + 1) % opts.length][0]];
}
const showMove = ([g, name], low) => { const m = MOVES[g].find(x => x[0] === name) || MOVES[g][0]; return low ? { name: m[3], cue: m[4] } : { name: m[1], cue: m[2] }; };
function phases(plan) {
  const out = [plan.warm ? { type: 'warm', sec: plan.warm } : { type: 'ready', sec: 10 }];
  for (let r = 0; r < plan.rounds; r++) {
    out.push({ type: 'work', sec: plan.work, r });
    if (plan.rest && r < plan.rounds - 1) out.push({ type: 'rest', sec: plan.rest, r });
  }
  out.push({ type: 'cool', sec: 180 });
  return out;
}
