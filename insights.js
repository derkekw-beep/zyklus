// „Was dich erwartet“: Was hast du in früheren Zyklen an genau dieser Stelle des Zyklus eingetragen?
// Reine Rechnung ohne DOM, damit sie in Node getestet werden kann. Grundsätze:
//  - Verglichen wird nur mit vollständigen, unauffälligen Zyklen (keine vermutlich vergessene Periode).
//  - Die Stelle im Zyklus wird so bestimmt wie im Körper: in der ersten Zyklushälfte vom Periodenbeginn
//    aus gezählt, in der zweiten rückwärts von der nächsten Periode (die Lutealphase ist recht konstant).
//  - Ein Zyklus zählt nur, wenn rund um diese Stelle überhaupt Beschwerden oder Stimmungen eingetragen
//    sind – sonst hieße „nichts eingetragen“ nicht „nichts gehabt“.
//  - Gezeigt wird nur, was an dieser Stelle deutlich häufiger vorkommt als sonst im Zyklus. Wer jeden
//    Tag „müde“ einträgt, bekommt das nicht als Vorhersage.
import { toIso, toNum, cyclePhase, typicalPhase, isPeriodDay, MIN_CYCLE, MAX_CYCLE } from './cycle.js';

export const DEFAULTS = {
  days: 3,          // heute und die zwei Tage danach
  tolerance: 1,     // ± 1 Tag in früheren Zyklen (die Vorhersage des laufenden Zyklus ist nie ganz genau)
  maxCycles: 12,    // nur die letzten 12 passenden Zyklen
  minCycles: 3,     // so viele Zyklen mit Einträgen an dieser Stelle braucht es mindestens
  minHits: 3,       // so oft muss es dort vorgekommen sein
  minShare: 0.5,    // in mindestens der Hälfte dieser Zyklen
  minLift: 1.5,     // und dort mindestens 1,5-mal so häufig wie im Schnitt des Zyklus
  max: 4,           // höchstens so viele Einträge auf der Karte
};

// Keine Beschwerde oder Stimmung, die man „erwarten“ könnte: Periode (wird schon vorhergesagt),
// Antibabypille, Sex (außer Libido) und die „alles normal“-Optionen.
const SKIP_CATS = new Set(['period', 'bc']);
const NEUTRAL = new Set(['pain:frei', 'digest:gut', 'discharge:keinen', 'energy:ok', 'skin:ok', 'hair:normal']);
const SEX_KEEP = new Set(['libido_hoch', 'libido_niedrig']);
export function predictable(cat, id) {
  if (SKIP_CATS.has(cat)) return false;
  if (cat === 'sex') return SEX_KEEP.has(id);
  return !NEUTRAL.has(`${cat}:${id}`);
}
function keysOf(e) {
  const out = [];
  if (!e) return out;
  for (const [cat, ids] of Object.entries(e.tags || {})) for (const id of ids) if (predictable(cat, id)) out.push(`${cat}:${id}`);
  for (const t of e.custom || []) out.push(`custom:${t}`);
  return out;
}

// Welche Tage eines früheren Zyklus c entsprechen den nächsten H Tagen ab heute? (ohne Toleranz)
// Tage ab der erwarteten Periode gehören zur Periode, die auf c folgte (c.start + c.length + …) – so bleibt
// das Fenster zusammenhängend, auch wenn es über den Periodenbeginn reicht.
export function matchingDays(c, a, today, H) {
  const out = [];
  const end = c.start + c.length; // Beginn der Periode nach diesem Zyklus
  if (a.due && !a.ongoing) {
    // Periode heute fällig oder überfällig: „wenn sie kommt“ = ihre ersten Tage
    for (let k = 0; k < H; k++) out.push(end + k);
    return out;
  }
  for (let u = today; u < today + H; u++) {
    if (u >= a.nextStart) { out.push(end + (u - a.nextStart)); continue; }       // schon in der nächsten Periode
    const before = a.nextStart - u; // Tage bis zur nächsten Periode
    if (before <= a.luteal) out.push(end - before);                              // zweite Hälfte: rückwärts
    else if (u - a.last.start < c.length) out.push(c.start + (u - a.last.start)); // erste Hälfte: vorwärts
  }
  return out;
}

