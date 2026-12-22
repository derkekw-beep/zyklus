// Bericht für den Arzttermin: fasst die eigenen Einträge eines Zeitraums auf ein bis zwei A4-Seiten zusammen.
// Entsteht komplett auf dem Gerät (pdf.js). Ohne DOM, in Node testbar.
import * as C from './cycle.js';
import { CAT, OPT } from './tracking.js';
import { placement } from './insights.js';
import { createPdf, pdfText, wrap, A4 } from './pdf.js';

// Auswählbare Teile: Schlüssel, Titel, Erklärung, an/aus als Vorgabe
export const PARTS = [
  ['body', 'Beschwerden', 'Schmerzen, PMS, Schmierblutung, Verdauung, Haut, Haare, Ausfluss, Energie', true],
  ['mood', 'Stimmung', 'Gefühle und Geist', true],
  ['tags', 'Meine Tags', 'eigene Tags wie „Sport“', false],
  ['sleep', 'Schlaf', 'Dauer, Schlafqualität und Schlaftabletten', false],
  ['sex', 'Sexleben und Pille', 'bleibt draußen, wenn du es nicht einschaltest', false],
  ['notes', 'Notizen', 'deine Notizen im Wortlaut', false],
];
const GROUPS = { body: ['pain', 'pms', 'spot', 'digest', 'energy', 'discharge', 'skin', 'hair'], mood: ['feel', 'mind'], sleep: ['sleepq'], sex: ['sex', 'bc'] };
const NORMAL = new Set(['pain:frei', 'digest:gut', 'discharge:keinen', 'energy:ok', 'skin:ok', 'skin:gut', 'hair:normal', 'hair:gut']);
const FLOW = { leicht: 1, mittel: 2, stark: 3, sehrstark: 4 };

const dmy = n => { const [y, m, d] = C.toIso(n).split('-'); return `${d}.${m}.${y}`; };
const days = n => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;
const hm = m => `${Math.floor(m / 60)} Std. ${m % 60} Min.`;

// Zahlen des Zeitraums (months Monate bis heute)
export function reportData(data, a, today, months, parts) {
  const d0 = new Date(today * C.DAY);
  // Monatsende beachten: 6 Monate vor dem 31.8. ist der 28./29.2., nicht der 3.3.
  const target = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - months, 1));
  const dim = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const from = Math.round(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(dim, d0.getUTCDate())) / C.DAY);
  const inRange = n => n >= from && n <= today;
  const cycles = a.hasData ? a.cycles.filter(c => inRange(c.start)).map(c => ({ ...c })) : [];
  if (a.hasData && inRange(a.last.start)) cycles.push({ start: a.last.start, length: null, running: a.cycleDay, periodDays: a.last.end - a.last.start + 1, extraDays: a.last.extra.reduce((s, e) => s + e.end - e.start + 1, 0), note: '' });
  for (const c of cycles) {
    let max = 0;
    for (let n = c.start; n < c.start + c.periodDays; n++) {
      const e = data.days[C.toIso(n)];
      if (C.isPeriodDay(e)) for (const f of e.tags.period) if (FLOW[f] > (FLOW[max] || 0)) max = f;
    }
    c.flow = max ? OPT.period[max].label : '';
  }
  const done = cycles.filter(c => c.length && !c.note);
  const lens = done.map(c => c.length);
  const plens = cycles.filter(c => c.length || !a.ongoing).map(c => c.periodDays);
  const mean = v => (v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null);

  const want = new Set(Object.entries(GROUPS).filter(([k]) => parts[k]).flatMap(([, v]) => v));
  const count = new Map();
  const notes = [];
  let sleepSum = 0, nights = 0, pills = 0, tracked = 0;
  for (const [iso, e] of Object.entries(data.days)) {
    const n = C.toNum(iso);
    if (!inRange(n)) continue;
    tracked++;
    const cyc = C.cycleDayOf(n, a.periods);
    const start = cyc === null ? null : n - cyc + 1;
    const ph = C.cyclePhase(n, a.periods, a.cycleLen, a.cycles);
    const add = (key, label) => {
      const r = count.get(key) || count.set(key, { label, n: 0, cycles: new Set(), phases: [] }).get(key);
      r.n++;
      if (start !== null) r.cycles.add(start);
      if (ph !== null) r.phases.push(ph);
    };
    for (const [cat, ids] of Object.entries(e.tags)) {
      if (!want.has(cat)) continue;
      for (const id of ids) {
        if (NORMAL.has(`${cat}:${id}`) || !OPT[cat][id]) continue;
        const l = OPT[cat][id].label;
        add(`${cat}:${id}`, cat === 'pms' || cat === 'pain' || cat === 'feel' || cat === 'mind' || cat === 'digest' || cat === 'sleepq' || cat === 'hair' ? l : `${CAT[cat].name}: ${l}`);
      }
    }
    if (parts.tags) for (const t of e.custom) add(`custom:${t}`, pdfText(t).trim() || '(nur Symbol)');
    if (e.sleep) { sleepSum += e.sleep; nights++; }
    if (e.pill) pills++;
    if (parts.notes && e.note.trim()) notes.push({ n, text: e.note.trim() });
  }
  const symptoms = [...count.values()].sort((x, y) => y.n - x.n || (x.label < y.label ? -1 : 1))
    .map(r => ({ label: r.label, n: r.n, cycles: r.cycles.size, ...placement(r.phases, r.n, a.cycleLen) }));
  notes.sort((x, y) => x.n - y.n);
  // alle Zyklen, die in den Zeitraum hineinreichen – auch der, der schon davor begonnen hat
  const touched = a.periods.filter((p, i) => p.start <= today && (i + 1 >= a.periods.length || a.periods[i + 1].start > from)).length;
  return {
    touched,
    from, to: today, cycles, tracked,
    avgCycle: mean(lens), shortest: lens.length ? Math.min(...lens) : null, longest: lens.length ? Math.max(...lens) : null, counted: lens.length,
    avgPeriod: mean(plens), lastStart: a.hasData ? a.last.start : null,
    symptoms, notes, sleep: nights || pills ? { avg: nights ? Math.round(sleepSum / nights) : null, nights, pills } : null,
  };
}

const INK = '#2a1a22', MUTED = '#76626c', LINE = '#e3d6dc', ROSE = '#d8376b', BAR = '#ecdfe5';
const L = 48, R = A4.w - 48;

export function buildReport(data, a, today, { months = 6, parts = {}, name = '' } = {}) {
  const r = reportData(data, a, today, months, parts);
  const pdf = createPdf({ title: 'Zyklusbericht' });
  let y = 0;
  const page = () => { pdf.addPage(); y = 60; };
  const need = h => { if (y + h > A4.h - 62) { page(); return true; } return false; };
  const heading = s => { need(64); y += 14; pdf.text(L, y, s, { size: 13, bold: true }); y += 18; };

  page();
  pdf.text(L, y + 6, 'Zyklusbericht', { size: 24, bold: true });
  pdf.text(R, y + 6, `erstellt am ${dmy(today)}`, { size: 10, color: MUTED, align: 'right' });
  y += 26;
  pdf.text(L, y, `${name ? `${name}, ` : ''}Zeitraum ${dmy(r.from)} bis ${dmy(r.to)}, ${days(r.tracked)} mit Einträgen`, { size: 10.5, color: MUTED });
  y += 26;

  // Kennzahlen
  const dec = v => String(v).replace('.', ',');
  const facts = [
    ['Zykluslänge im Schnitt', r.avgCycle ? `${dec(r.avgCycle)} Tage` : '–', r.counted ? `aus ${r.counted} ${r.counted === 1 ? 'Zyklus' : 'Zyklen'}` : 'noch kein ganzer Zyklus'],
    ['Kürzester / längster', r.shortest ? `${r.shortest} / ${r.longest} Tage` : '–', ''],
    ['Periodendauer im Schnitt', r.avgPeriod ? `${dec(r.avgPeriod)} ${r.avgPeriod === 1 ? 'Tag' : 'Tage'}` : '–', ''],
    ['Letzte Periode begann', r.lastStart !== null ? dmy(r.lastStart) : '–', r.lastStart === null ? '' : r.lastStart === today ? 'heute' : `vor ${days(today - r.lastStart)}`.replace('Tage', 'Tagen')],
  ];
  const cw = (R - L) / 4;
  facts.forEach(([label, value, sub], i) => {
    const x = L + i * cw;
    pdf.text(x, y, label, { size: 8.5, color: MUTED });
    pdf.text(x, y + 17, value, { size: 14, bold: true });
    if (sub) pdf.text(x, y + 30, sub, { size: 8.5, color: MUTED });
  });
  y += 44;

  // Zyklen
  heading('Zyklen');
  const head = () => {
    pdf.text(L, y, 'Beginn', { size: 8.5, color: MUTED });
    pdf.text(L + 78, y, 'Länge', { size: 8.5, color: MUTED });
    pdf.text(L + 142, y, 'Periode', { size: 8.5, color: MUTED });
    pdf.text(L + 196, y, 'Stärkste Blutung', { size: 8.5, color: MUTED });
    pdf.text(L + 288, y, 'Verlauf (Periode rot)', { size: 8.5, color: MUTED });
    y += 6;
    pdf.line(L, y, R, y, LINE);
    y += 14;
  };
  if (r.cycles.length) {
    head();
    const max = Math.max(40, ...r.cycles.map(c => c.length || c.running));
    const bw = R - (L + 288);
    for (const c of r.cycles) {
      const extra = [c.note, c.extraDays ? `Zwischenblutung ${days(c.extraDays)}` : ''].filter(Boolean).join(', ');
      if (need(extra ? 30 : 18)) head();
      const len = c.length || c.running;
      pdf.text(L, y, dmy(c.start), { size: 10 });
      pdf.text(L + 78, y, c.length ? days(c.length) : `läuft, Tag ${c.running}`, { size: 10, bold: !!c.length && !c.note, color: c.note || !c.length ? MUTED : INK });
      pdf.text(L + 142, y, days(c.periodDays), { size: 10 });
      pdf.text(L + 196, y, c.flow, { size: 10 });
      pdf.rect(L + 288, y - 7, (Math.min(len, max) / max) * bw, 7, BAR);
      pdf.rect(L + 288, y - 7, (Math.min(c.periodDays, len) / max) * bw, 7, ROSE);
      if (extra) { y += 11; pdf.text(L, y, extra, { size: 8.5, color: MUTED }); }
      y += 17;
    }
  } else { pdf.text(L, y, 'In diesem Zeitraum ist keine Periode eingetragen.', { size: 10, color: MUTED }); y += 16; }

  // Beschwerden
  if (parts.body || parts.mood || parts.tags || parts.sex || (parts.sleep && r.symptoms.length)) {
    heading('Beschwerden und Beobachtungen');
    const shead = () => {
      pdf.text(L, y, 'Eintrag', { size: 8.5, color: MUTED });
      pdf.text(L + 226, y, 'Tage', { size: 8.5, color: MUTED, align: 'right' });
      pdf.text(L + 244, y, 'in Zyklen', { size: 8.5, color: MUTED });
      pdf.text(L + 318, y, 'Wann im Zyklus', { size: 8.5, color: MUTED });
      y += 6;
      pdf.line(L, y, R, y, LINE);
      y += 14;
    };
    if (r.symptoms.length) {
      shead();
      for (const s of r.symptoms.slice(0, 24)) {
        if (need(16)) shead();
        pdf.text(L, y, wrap(s.label, 10, 200)[0], { size: 10 });
        pdf.text(L + 226, y, String(s.n), { size: 10, bold: true, align: 'right' });
        pdf.text(L + 244, y, s.cycles ? `${s.cycles} von ${r.touched}` : '–', { size: 10 });
        pdf.text(L + 318, y, s.when || (s.spread ? 'verteilt' : '–'), { size: 10, color: s.when ? INK : MUTED });
        y += 15.5;
      }
      if (r.symptoms.length > 24) { pdf.text(L, y, `und ${r.symptoms.length - 24} weitere, seltener eingetragen`, { size: 9, color: MUTED }); y += 14; }
    } else { pdf.text(L, y, 'Nichts eingetragen.', { size: 10, color: MUTED }); y += 16; }
  }
  if (parts.sleep) {
    heading('Schlaf');
    pdf.text(L, y, r.sleep ? `${r.sleep.nights ? `Im Schnitt ${hm(r.sleep.avg)} (${r.sleep.nights} ${r.sleep.nights === 1 ? 'Nacht' : 'Nächte'})` : 'Keine Dauer eingetragen'}, Schlaftablette in ${r.sleep.pills} ${r.sleep.pills === 1 ? 'Nacht' : 'Nächten'}.` : 'Kein Schlaf eingetragen.', { size: 10 });
    y += 16;
  }
  if (parts.notes) {
    heading('Notizen');
    if (!r.notes.length) { pdf.text(L, y, 'Keine Notizen in diesem Zeitraum.', { size: 10, color: MUTED }); y += 16; }
    for (const nt of r.notes) {
      const lines = wrap(nt.text, 10, R - L - 78);
      lines.forEach((ln, i) => {
        need(14);
        if (!i) pdf.text(L, y, dmy(nt.n), { size: 10, bold: true });
        pdf.text(L + 78, y, ln, { size: 10 });
        y += 13.5;
      });
      y += 5;
    }
  }
  // Fußzeile auf jeder Seite
  const foot = 'Aus eigenen Einträgen in der App „Zyklus“ zusammengestellt. Keine medizinische Bewertung.';
  for (let i = 0; i < pdf.pageCount; i++) {
    pdf.toPage(i);
    pdf.line(L, A4.h - 44, R, A4.h - 44, LINE);
    pdf.text(L, A4.h - 30, foot, { size: 8, color: MUTED });
    pdf.text(R, A4.h - 30, `Seite ${i + 1} von ${pdf.pageCount}`, { size: 8, color: MUTED, align: 'right' });
  }
  return pdf.build();
}