// data = gespeicherte Daten ({ days }), a = analyze()-Ergebnis, today = Tageszahl
// Ergebnis: { mode: 'next' | 'period', cycles, items: [{ cat, id, k, n, share, lift }] }
export function expectations(data, a, today, opt = {}) {
  const o = { ...DEFAULTS, ...opt };
  const res = { mode: a.hasData && a.due && !a.ongoing ? 'period' : 'next', cycles: 0, items: [] };
  if (!a.hasData) return res;
  const days = (data && data.days) || {};
  const keysAt = n => keysOf(days[toIso(n)]);
  const past = a.cycles.filter(c => !c.note && c.length >= MIN_CYCLE && c.length <= MAX_CYCLE).slice(-o.maxCycles);

  const st = new Map(); // Schlüssel -> { k: Zyklen mit Treffer, inWin: Tage im Fenster, total: Tage insgesamt }
  const get = key => st.get(key) || st.set(key, { k: 0, inWin: 0, total: 0 }).get(key);
  let n = 0, winDays = 0, allDays = 0;
  for (const c of past) {
    const core = matchingDays(c, a, today, o.days);
    if (!core.length) continue;
    const lo = Math.min(...core) - o.tolerance, hi = Math.max(...core) + o.tolerance;
    let active = false; // wurde rund um diese Stelle überhaupt etwas getrackt? (Fenster ± 2 Tage)
    for (let d = lo - 2; d <= hi + 2 && !active; d++) if (keysAt(d).length) active = true;
    if (!active) continue;
    n++;
    // Vergleichsbasis: der ganze Zyklus, plus Fenstertage, die knapp davor liegen
    const from = Math.min(c.start, lo), to = Math.max(c.start + c.length - 1, hi);
    allDays += to - from + 1;
    winDays += hi - lo + 1;
    const hit = new Set();
    for (let d = from; d <= to; d++) {
      const inWin = d >= lo && d <= hi;
      for (const key of keysAt(d)) {
        const s = get(key);
        s.total++;
        if (inWin) { s.inWin++; hit.add(key); }
      }
    }
    for (const key of hit) get(key).k++;
  }
  res.cycles = n;
  if (n < o.minCycles) return res;
  for (const [key, s] of st) {
    if (s.k < o.minHits || s.k / n < o.minShare) continue;
    const lift = (s.inWin / winDays) / (s.total / allDays);
    if (lift < o.minLift) continue;
    const i = key.indexOf(':');
    res.items.push({ cat: key.slice(0, i), id: key.slice(i + 1), k: s.k, n, share: s.k / n, lift });
  }
  res.items.sort((x, y) => y.share - x.share || y.lift - x.lift || y.k - x.k);
  res.items = res.items.slice(0, o.max);
  return res;
}

// „meist um Zyklustag 14“, „meist ca. 3 Tage vor der Periode“ … – überall derselbe Text aus derselben Rechnung.
// phases = Lage im Zyklus (0–1) je Eintrag, L = übliche Zykluslänge. Leer, wenn es keine klare Häufung gibt.
export function typicalText(phases, L) {
  const m = typicalPhase(phases);
  if (m === null) return '';
  const pos = m * L; // 0 = Beginn von Zyklustag 1
  if (pos < 1 || pos > L - 1) return 'meist rund um den Periodenbeginn';
  const day = Math.floor(pos) + 1;
  if (day <= L - 10) return `meist um Zyklustag ${day}`;
  const before = L - day + 1;
  return `meist ca. ${before} ${before === 1 ? 'Tag' : 'Tage'} vor der Periode`;
}

// Lage im Zyklus als { when, spread }. phases: Einträge mit bekannter Stelle, total: alle. Liegt die Mehrzahl außerhalb
// (Periode überfällig oder nicht eingetragen), wäre „meist“ falsch. „meist“ braucht drei Einträge, „verteilt“ fünf.
export function placement(phases, total, L) {
  if (phases.length < 3 || phases.length * 2 < total) return { when: '', spread: false };
  const when = typicalText(phases, L);
  return { when, spread: !when && phases.length >= 5 };
}

const splitKey = key => { const i = key.indexOf(':'); return { cat: key.slice(0, i), id: key.slice(i + 1) }; };

// ---------------------------------------------------------------------------------------------
// Zyklus auf einen Blick: Wann im Zyklus trägst du was ein? Jede Zeile ist eine Beschwerde oder Stimmung,
// jede Spalte ein Zyklustag (alle Zyklen auf die übliche Länge umgerechnet, damit lange und kurze
// Zyklen zusammenpassen). Tage in Zyklen mit vermutlich vergessener Periode, überfällige Tage und Einträge ganz
// ohne Periode haben keine Stelle im Zyklus: Sie zählen in total mit, aber in keiner Spalte.
// opt.cat: nur diese Kategorie – dann mit allen ihren Optionen, auch den „alles normal“-Angaben.
// Ergebnis: { len, cats: [Kategorien mit Einträgen], rows: [{ cat, id, total, placed, max, when, spread, cells: [Anzahl je Zyklustag] }] }
// ---------------------------------------------------------------------------------------------
export function heatmap(data, a, today, opt = {}) {
  const { rows = 8, cat = null } = opt;
  const minCount = opt.minCount ?? (cat ? 1 : 3);
  const L = a.cycleLen;
  const res = { len: L, cats: [], rows: [] };
  const cats = new Set();
  const acc = new Map();
  for (const [iso, e] of Object.entries((data && data.days) || {})) {
    const n = toNum(iso);
    if (n > today || !e) continue;
    const f = cyclePhase(n, a.periods, a.cycleLen, a.cycles);
    for (const c of Object.keys(e.tags || {})) cats.add(c);
    if ((e.custom || []).length) cats.add('custom');
    const keys = !cat ? keysOf(e)
      : cat === 'custom' ? (e.custom || []).map(t => `custom:${t}`)
        : ((e.tags && e.tags[cat]) || []).map(id => `${cat}:${id}`);
    for (const key of keys) {
      let r = acc.get(key);
      if (!r) acc.set(key, (r = { total: 0, phases: [], cells: new Array(L).fill(0) }));
      r.total++;
      if (f === null) continue; // zählt mit, hat aber keine Stelle im Zyklus
      r.cells[Math.min(L - 1, Math.floor(f * L))]++;
      r.phases.push(f);
    }
  }
  res.cats = [...cats];
  res.rows = [...acc]
    .filter(([, r]) => r.total >= minCount)
    .sort((x, y) => y[1].total - x[1].total || (x[0] < y[0] ? -1 : 1))
    .slice(0, rows)
    .map(([key, r]) => ({ ...splitKey(key), total: r.total, placed: r.phases.length, max: Math.max(...r.cells), ...placement(r.phases, r.total, L), cells: r.cells }));
  return res;
}

// ---------------------------------------------------------------------------------------------
// Jahresrückblick: Zahlen eines Kalenderjahres aus den eigenen Einträgen.
// ---------------------------------------------------------------------------------------------
export function yearReview(data, a, year, today) {
  const pre = `${String(year).padStart(4, '0')}-`;
  const months = new Array(12).fill(0);
  const count = new Map();
  const bump = key => count.set(key, (count.get(key) || 0) + 1);
  const nums = [];
  let periodDays = 0, notes = 0, sleepSum = 0, sleepNights = 0;
  for (const [iso, e] of Object.entries((data && data.days) || {})) {
    if (!iso.startsWith(pre) || !e) continue;
    const n = toNum(iso);
    if (n > today) continue;
    nums.push(n);
    months[Number(iso.slice(5, 7)) - 1]++;
    if (isPeriodDay(e)) periodDays++;
    if (typeof e.note === 'string' && e.note.trim()) notes++;
    if (e.sleep) { sleepSum += e.sleep; sleepNights++; }
    for (const [cat, ids] of Object.entries(e.tags || {})) if (cat !== 'period') for (const id of ids) bump(`${cat}:${id}`);
    for (const t of e.custom || []) bump(`custom:${t}`);
  }
  nums.sort((x, y) => x - y);
  let streak = 0, run = 0;
  for (let i = 0; i < nums.length; i++) {
    run = i && nums[i] === nums[i - 1] + 1 ? run + 1 : 1;
    if (run > streak) streak = run;
  }
  const inYear = n => toIso(n).startsWith(pre);
  const lens = a.hasData ? a.cycles.filter(c => inYear(c.start) && !c.note).map(c => c.length) : [];
  const ranked = [...count].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([key, n]) => ({ ...splitKey(key), n }));
  return {
    year, tracked: nums.length, months, periodDays, notes, streak,
    periods: a.hasData ? a.periods.filter(p => inYear(p.start)).length : 0,
    cycles: lens.length,
    avgCycle: lens.length ? Math.round(lens.reduce((s, x) => s + x, 0) / lens.length) : null,
    shortest: lens.length ? Math.min(...lens) : null,
    longest: lens.length ? Math.max(...lens) : null,
    avgSleep: sleepNights ? Math.round(sleepSum / sleepNights) : null, sleepNights,
    top: ranked.filter(r => r.cat === 'custom' || predictable(r.cat, r.id)).slice(0, 5),
    topFeel: ranked.find(r => r.cat === 'feel') || null,
    topPain: ranked.find(r => r.cat === 'pain' && r.id !== 'frei') || null,
  };
}
