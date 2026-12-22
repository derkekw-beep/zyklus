import * as C from './cycle.js';
import { CATS, CHIP_CATS, CAT, OPT, NOTE_MAX, TAG_MAX, choose, toggle, cleanTags, favorites, copyTags, copyPreview, searchEntries, findText } from './tracking.js';
import * as S from './sleep.js';
import { NOTES, APP_VERSION, FEATURES, GUIDE } from './notes.js';
import { lensTo, dragTabs, slideThumbs } from './glass.js';
import { parseClue, looksLikeClue, readImportFile, mergeDays } from './importer.js';
import { buildIcs, reminderEvents } from './ics.js';
import { expectations, heatmap, yearReview } from './insights.js';
import { PUSH_DEFAULTS, PUSH_BOOLS, PUSH_TIMES, GRACE, buildSchedule, scheduleTimes, pushSupported, pushConfigured, storePlan, subscribe, sendTimes, removeDevice, takeOpened } from './push.js';
import { PARTS, buildReport } from './report.js';
import { icon } from './icons.js';

// ---------------------------------------------------------------------------
// Grundlagen
// ---------------------------------------------------------------------------
const KEY = 'zyklus-daten';
const PREFIX = new Set(['spot', 'energy', 'discharge', 'skin', 'digest', 'period']);
const VIEWS = { home: '#view-home', cal: '#view-cal', stats: '#view-stats', settings: '#view-settings' };
const RANGES = { cycleLength: [20, 45, 28], periodLength: [2, 10, 5], lutealLength: [10, 16, 14], sleepGoal: [300, 660, 480] };
const STEPS = { sleepGoal: 15 };
const PHASES = [['periode', 'Periode', 'periode'], ['follikel', 'Follikelphase', 'follikel'], ['eisprung', 'Fruchtbare Tage', 'fruchtbar'], ['luteal', 'Lutealphase', 'luteal']];
const PHASE_NAME = { periode: 'Periode', follikel: 'Follikelphase', fruchtbar: 'Fruchtbare Tage (geschätzt)', 'eisprung-tag': 'Eisprung (geschätzt)', luteal: 'Lutealphase' };
const PILL_MAX = 40;
// Symbol je Kategorie: für die Sprungleiste und die Überschriften im Tracking
const ICON = { period: '🩸', spot: '🟤', feel: '🙂', pain: '⚡', pms: '☁️', sleepq: '🌙', sleep: '🛌', sex: '❤️', bc: '💊', energy: '🔋', note: '📝', custom: '🏷️', mind: '🧠', digest: '🍽️', discharge: '💧', skin: '✨', hair: '💇', weight: '⚖️' };
// Ein- und ausschaltbare Bereiche (unter „Mehr“ → Startseite und Tracking): Schlüssel, Titel, Erklärung
const SHOW = [
  ['quick', 'Schnell eintragen', 'Deine häufigsten Einträge zum Antippen auf „Heute“ und oben im Tracking.'],
  ['week', 'Was als Nächstes kommt', 'Die nächsten Perioden und fruchtbaren Tage auf „Heute“.'],
  ['expect', 'Was dich erwartet', 'Was du an dieser Stelle im Zyklus oft hattest.'],
  ['sleep', 'Schlaf-Karte', '„Schlafen gehen“ und „Wie hast du geschlafen?“ auf „Heute“.'],
  ['jump', 'Sprungleiste', 'Reihe mit allen Kategorien oben im Tracking.'],
];
const FAV_DAYS = 90; // Favoriten: was in den letzten 90 Tagen am häufigsten eingetragen wurde
// Vorschläge zum Antippen, solange es noch zu wenige eigene Favoriten gibt
const STARTERS = [['feel', 'gut'], ['feel', 'reizbar'], ['pain', 'kraempfe'], ['pain', 'kopf'], ['energy', 'muede'], ['energy', 'geladen']];
// Farbthemen: id, Name, Akzent + Farbton (für die Auswahl)
const THEMES = [
  ['rose', 'Rosé', '#c02f68', '#fadce6'],
  ['lavendel', 'Lavendel', '#7446c2', '#e6dcfb'],
  ['salbei', 'Salbei', '#3d7656', '#d9ead5'],
  ['pfirsich', 'Pfirsich', '#b84a24', '#fdddca'],
  ['ozean', 'Ozean', '#2563ad', '#d5e4f7'],
];
const THEME = Object.fromEntries(THEMES.map(t => [t[0], t]));
const MODES = [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const D = n => new Date(n * C.DAY);
const fmt = o => { const f = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...o }); return n => f.format(D(n)); };
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fTitle = fmt({ day: 'numeric', month: 'long' });
const fWdTitle = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fShort = fmt({ weekday: 'short', day: 'numeric', month: 'numeric' });
const fDMon = fmt({ day: 'numeric', month: 'short' });
const fDMY = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });
const fMonth = fmt({ month: 'long', year: 'numeric' });
const fMonthName = fmt({ month: 'long' });
const WD1 = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];
const WD2 = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const weekdayIdx = n => (D(n).getUTCDay() + 6) % 7;
const yearOf = n => D(n).getUTCFullYear();
const monthOf = n => D(n).getUTCMonth();
// „2.–5. Jan.“ oder „31. Jan. – 3. Feb.“
const fRange = (a, b) => (a === b ? fDMon(a) : monthOf(a) === monthOf(b) && yearOf(a) === yearOf(b) ? `${D(a).getUTCDate()}.–${fDMon(b)}` : `${fDMon(a)} – ${fDMon(b)}`);
const inDays = n => { const d = n - today; return d === 0 ? 'heute' : d === 1 ? 'morgen' : d === -1 ? 'gestern' : d > 0 ? `in ${d} Tagen` : `vor ${-d} Tagen`; };
const fmtSleep = m => (m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}`);
const fmtHM = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Std.`; // kurz, für schmale Spalten
const bigSleep = m => `${m >= 60 ? `<b>${Math.floor(m / 60)}</b> Std. ` : ''}${m % 60 || m < 60 ? `<b>${m % 60}</b> Min.` : ''}`;
const fmtDiff = m => `${m >= 0 ? '+' : '−'}${Math.abs(m) >= 60 ? fmtSleep(Math.abs(m)) : `${Math.abs(m)} Min.`}`;
const nowMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
function greeting(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 11) return 'Guten Morgen';
  if (h >= 11 && h < 18) return 'Guten Tag';
  if (h >= 18 && h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}
const homeTitle = () => `${greeting()}${state.settings.name ? `, ${state.settings.name}` : ''}`;
const fmtKg = w => `${w.toLocaleString('de-DE', { maximumFractionDigits: 1 })} kg`;
const clone = o => JSON.parse(JSON.stringify(o));

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// ---------------------------------------------------------------------------
// Daten: nur localStorage auf diesem Gerät
// ---------------------------------------------------------------------------
function freshData() {
  return {
    app: 'zyklus',
    version: 1,
    days: {},
    settings: { name: '', cycleLength: 28, periodLength: 5, lutealLength: 14, sleepGoal: 480, showFertile: true, hiddenCats: [], customTags: [], pillName: '', zoomLock: true, theme: 'rose', mode: 'auto', glass: true, catOrder: [], push: { ...PUSH_DEFAULTS }, show: Object.fromEntries(SHOW.map(x => [x[0], true])),
      remind: { period: true, fertile: false, pill: false, pillTime: 21 * 60, track: false, trackTime: 20 * 60 + 30 } },
    meta: { created: new Date().toISOString(), lastBackup: null, backupLater: null, seenVersion: null, guideSeen: false, sleepStart: null, sleepPill: false, sleepPillAt: null, pillSince: C.toIso(C.todayNum()), icsExport: null },
  };
}
// sleep: Minuten, bed/wake: Uhrzeit (Min. seit Mitternacht) der Nacht VOR diesem Tag, pill: Schlaftablette in dieser Nacht
const blankEntry = () => ({ tags: {}, custom: [], sleep: null, bed: null, wake: null, pill: null, weight: null, note: '' });
const hasSleepInfo = e => !!e.sleep || e.bed !== null || e.wake !== null || !!e.pill;
const hasContent = e => Object.keys(e.tags).length > 0 || e.custom.length > 0 || hasSleepInfo(e) || !!e.weight || !!e.note.trim();
const hasExtra = e => Object.keys(e.tags).some(k => k !== 'period') || e.custom.length > 0 || hasSleepInfo(e) || !!e.weight || !!e.note.trim();

function strList(v, maxLen, maxCount) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    if (typeof x !== 'string') continue;
    const t = x.trim().replace(/\s+/g, ' ').slice(0, maxLen);
    if (t && !out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= maxCount) break;
  }
  return out;
}

function cleanEntry(v) {
  if (!v || typeof v !== 'object') return null;
  const e = blankEntry();
  e.tags = cleanTags(v.tags);
  e.custom = strList(v.custom, 30, TAG_MAX);
  const sl = Number(v.sleep);
  if (v.sleep != null && Number.isFinite(sl) && sl > 0 && sl <= 1440) e.sleep = Math.round(sl);
  if (S.isTime(v.bed)) e.bed = v.bed;
  if (S.isTime(v.wake)) e.wake = v.wake;
  // Sind beide Uhrzeiten da, gilt die daraus berechnete Dauer (sonst passen Zeiten und Dauer nicht zusammen)
  if (e.bed !== null && e.wake !== null) {
    const calc = S.durationFromTimes(e.bed, e.wake);
    // Eine gemessene Dauer (Timer) bleibt, solange sie höchstens 1 Std. von den Uhrzeiten abweicht –
    // so stimmt auch die Nacht der Zeitumstellung. Sonst gelten die Uhrzeiten.
    if (calc === null) e.sleep = null;
    else if (!e.sleep || Math.abs(e.sleep - calc) > 60) e.sleep = calc;
  }
  if (v.pill && typeof v.pill === 'object') {
    e.pill = {
      at: S.isTime(v.pill.at) ? v.pill.at : null,
      name: typeof v.pill.name === 'string' ? v.pill.name.trim().slice(0, PILL_MAX) : '',
    };
  }
  const w = Number(v.weight);
  if (v.weight != null && Number.isFinite(w) && w >= 20 && w <= 300) e.weight = Math.round(w * 10) / 10;
  if (typeof v.note === 'string') e.note = v.note.slice(0, NOTE_MAX);
  return hasContent(e) ? e : null;
}

function normalize(o) {
  const d = freshData();
  if (!o || typeof o !== 'object') return d;
  const s = o.settings && typeof o.settings === 'object' ? o.settings : {};
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    const n = Math.round(Number(s[k]));
    if (Number.isFinite(n)) d.settings[k] = Math.min(hi, Math.max(lo, n));
  }
  if (typeof s.showFertile === 'boolean') d.settings.showFertile = s.showFertile;
  if (typeof s.zoomLock === 'boolean') d.settings.zoomLock = s.zoomLock;
  if (typeof s.glass === 'boolean') d.settings.glass = s.glass;
  if (typeof s.theme === 'string' && THEME[s.theme]) d.settings.theme = s.theme;
  if (MODES.some(m => m[0] === s.mode)) d.settings.mode = s.mode;
  if (Array.isArray(s.catOrder)) d.settings.catOrder = [...new Set(s.catOrder.filter(id => typeof id === 'string' && CAT[id]))];
  if (s.show && typeof s.show === 'object') for (const [k] of SHOW) if (typeof s.show[k] === 'boolean') d.settings.show[k] = s.show[k];
  if (s.push && typeof s.push === 'object') {
    for (const k of PUSH_BOOLS) if (typeof s.push[k] === 'boolean') d.settings.push[k] = s.push[k];
    for (const k of PUSH_TIMES) if (S.isTime(s.push[k])) d.settings.push[k] = s.push[k];
  }
  if (s.remind && typeof s.remind === 'object') {
    for (const k of ['period', 'fertile', 'pill', 'track']) if (typeof s.remind[k] === 'boolean') d.settings.remind[k] = s.remind[k];
    for (const k of ['pillTime', 'trackTime']) if (S.isTime(s.remind[k])) d.settings.remind[k] = s.remind[k];
  }
  if (typeof s.name === 'string') d.settings.name = s.name.trim().slice(0, 30);
  if (typeof s.pillName === 'string') d.settings.pillName = s.pillName.trim().slice(0, PILL_MAX);
  if (Array.isArray(s.hiddenCats)) d.settings.hiddenCats = s.hiddenCats.filter(id => CAT[id] && !CAT[id].fixed);
  d.settings.customTags = strList(s.customTags, 30, TAG_MAX);
  if (o.meta && typeof o.meta.created === 'string') d.meta.created = o.meta.created;
  if (o.meta && typeof o.meta.lastBackup === 'string' && Number.isFinite(Date.parse(o.meta.lastBackup))) d.meta.lastBackup = o.meta.lastBackup;
  if (o.meta && typeof o.meta.backupLater === 'string' && Number.isFinite(Date.parse(o.meta.backupLater))) d.meta.backupLater = o.meta.backupLater;
  if (o.meta && typeof o.meta.seenVersion === 'string') d.meta.seenVersion = o.meta.seenVersion;
  if (o.meta && o.meta.guideSeen === true) d.meta.guideSeen = true;
  if (o.meta && o.meta.icsExport && typeof o.meta.icsExport.at === 'string' && Number.isFinite(Date.parse(o.meta.icsExport.at))) {
    d.meta.icsExport = { at: o.meta.icsExport.at, period: C.isValidIso(o.meta.icsExport.period) ? o.meta.icsExport.period : null };
  }
  // Schlaf-Timer und abgehakte Tablette: bis 7 Tage übernehmen, settleSleep() räumt dann sauber auf
  const recent = t => Number.isFinite(t) && Date.now() - t >= 0 && Date.now() - t < 7 * 86400e3;
  if (o.meta && recent(o.meta.sleepStart)) d.meta.sleepStart = o.meta.sleepStart;
  if (o.meta && o.meta.sleepPill === true && recent(o.meta.sleepPillAt)) {
    d.meta.sleepPill = true;
    d.meta.sleepPillAt = o.meta.sleepPillAt;
  }
  // Ab wann Tabletten getrackt werden (ältere Nächte zählen im Vergleich nicht als "ohne Tablette")
  if (o.meta && C.isValidIso(o.meta.pillSince)) d.meta.pillSince = o.meta.pillSince;
  else needsSave = true;
  if (o.days && typeof o.days === 'object') {
    for (const [iso, v] of Object.entries(o.days)) {
      if (!C.isValidIso(iso)) continue;
      const e = cleanEntry(v);
      if (e) d.days[iso] = e;
    }
  }
  return d;
}

let storageOk = true;
let needsSave = false; // Migration hat etwas ergänzt, das gespeichert werden muss
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { storageOk = false; return freshData(); }
  if (!raw) return freshData();
  try { return normalize(JSON.parse(raw)); } catch {
    // kaputte Daten nicht überschreiben, sondern beiseitelegen
    try { localStorage.setItem(`${KEY}-defekt-${Date.now()}`, raw); } catch { /* egal */ }
    return freshData();
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOk = true;
    schedulePushSync(); // der Plan für Mitteilungen hängt an den Einträgen
  } catch {
    storageOk = false;
    toast('Speichern hat nicht geklappt – Speicher voll oder gesperrt');
  }
  return storageOk;
}
function entry(n) {
  const e = state.days[C.toIso(n)];
  return e ? JSON.parse(JSON.stringify(e)) : blankEntry();
}
function putEntry(n, e) {
  const iso = C.toIso(n);
  const c = cleanEntry(e);
  if (c) state.days[iso] = c;
  else delete state.days[iso];
}

let state = load();
let today = C.todayNum();
let A = C.analyze(state, today);
const ui = {
  tab: 'home', y: yearOf(today), m: monthOf(today), mark: false, statsTab: 'cycle', page: null, folds: new Set(),
  wheelDay: null, calSel: null, calView: 'month', lens: null, patCat: null, allCycles: false, searchQ: '', reviewYear: yearOf(today), forceSleep: 0,
};

function refresh() {
  const before = today;
  today = C.todayNum();
  if (today !== before) {
    // Neuer Tag: Was auf dem bisherigen „Heute“ stand, wandert mit – sonst landet der nächste Tipp auf gestern
    const follow = ui.tab !== 'cal' || (!ui.mark && (ui.calSel === null || ui.calSel === before)); // ein selbst gewählter Tag bleibt stehen
    if (ui.calSel === before) ui.calSel = null;
    if (follow && ui.y === yearOf(before) && ui.m === monthOf(before)) { ui.y = yearOf(today); ui.m = monthOf(today); }
  }
  A = C.analyze(state, today);
  // Neuzeichnen ersetzt die Knöpfe – wer mit Tastatur oder VoiceOver bedient, soll seine Stelle nicht verlieren
  const key = focusKey(document.activeElement);
  render();
  if (tr.n !== null) { renderTrTitle(); renderWeek(); }
  if (key) { const el = $(key); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
}
function focusKey(el) {
  if (!el || el === document.body || !el.closest || !el.closest('main')) return '';
  if (el.id) return `#${CSS.escape(el.id)}`;
  for (const k of ['q', 'qtag', 'flow', 'day', 'act', 'tab']) if (el.dataset[k] !== undefined) return `${VIEWS[ui.tab]} [data-${k}="${CSS.escape(el.dataset[k])}"]`;
  return '';
}
// Datumswechsel um Mitternacht bei offener App: sofort nachziehen, damit nichts auf dem Vortag landet
function checkNewDay() {
  if (C.todayNum() !== today) refresh();
}
function commit() { const ok = save(); refresh(); return ok; }

// Tage ändern mit „Rückgängig“: merkt sich den Stand der Tage, führt fn aus, speichert und bietet die Rücknahme an.
function change(ns, fn, msg, more = {}) {
  const before = ns.map(n => { const iso = C.toIso(n); return [iso, state.days[iso] ? clone(state.days[iso]) : null]; });
  fn();
  if (!commit()) return false; // Fehlermeldung kam schon
  if (msg) toast(msg, { action: 'Rückgängig', run: () => { if (restoreDays(before)) toast('Rückgängig gemacht'); }, ...more });
  else if (toastRun) hideToast(); // ein älteres „Rückgängig“ würde diese Änderung mit verwerfen
  return true;
}
function restoreDays(before) {
  for (const [iso, e] of before) { if (e) state.days[iso] = e; else delete state.days[iso]; }
  return commit();
}

// ---------------------------------------------------------------------------
// Bewegung, Farben, Dialoge
// ---------------------------------------------------------------------------
// Animationen nur, wenn in iOS nicht „Bewegung reduzieren“ eingeschaltet ist
const motionOk = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
function replay(el, cls, ms) {
  if (!el || !motionOk()) return;
  el.classList.remove(cls);
  void el.offsetWidth; // Animation neu starten
  el.classList.add(cls);
  clearTimeout(el._animT);
  el._animT = setTimeout(() => el.classList.remove(cls), ms);
}
const pop = el => replay(el, 'pop', 400);
const fadeIn = el => replay(el, 'fade-in', 300);

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
let applied = '';
let themeFadeT = null;
function applyTheme(fade = false) {
  const id = THEME[state.settings.theme] ? state.settings.theme : 'rose';
  const mode = state.settings.mode === 'auto' ? (darkQuery.matches ? 'dark' : 'light') : state.settings.mode;
  const root = document.documentElement;
  root.toggleAttribute('data-solid', !state.settings.glass);
  if (`${id}|${mode}` === applied) return;
  if (fade && motionOk()) {
    root.classList.add('theme-fade');
    clearTimeout(themeFadeT);
    themeFadeT = setTimeout(() => root.classList.remove('theme-fade'), 600);
  }
  if (id === 'rose') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', id);
  root.setAttribute('data-mode', mode);
  applied = `${id}|${mode}`;
  syncBar();
}
darkQuery.addEventListener('change', () => applyTheme(true));
// Himmel hinter der Seite: auf „Heute“ in der Farbe der gewählten Zyklusphase, sonst im Ton des Farbthemas.
// Die Statusleiste bekommt dieselbe Farbe.
let sky = '';
function setSky(phase) {
  if (phase === sky) return;
  sky = phase;
  document.documentElement.setAttribute('data-sky', phase || 'none');
  syncBar();
}
function syncBar() {
  const c = getComputedStyle(document.documentElement).getPropertyValue('--sky').trim();
  if (c) for (const m of $$('meta[name="theme-color"]')) m.setAttribute('content', c);
}

// Rückfrage als Blatt von unten. buttons: [Schlüssel, Text, Art] – Ergebnis: Schlüssel oder null (Abbruch)
let askResolve = null;
function ask({ title, text = '', buttons }) {
  if (askResolve) endAsk(null);
  const dlg = $('#ask');
  if (dlg.contains($('#toast'))) document.body.append($('#toast'));
  dlg.innerHTML = `<div class="ask-in"><h2 id="ask-title">${esc(title)}</h2>${text ? `<p class="ask-text">${esc(text)}</p>` : ''}
    <div class="ask-btns">${buttons.map(([k, label, kind]) => `<button class="btn wide ${kind || ''}" data-ask="${k}">${esc(label)}</button>`).join('')}<button class="btn wide ghost" data-ask="">Abbrechen</button></div></div>`;
  dlg.showModal();
  return new Promise(resolve => { askResolve = resolve; });
}
function endAsk(v) {
  const r = askResolve;
  askResolve = null;
  if ($('#ask').open) $('#ask').close();
  if (r) r(v || null);
}
const confirmSheet = (title, text, label, kind = 'primary') => ask({ title, text, buttons: [['ok', label, kind]] }).then(v => v === 'ok');

// Blatt mit eigenem Inhalt (Suche, Bericht, Kategorien, Neuigkeiten)
let sheetDraw = null; // zeichnet den Inhalt neu, solange das Blatt offen ist
function openSheet(title, draw, cls = '') {
  sheetDraw = draw;
  const dlg = $('#sheet');
  dlg.className = `sheet ${cls}`;
  $('#sheet-title').textContent = title;
  $('#sheet-body').innerHTML = draw();
  if (!dlg.open) dlg.showModal();
  $('#sheet-body').scrollTop = 0;
}
function closeSheet() { if ($('#sheet').open) $('#sheet').close(); }
function redrawSheet() { if (sheetDraw && $('#sheet').open) { $('#sheet-body').innerHTML = sheetDraw(); slideThumbs(); } }

// ---------------------------------------------------------------------------
// Ansichten
// ---------------------------------------------------------------------------
function render() {
  applyTheme();
  applyZoomLock();
  for (const [k, sel] of Object.entries(VIEWS)) $(sel).hidden = k !== ui.tab;
  $$('.tabs button[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false'));
  lensTo(ui.tab);
  if (ui.tab !== 'home' || !A.hasData) setSky('');
  ({ home: renderHome, cal: renderCal, stats: renderStats, settings: renderSettings })[ui.tab]();
  renderTop();
  slideThumbs();
}
// Kopfzeile: Titel, links ggf. „zurück“, rechts die Knöpfe der Ansicht
function renderTop() {
  const btn = (act, ic, label, extra = '') => `<button class="round" data-act="${act}" aria-label="${label}"${extra}>${icon(ic)}</button>`;
  let title = homeTitle(), back = '', actions = '';
  if (ui.tab === 'cal') {
    const year = ui.calView === 'year';
    title = year ? String(ui.y) : fMonth(Math.round(Date.UTC(ui.y, ui.m, 1) / C.DAY));
    actions = `${btn('cal-prev', 'left', year ? 'Vorheriges Jahr' : 'Vorheriger Monat')}${btn('cal-next', 'right', year ? 'Nächstes Jahr' : 'Nächster Monat')}`;
  } else if (ui.tab === 'stats') title = 'Statistik';
  else if (ui.tab === 'settings') {
    title = ui.page ? PAGES[ui.page].title : 'Mehr';
    if (ui.page) back = btn('page-back', 'left', 'Zurück zu „Mehr“');
  }
  $('#title').textContent = title;
  $('#top-back').innerHTML = back;
  $('#top-actions').innerHTML = actions;
}

function switchTab(tab, page = null) {
  if (tab !== 'home') ui.wheelDay = null; // zurück auf „Heute“ zeigt wieder heute
  if (tab !== 'cal') ui.mark = false; // sonst trägt der nächste Tipp im Kalender unbemerkt eine Periode ein
  const changed = tab !== ui.tab || page !== ui.page;
  ui.tab = tab;
  ui.page = tab === 'settings' ? page : null;
  render();
  window.scrollTo(0, 0);
  if (changed) fadeIn($(VIEWS[tab]));
}

// --- Bausteine -----------------------------------------------------------------------------
function tagInfo(cat, id) {
  if (cat === 'custom') return { label: id, emoji: '🏷️', tone: 'violet' };
  const c = CAT[cat];
  const o = c && OPT[cat] && OPT[cat][id];
  if (!o) return null;
  return { label: PREFIX.has(cat) ? `${c.name}: ${o.label}` : o.label, emoji: o.emoji, tone: c.tone };
}
const miniChip = (t, extra = '') => `<span class="mini-chip tone-${t.tone}"><span class="em" aria-hidden="true">${t.emoji}</span>${esc(t.label)}${extra}</span>`;
// Alles, was an einem Tag eingetragen ist. skip: „kategorie:id“, die schon woanders zu sehen sind
function entrySummary(e, skip = new Set()) {
  const chips = [];
  for (const c of CHIP_CATS) for (const id of e.tags[c.id] || []) if (!skip.has(`${c.id}:${id}`) && OPT[c.id][id]) chips.push(miniChip(tagInfo(c.id, id)));
  for (const t of e.custom) if (!skip.has(`custom:${t}`)) chips.push(miniChip(tagInfo('custom', t)));
  if (e.sleep || e.bed !== null || e.wake !== null) {
    const times = e.bed !== null && e.wake !== null ? ` (${S.fmtTime(e.bed)}–${S.fmtTime(e.wake)})` : '';
    chips.push(miniChip({ tone: 'indigo', emoji: '🛌', label: `${e.sleep ? `${fmtSleep(e.sleep)} Schlaf` : 'Schlaf'}${times}` }));
  }
  if (e.pill) chips.push(miniChip({ tone: 'indigo', emoji: '💊', label: ['Schlaftablette', e.pill.at !== null ? `${S.fmtTime(e.pill.at)} Uhr` : '', e.pill.name].filter(Boolean).join(', ') }));
  if (e.weight) chips.push(miniChip({ tone: 'blue', emoji: '⚖️', label: fmtKg(e.weight) }));
  let html = chips.length ? `<div class="mini-chips">${chips.join('')}</div>` : '';
  if (e.note.trim()) html += `<p class="note-text">${esc(e.note.trim())}</p>`;
  return html;
}
// Zyklus und Phase eines Tages (Eisprung und fruchtbare Tage nur, wenn sie angezeigt werden sollen)
function dayPhase(n) {
  const cyc = A.hasData ? C.cycleAt(n, A, today) : null;
  if (!cyc) return null;
  const info = C.dayInfoAt(n, cyc);
  let phase = info.phase;
  if (!state.settings.showFertile && (phase === 'fruchtbar' || phase === 'eisprung-tag')) phase = n < cyc.win.ov ? 'follikel' : 'luteal';
  return { cyc, info, phase };
}
// Tag in der laufenden Periode, an dem nichts eingetragen ist: nicht als Tatsache hinstellen
const periodGap = (p, n) => p.phase === 'periode' && p.cyc.kind === 'current' && n < today && n > A.last.end && !C.isPeriodDay(state.days[C.toIso(n)]);
const skyOf = phase => ({ 'eisprung-tag': 'fruchtbar', unklar: '' }[phase] ?? phase);
const phaseDot = phase => (skyOf(phase) ? `<i class="dot ph-${skyOf(phase)}" aria-hidden="true"></i>` : '');

// --- Tageskarte: auf „Heute“ (für den Tag am Rad) und im Kalender (für den angetippten Tag) --------
// Ein Tipp trägt ein und speichert sofort, ein zweiter nimmt es wieder heraus.
// Der Tag selbst zählt bei den häufigsten Einträgen nicht mit, sonst würde sich die Reihe unter dem Finger umsortieren.
const daysBut = n => ({ ...state.days, [C.toIso(n)]: null });
function quickPicks(n) {
  const hidden = state.settings.hiddenCats;
  const out = favorites(daysBut(n), C.toIso(today - FAV_DAYS), { skip: hidden, max: 8 }).map(f => [f.cat, f.id]);
  for (const [cat, id] of STARTERS) if (out.length < 6 && !hidden.includes(cat) && !out.some(x => x[0] === cat && x[1] === id)) out.push([cat, id]);
  return out;
}
const DROPS = { leicht: 1, mittel: 2, stark: 3, sehrstark: 4 };
const flowRow = (cur, attr) => `<div class="flow" role="group" aria-label="Periode, Stärke">${CAT.period.opts.map(([id, label]) => `<button class="flow-btn f${DROPS[id]}${cur === id ? ' on' : ''}" ${attr(id)} aria-pressed="${cur === id}" aria-label="Periode: ${label}">${icon('drop')}<span>${label}</span></button>`).join('')}</div>`;
function sinceRow() {
  const late = A.overdue >= 14;
  return `<div class="since"><p><b>${late ? 'Periode vergessen einzutragen?' : 'Ist deine Periode da?'}</b></p>
    <div class="since-btns">${[['0', 'Seit heute'], ['1', 'Seit gestern'], ['2', 'Seit vorgestern']].map(([d, l]) => `<button class="btn small" data-act="period-since" data-d="${d}">${l}</button>`).join('')}</div>
    ${late ? '<button class="link" data-act="start-mark">Im Kalender nachtragen</button>' : ''}</div>`;
}
function dayCard(n, where) {
  const p = dayPhase(n);
  if (n > today) return futureCard(n, p);
  const e = state.days[C.toIso(n)] || null;
  const home = where === 'home';
  const title = n === today ? (home ? 'Wie geht’s dir heute?' : `Heute, ${fTitle(n)}`) : cap(fLong(n));
  const sub = !(home && n === today) && p ? `<p class="day-sub">${phaseDot(p.phase)}Zyklustag ${p.info.day}${PHASE_NAME[p.phase] && !periodGap(p, n) ? `, ${PHASE_NAME[p.phase]}` : ''}</p>` : '';
  const cur = e && C.isPeriodDay(e) ? e.tags.period[0] : null;
  const skip = new Set(cur ? [`period:${cur}`] : []);
  let picks = '';
  if (state.settings.show.quick) {
    picks = quickPicks(n).map(([cat, id]) => {
      const t = tagInfo(cat, id);
      if (!t) return '';
      const on = !!e && (cat === 'custom' ? e.custom.includes(id) : (e.tags[cat] || []).includes(id));
      if (on) skip.add(`${cat}:${id}`);
      return `<button class="chip compact tone-${t.tone}${on ? ' on' : ''}" ${cat === 'custom' ? `data-qtag="${esc(id)}"` : `data-q="${cat}:${id}"`} data-n="${n}" aria-pressed="${on}"><span class="em" aria-hidden="true">${t.emoji}</span>${esc(t.label)}</button>`;
    }).join('');
    picks = picks && `<div class="chips quick">${picks}</div>`;
  }
  const rest = e ? entrySummary(e, skip) : '';
  return `<div class="card day-card">
    <div class="card-head"><div><h3>${esc(title)}</h3>${sub}</div><button class="btn small tonal" data-act="open-day" data-n="${n}">${e ? 'Bearbeiten' : 'Mehr eintragen'}</button></div>
    ${n === today && A.hasData && A.due && !A.ongoing ? sinceRow() : ''}
    <p class="mini-label">Periode</p>
    ${flowRow(cur, id => `data-flow="${id}" data-n="${n}"`)}
    ${picks}
    ${rest ? `<div class="rest">${rest}</div>` : ''}
  </div>`;
}
const PHASE_HELP = {
  periode: 'Voraussichtlich Periode.',
  follikel: 'Die Zeit nach der Periode. Der Körper bereitet den nächsten Eisprung vor.',
  fruchtbar: 'Rund um den Eisprung. Nur eine Kalender-Schätzung, kein Verhütungsmittel.',
  'eisprung-tag': 'Geschätzter Eisprung. Nur eine Kalender-Schätzung, kein Verhütungsmittel.',
  luteal: 'Nach dem Eisprung bis zur nächsten Periode. In den letzten Tagen davor können PMS-Beschwerden auftreten.',
};
// Was hattest du früher an der Stelle im Zyklus, auf die Tag n fällt? Rechnet n auf den laufenden Zyklus um.
function expectAt(n) {
  if (!state.settings.show.expect || !A.hasData || (A.due && !A.ongoing)) return [];
  let u = n;
  if (n >= A.futureStart) {
    const off = (n - A.futureStart) % A.cycleLen;
    u = A.last.start + off >= today ? A.last.start + off : A.futureStart + off;
  }
  return expectations(state, A, u, { days: 1 }).items.map(i => tagInfo(i.cat, i.id)).filter(Boolean);
}
function futureCard(n, p) {
  const ex = expectAt(n);
  const what = !A.hasData ? 'Sobald eine Periode eingetragen ist, steht hier die Vorhersage.' : !p ? 'So weit reicht die Vorhersage nicht.' : PHASE_HELP[p.phase] || '';
  return `<div class="card day-card future">
    <div class="card-head"><div><h3>${esc(cap(fLong(n)))}</h3>${p ? `<p class="day-sub">${phaseDot(p.phase)}Zyklustag ${p.info.day}${PHASE_NAME[p.phase] ? `, ${PHASE_NAME[p.phase]}` : ''}</p>` : ''}</div><span class="when">${inDays(n)}</span></div>
    ${what ? `<p class="muted">${what}</p>` : ''}
    ${ex.length ? `<p class="mini-label">An dieser Stelle hattest du oft</p><div class="mini-chips">${ex.map(t => miniChip(t)).join('')}</div>` : ''}
  </div>`;
}

// --- Tagesrad: ein Blatt pro Zyklustag, zum Drehen -----------------------------------------------
// acc: Bruchteil eines Tages, um den der Finger über den gewählten Tag hinaus gedreht hat (−0,5 … 0,5)
// angle: aktuell gezeichneter Winkel der Markierung · key/host: welcher Zyklus gerade gezeichnet ist
const wheel = { dragging: false, id: null, lastAng: 0, startAng: 0, acc: 0, moved: 0, el: null, cyc: null, angle: 0, raf: 0, key: '', host: null, bloom: true, petals: [], big: [] };
const wheelSel = () => (ui.wheelDay === null ? today : ui.wheelDay);
function wheelBounds() {
  return { min: A.periods[0].start, max: A.futureStart + C.AHEAD * A.cycleLen - 1 };
}
const R0 = 70; // Innenradius der Blätter
const PETAL = { day: 20, fertile: 26, ov: 33, pred: 25, leicht: 25, mittel: 30, stark: 35, sehrstark: 39 };
function wheelSvg(cyc, sel) {
  const L = cyc.len, step = 360 / L;
  const w = Math.max(1.4, Math.min(15, ((2 * Math.PI * (R0 + 6)) / L) * 0.76));
  const showF = state.settings.showFertile && cyc.win;
  let petals = '';
  for (let d = 0; d < L; d++) {
    const n = cyc.start + d;
    const e = state.days[C.toIso(n)];
    let cls = 'base', len = PETAL.day;
    if (n <= today && C.isPeriodDay(e)) { cls = 'period'; len = PETAL[e.tags.period[0]] || PETAL.mittel; }
    else if (n >= cyc.pStart && n <= cyc.pEnd) { cls = n >= cyc.predFrom ? 'pred' : 'gap'; len = PETAL.pred; }
    else if (showF && n === cyc.win.ov) { cls = 'ov'; len = PETAL.ov; }
    else if (showF && n >= cyc.win.start && n <= cyc.win.end) { cls = 'fertile'; len = PETAL.fertile; }
    if (n > today) cls += ' later';
    else if (e && hasExtra(e)) cls += ' logged';
    petals += `<g transform="rotate(${((d + 0.5) * step).toFixed(2)} 120 120)"><rect class="petal ${cls}" style="--i:${d}" x="${(120 - w / 2).toFixed(2)}" y="${120 - R0 - len}" width="${w.toFixed(2)}" height="${len}" rx="${(w / 2).toFixed(2)}"/>${n === today ? `<circle class="today-dot" cx="120" cy="${120 - R0 + 9.6}" r="2.3"/>` : ''}</g>`;
  }
  // Markierung oben (12 Uhr) gezeichnet und per Drehung platziert – so kann sie stufenlos gleiten
  const mw = Math.max(15, w + 10);
  const capsule = (cls, by) => `<rect class="${cls}" x="${(120 - mw / 2 + by).toFixed(2)}" y="${120 - R0 - 44 + by}" width="${(mw - 2 * by).toFixed(2)}" height="${48 - 2 * by}" rx="${(mw / 2 - by).toFixed(2)}"/>`;
  return `<svg class="ring" viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/></linearGradient></defs><g class="petals">${petals}</g><g class="ring-marker-g" transform="rotate(${markerAngle(cyc, sel - cyc.start + 0.5).toFixed(2)} 120 120)">${capsule('rm-halo', -1.5)}${capsule('ring-marker', 0)}${capsule('rm-rim', 1.8)}</g></svg>`;
}
// Winkel (Grad, im Uhrzeigersinn ab 12 Uhr) für eine Stelle im Zyklus; pos in Tagen ab Zyklusbeginn
const markerAngle = (cyc, pos) => (pos / cyc.len) * 360;
function setMarkerAngle(a) {
  wheel.angle = a;
  const g = wheel.host && wheel.host.querySelector('.ring-marker-g');
  if (g) g.setAttribute('transform', `rotate(${a.toFixed(2)} 120 120)`);
  // Die Markierung ist eine Linse: Blätter darunter erscheinen größer
  const pos = (a / 360) * wheel.petals.length - 0.5;
  for (const p of wheel.big) p.style.transform = '';
  wheel.big = [];
  for (let d = Math.max(0, Math.ceil(pos - 1.3)); d <= Math.min(wheel.petals.length - 1, pos + 1.3); d++) {
    const f = 1 - Math.abs(d - pos) / 1.3;
    wheel.petals[d].style.transform = `scale(${(1 + 0.36 * f).toFixed(3)}, ${(1 + 0.14 * f).toFixed(3)})`;
    wheel.big.push(wheel.petals[d]);
  }
}
// Markierung zum Ziel gleiten lassen (ease-out), ohne Bewegung oder bei „Bewegung reduzieren“ direkt setzen
function moveMarker(target, animate) {
  cancelAnimationFrame(wheel.raf);
  const from = wheel.angle;
  if (!animate || !motionOk() || Math.abs(target - from) < 0.05) { setMarkerAngle(target); return; }
  const t0 = performance.now();
  const dur = Math.min(320, 140 + Math.abs(target - from) * 1.2);
  const step = now => {
    const p = Math.max(0, Math.min(1, (now - t0) / dur));
    setMarkerAngle(from + (target - from) * (1 - Math.pow(1 - p, 3)));
    if (p < 1) wheel.raf = requestAnimationFrame(step);
  };
  wheel.raf = requestAnimationFrame(step);
}
// Beim Drehen: Markierung folgt dem Finger stufenlos
function followFinger() {
  if (!wheel.cyc) return;
  cancelAnimationFrame(wheel.raf);
  setMarkerAngle(markerAngle(wheel.cyc, wheelSel() - wheel.cyc.start + 0.5 + wheel.acc));
}
// Beim Loslassen: weich auf die Mitte des gewählten Tages einrasten
function snapWheel() {
  wheel.acc = 0;
  if (wheel.cyc) moveMarker(markerAngle(wheel.cyc, wheelSel() - wheel.cyc.start + 0.5), true);
}
// Text unter dem Rad. Immer gleich hoch (CSS), damit beim Drehen nichts springt.
function wheelInfo(p, sel) {
  const { cyc, info, phase } = p;
  if (sel === today) {
    const st = homeStatus();
    const chip = PHASE_NAME[phase] && !A.overdue && phase !== 'periode' ? `<p class="phase-chip">${phaseDot(phase)}${PHASE_NAME[phase]}</p>` : '';
    // ohne die Karte „Was als Nächstes kommt“ stehen die nächsten fruchtbaren Tage hier
    const fert = state.settings.show.week ? null : upcoming(20).find(u => u.kind === 'fruchtbar');
    return `${chip}<h2 class="status">${esc(st.head)}</h2>${st.sub ? `<p class="status-sub">${esc(st.sub)}</p>` : ''}${fert ? `<p class="status-sub">Fruchtbare Tage ${fRange(fert.from, fert.to)}</p>` : ''}`;
  }
  const e = state.days[C.toIso(sel)];
  let head = PHASE_NAME[phase] || `Zyklustag ${info.day}`;
  if (phase === 'periode') head = periodGap(p, sel) ? 'Periode nicht eingetragen' : info.predicted && !C.isPeriodDay(e) ? 'Periode erwartet' : `Periode, Tag ${sel - cyc.pStart + 1}`;
  let sub = '';
  if (phase === 'unklar') sub = 'In diesem Zyklus fehlt vermutlich ein Periodeneintrag.';
  else if (cyc.kind !== 'past' && phase !== 'periode' && sel >= today) sub = `noch ${plural(info.daysLeft, 'Tag', 'Tage')} bis zur Periode`;
  else if (cyc.kind === 'past') sub = `Zyklus vom ${fRange(cyc.start, cyc.start + cyc.len - 1)}`;
  return `<p class="phase-chip">${esc(cap(fLong(sel)))}</p><h2 class="status">${esc(head)}</h2>${sub ? `<p class="status-sub">${esc(sub)}</p>` : ''}`;
}
// animate: Markierung gleitet zum neuen Tag (Pfeile, Antippen). Bleibt der Zyklus derselbe, wird nur
// die Markierung bewegt statt das ganze Rad neu zu zeichnen – flüssiger beim Drehen.
function renderWheel(animate = false) {
  const host = $('#wheel');
  if (!host || !A.hasData) return;
  const b = wheelBounds();
  let sel = Math.min(b.max, Math.max(b.min, wheelSel()));
  let p = dayPhase(sel);
  if (!p) { sel = today; p = dayPhase(today); }
  const { cyc, info, phase } = p;
  ui.wheelDay = sel === today ? null : sel;
  wheel.cyc = cyc;
  const key = [cyc.start, cyc.len, cyc.kind, cyc.pEnd, cyc.predFrom, cyc.win ? cyc.win.ov : '-'].join('|');
  if (wheel.host === host && wheel.key === key && host.querySelector('.ring-marker-g')) {
    moveMarker(markerAngle(cyc, sel - cyc.start + 0.5), animate);
  } else {
    cancelAnimationFrame(wheel.raf);
    host.innerHTML = wheelSvg(cyc, sel);
    wheel.host = host;
    wheel.key = key;
    wheel.petals = [...host.querySelectorAll('.petal')];
    wheel.big = [];
    setMarkerAngle(markerAngle(cyc, sel - cyc.start + 0.5));
  }
  setSky(skyOf(phase));
  const moved = sel !== today;
  const center = $('#wheel-center');
  center.innerHTML = `<span class="dc-small">${moved ? esc(fShort(sel)) : 'Zyklustag'}</span><span class="dc-num">${info.day}</span>${moved ? '<span class="dc-back">Zu heute</span>' : `<span class="dc-small">von ca. ${A.cycleLen}</span>`}`;
  center.setAttribute('aria-label', moved ? 'Zurück zu heute' : `Zyklustag ${info.day}, heute eintragen`);
  host.setAttribute('aria-valuetext', `${fLong(sel)}, Zyklustag ${info.day}${PHASE_NAME[phase] ? `, ${periodGap(p, sel) ? 'Periode nicht eingetragen' : PHASE_NAME[phase]}` : ''}`);
  host.setAttribute('aria-valuenow', String(sel - today));
  host.setAttribute('aria-valuemin', String(b.min - today));
  host.setAttribute('aria-valuemax', String(b.max - today));
  $('[data-act="wheel-prev"]').disabled = sel <= b.min;
  $('[data-act="wheel-next"]').disabled = sel >= b.max;
  $('#wheel-info').innerHTML = wheelInfo(p, sel);
  const slot = $('#day-slot');
  if (slot && slot.dataset.n !== String(sel)) { slot.innerHTML = dayCard(sel, 'home'); slot.dataset.n = String(sel); }
}
function setWheelDay(n, animate = false) {
  if (!A.hasData) return;
  const b = wheelBounds();
  n = Math.min(b.max, Math.max(b.min, n));
  if (n === wheelSel()) return;
  ui.wheelDay = n === today ? null : n;
  renderWheel(animate);
}

// --- Heute ---------------------------------------------------------------------------------
function homeStatus() {
  const a = A;
  const spreadTxt = a.spread ? ` (± ${plural(a.spread, 'Tag', 'Tage')})` : '';
  if (a.inPeriod) {
    return { head: `Periode, Tag ${today - a.last.start + 1}`, sub: a.expectedEnd > today ? `voraussichtlich bis ${fShort(a.expectedEnd)}` : `nächste etwa ab ${fShort(a.nextStart)}` };
  }
  if (a.ongoing && a.predicted.has(today)) return { head: 'Heute noch Periode?', sub: 'Dann unten die Stärke antippen.' };
  if (a.overdue > 0 && a.overdue <= Math.max(2, a.spread || 0)) return { head: 'Periode kann jeden Tag kommen', sub: `erwartet ab ${fShort(a.nextStart)}${spreadTxt}` }; // noch im normalen Schwankungsbereich
  if (a.overdue > 0) return { head: `Periode seit ${plural(a.overdue, 'Tag', 'Tagen')} fällig`, sub: `erwartet war ${fShort(a.nextStart)}` };
  if (a.daysUntil === 0) return { head: 'Periode heute erwartet', sub: a.spread ? `bei dir ± ${plural(a.spread, 'Tag', 'Tage')}` : 'nach deinem Zyklus-Schnitt' };
  if (a.daysUntil === 1) return { head: 'Periode morgen erwartet', sub: `${fShort(a.base)}${spreadTxt}` };
  return { head: `Periode in ${a.daysUntil} Tagen`, sub: `voraussichtlich ${fShort(a.base)}${spreadTxt}` };
}

// Über die Mitteilung „Zeit fürs Bett“ geöffnet: gilt für den Abend, nicht noch am nächsten Morgen
const bedtimeOpen = () => Date.now() - ui.forceSleep < 3 * 3600e3;
// Schlaf-Karte. running: Timer läuft · evening: 19–4 Uhr · morning: 4–13 Uhr ohne Schlaf-Eintrag
function sleepMode() {
  if (state.meta.sleepStart) return 'running';
  const h = new Date().getHours();
  if (h >= 19 || h < 4 || bedtimeOpen()) return 'evening';
  const e = state.days[C.toIso(today)];
  if (h < 13 && !(e && (e.sleep || e.bed !== null || e.wake !== null))) return 'morning';
  return 'none';
}
// ganze Uhr-Minuten, passend zu den angezeigten Uhrzeiten
const clockMins = (from, to) => Math.max(0, Math.floor(to / 60000) - Math.floor(from / 60000));
const sleepElapsed = () => clockMins(state.meta.sleepStart, Date.now());
function sleepCard() {
  const m = state.meta;
  const mode = sleepMode();
  const head = (ic, title, text) => `<div class="sleep-head">${icon(ic, 'lead')}<div><h3>${title}</h3><p>${text}</p></div></div>`;
  if (mode === 'running') {
    return `<div class="card sleep-card running">
      ${head('moon', 'Schlaf läuft', `seit ${S.fmtTime(nowMin(new Date(m.sleepStart)))} Uhr, <span id="sleep-elapsed">${fmtSleep(sleepElapsed())}</span>${m.sleepPill ? ', mit Tablette' : ''}`)}
      <div class="btn-row"><button class="btn night grow" data-act="sleep-stop">Aufgewacht</button><button class="btn ghost" data-act="sleep-cancel">Abbrechen</button></div>
    </div>`;
  }
  if (mode === 'evening') {
    return `<div class="card sleep-card">
      ${head('moon', 'Schlafen gehen?', 'Beim Hinlegen antippen, morgens „Aufgewacht“. Die Dauer rechnet die App aus.')}
      <label class="pill-check"><input type="checkbox" id="sleep-pill" ${m.sleepPill ? 'checked' : ''}><span>Schlaftablette genommen${state.settings.pillName ? ` <small>${esc(state.settings.pillName)}</small>` : ''}</span></label>
      <button class="btn night wide" data-act="sleep-start">Schlafen gehen</button>
    </div>`;
  }
  if (mode === 'morning') {
    return `<div class="card sleep-card slim">
      ${head('sun', 'Wie hast du geschlafen?', 'Zeiten und Schlafqualität der letzten Nacht')}
      <button class="btn small night" data-act="track-sleep">Eintragen</button>
    </div>`;
  }
  return '';
}

// --- Kurzanleitung: wenige Seiten, je ein Bereich -------------------------------------------
const guide = { i: 0 };
function renderGuide(dir = 0) {
  const g = GUIDE[guide.i];
  const last = guide.i === GUIDE.length - 1;
  $('#guide-body').innerHTML = `<div class="guide-page${dir > 0 ? ' slide-next' : dir < 0 ? ' slide-prev' : ''}">
    <div class="guide-em">${icon(g.icon)}</div>
    <h2 id="guide-title">${esc(g.title)}</h2>
    <p class="guide-lead">${esc(g.lead)}</p>
    <ul class="guide-points">${g.points.map(([ic, t, d]) => `<li>${icon(ic, 'lead')}<div><b>${esc(t)}</b><p>${esc(d)}</p></div></li>`).join('')}</ul>
  </div>`;
  $('#guide-dots').innerHTML = GUIDE.map((p, k) => `<button class="guide-dot${k === guide.i ? ' on' : ''}" data-act="guide-goto" data-i="${k}" aria-label="Seite ${k + 1} von ${GUIDE.length}: ${esc(p.title)}"${k === guide.i ? ' aria-current="step"' : ''}></button>`).join('');
  $('#guide-prev').hidden = guide.i === 0;
  $('#guide-next').textContent = last ? 'Los geht’s' : 'Weiter';
  $('#guide-skip').hidden = last;
  $('#guide-body').scrollTop = 0;
}
function guideGo(i) {
  const k = Math.max(0, Math.min(GUIDE.length - 1, i));
  if (k === guide.i) return;
  const dir = k > guide.i ? 1 : -1;
  guide.i = k;
  renderGuide(motionOk() ? dir : 0);
}
function openGuide() {
  guide.i = 0;
  renderGuide();
  $('#guide').hidden = false;
  setBackground(true);
  $('#guide-next').focus({ preventScroll: true });
}
function closeGuide() {
  $('#guide').hidden = true;
  setBackground(false);
  if (!state.meta.guideSeen) { state.meta.guideSeen = true; save(); }
  render();
}
// Alles hinter einem Vollbild ist für Tastatur und VoiceOver nicht erreichbar
function setBackground(off) { for (const el of $$('body > .top, body > main, body > .tabs')) el.inert = off; }

// --- Hinweise: immer nur einer auf einmal, das Wichtigste zuerst --------------------------------
function notice() {
  const box = (ic, title, text, btn, later = '') => `<div class="card notice">${icon(ic, 'lead')}<div class="notice-text"><b>${title}</b><p>${text}</p></div><div class="notice-btns">${btn}${later}</div></div>`;
  const later = act => `<button class="link quiet" data-act="${act}">Später</button>`;
  if (!state.meta.guideSeen) return box('book', 'Kurzanleitung', 'In einer Minute erklärt, was die App kann.', '<button class="btn small primary" data-act="guide-open">Ansehen</button>', later('guide-later'));
  if (state.meta.seenVersion !== APP_VERSION) return box('spark', `Neu in Version ${esc(APP_VERSION)}`, esc(NOTES[0].teaser || NOTES[0].items[0]), '<button class="btn small primary" data-act="news-all">Ansehen</button>', '<button class="link quiet" data-act="news-ok">Schließen</button>');
  const nDays = Object.keys(state.days).length;
  const dayOf = iso => (iso ? C.todayNum(new Date(iso)) : null);
  const lb = dayOf(state.meta.lastBackup), snooze = dayOf(state.meta.backupLater);
  if (nDays >= 5 && (lb === null || today - lb > 30) && (snooze === null || today - snooze >= 7)) {
    return box('save', 'Zeit für ein Backup', 'Deine Einträge liegen nur auf diesem Gerät.', '<button class="btn small primary" data-act="export">Speichern</button>', later('backup-later'));
  }
  if (icsOutdated()) return box('remind', 'Neue Vorhersage', `Die Erinnerung für ${esc(fShort(A.nextStart))} ist noch nicht in deinem Kalender.`, '<button class="btn small primary" data-act="ics-export-next">Übernehmen</button>');
  return '';
}

// --- Was als Nächstes kommt: Perioden und fruchtbare Tage in zeitlicher Reihenfolge ------------------
function upcoming(max = 4) {
  const out = [];
  if (A.ongoing && A.expectedEnd > today) out.push({ kind: 'periode', name: 'Periode läuft', from: today, to: A.expectedEnd, when: `bis ${fDMon(A.expectedEnd)}` });
  for (let k = 0; k < C.AHEAD; k++) {
    const s = A.futureStart + k * A.cycleLen;
    const open = k === 0 && A.due && !A.ongoing;
    out.push({ kind: 'periode', name: 'Periode', from: s, to: s + A.periodLen - 1, when: open ? 'jeden Tag möglich' : inDays(s) });
  }
  if (state.settings.showFertile) {
    const wins = [A.curWindow];
    for (let k = 0; k < C.AHEAD; k++) wins.push(C.cycleAt(A.futureStart + k * A.cycleLen, A, today).win);
    for (const w of wins) if (w.end >= today) out.push({ kind: 'fruchtbar', name: 'Fruchtbare Tage', from: w.start, to: w.end, when: w.start <= today ? 'gerade' : inDays(w.start) });
  }
  return out.sort((x, y) => x.from - y.from).slice(0, max);
}
function outlookCard() {
  if (!A.hasData || !state.settings.show.week) return '';
  return `<div class="card"><h3>Was als Nächstes kommt</h3><ul class="outlook">${upcoming().map(u => `<li><button data-act="wheel-goto" data-n="${Math.max(today, u.from)}"><i class="dot ph-${u.kind}" aria-hidden="true"></i><span class="ol-name">${u.name}</span><span class="ol-range">${fRange(u.from, u.to)}</span><span class="ol-when">${u.when}</span></button></li>`).join('')}</ul></div>`;
}

// --- Was dich erwartet: aus den eigenen Einträgen früherer Zyklen -------------------------------
const PHASE_WHEN = { periode: 'Während der Periode', follikel: 'Nach der Periode', eisprung: 'Rund um den Eisprung', luteal: 'In der zweiten Zyklushälfte' };
function expectSleepLine() {
  const ph = C.phaseOf(today, A);
  if (!ph || (ph === 'eisprung' && !state.settings.showFertile)) return '';
  const nights = sleepNights(); // Eintrag von heute = die vergangene Nacht, also auch abgeschlossen
  const all = nights.filter(x => x.sleep);
  if (all.length < 10) return '';
  const v = S.averageBy(nights, n => C.phaseOf(n, A), 4)[ph];
  if (!v) return '';
  const diff = v.avg - Math.round(all.reduce((s, x) => s + x.sleep, 0) / all.length);
  if (Math.abs(diff) < 20) return '';
  return `${PHASE_WHEN[ph]} schläfst du im Schnitt ${fmtSleep(Math.abs(diff))} ${diff < 0 ? 'weniger' : 'länger'} als sonst.`;
}
function expectCard() {
  if (!A.hasData || !state.settings.show.expect) return '';
  const ex = expectations(state, A, today);
  const rows = ex.items.map(it => {
    const t = tagInfo(it.cat, it.id);
    return t ? `<li>${miniChip(t)}<span class="ex-sub">in ${it.k} von ${it.n} Zyklen</span></li>` : '';
  }).join('');
  const sleep = expectSleepLine();
  if (!rows && !sleep) return '';
  return `<div class="card expect-card">
    <h3>Was dich erwartet</h3>
    ${rows ? `<p class="muted">${ex.mode === 'period' ? 'Zu Beginn deiner Periode hattest du oft' : 'In den nächsten 3 Tagen, nach deinen früheren Zyklen'}</p><ul class="expect">${rows}</ul>` : ''}
    ${sleep ? `<p class="ex-line">${esc(sleep)}</p>` : ''}
    <button class="link" data-act="open-patterns">Alle Muster ansehen</button>
  </div>`;
}

// --- Erster Start: die letzte Periode mit zwei Angaben eintragen ---------------------------------
const start = { date: '', len: 5 };
function welcomeCard() {
  return `<div class="card welcome">
    <h2>Willkommen${state.settings.name ? `, ${esc(state.settings.name)}` : ''}!</h2>
    <p class="muted">Zwei Angaben, dann steht deine erste Vorhersage. Alles bleibt auf diesem Gerät.</p>
    <label class="field"><span>Wie heißt du? <small>(freiwillig)</small></span><input id="name-input" type="text" maxlength="30" autocomplete="given-name" placeholder="Vorname" value="${esc(state.settings.name)}"></label>
    <label class="field"><span>Wann hat deine letzte Periode begonnen?</span><input id="start-date" type="date" max="${C.toIso(today)}" min="${C.toIso(today - 365)}" value="${start.date}"></label>
    <div class="row"><div><div class="row-title">Wie viele Tage hat sie gedauert?</div></div>
      <div class="stepper"><button data-act="start-len" data-d="-1" aria-label="Weniger Tage">−</button><output id="start-len">${start.len}</output><button data-act="start-len" data-d="1" aria-label="Mehr Tage">+</button></div></div>
    <button class="btn primary wide big" data-act="start-go">Vorhersage starten</button>
    <div class="welcome-alt"><button class="link" data-act="start-mark">Lieber im Kalender markieren</button><button class="link" data-act="go-backup">Daten übernehmen (Backup oder Clue)</button></div>
  </div>`;
}

let lastSleepMode = null;
function renderHome() {
  const out = [];
  if (!storageOk) out.push('<div class="card warn-card">Speichern ist gerade nicht möglich (privates Surfen oder Speicher voll). Einträge gehen beim Schließen verloren.</div>');
  if (isIOS && !standalone) {
    out.push('<div class="card hint-card"><b>So wird es eine richtige App:</b> In Safari auf <b>Teilen</b> tippen (bei neuem iOS erst auf <b>„…“</b>), dann <b>„Zum Home-Bildschirm“</b>. Danach nur noch über das neue Icon öffnen, denn Einträge hier im Safari-Tab landen nicht in der App.</div>');
  }
  // Neuigkeiten nach einem Update einmal zeigen (beim allerersten Start nicht)
  if (state.meta.seenVersion !== APP_VERSION && !Object.keys(state.days).length) { state.meta.seenVersion = APP_VERSION; save(); }

  lastSleepMode = sleepMode();
  const sleep = state.settings.show.sleep || state.meta.sleepStart || bedtimeOpen() ? sleepCard() : ''; // ein laufender Timer bleibt immer sichtbar
  if (!A.hasData) {
    out.push(`<p class="date-line">${esc(cap(fLong(today)))}</p>`, welcomeCard(), notice());
    if (Object.keys(state.days).length) out.push(dayCard(today, 'home'));
    if (Object.keys(state.days).length || lastSleepMode === 'running' || lastSleepMode === 'evening') out.push(sleep);
  } else {
    out.push(`<p class="date-line">${esc(cap(fLong(today)))}</p>
      <div class="hero">
        <div class="dial${wheel.bloom && motionOk() ? ' bloom' : ''}">
          <button class="round step" data-act="wheel-prev" aria-label="Einen Tag zurück">${icon('left')}</button>
          <div class="dial-box">
            <div id="wheel" tabindex="0" role="slider" aria-label="Tagesrad, drehen für andere Tage"></div>
            <button id="wheel-center" class="dial-center" data-act="wheel-center"></button>
          </div>
          <button class="round step" data-act="wheel-next" aria-label="Einen Tag vor">${icon('right')}</button>
        </div>
        <div id="wheel-info" class="wheel-info"></div>
      </div>`);
    wheel.bloom = false; // das Rad blüht nur beim Öffnen der App auf
    out.push(notice());
    if (lastSleepMode === 'running') out.push(sleep);
    out.push('<div id="day-slot"></div>');
    if (lastSleepMode !== 'running') out.push(sleep);
    out.push(outlookCard(), expectCard());
    if (!A.usedCycles) out.push(`<p class="disclaimer">Bis ein ganzer Zyklus eingetragen ist, rechnet die Vorhersage mit ${A.cycleLen} Tagen (änderbar unter „Mehr“, Vorhersage).</p>`);
  }
  out.push('<p class="disclaimer">Vorhersagen sind Schätzungen aus deinen Einträgen, kein Verhütungsmittel und kein Ersatz für ärztlichen Rat.</p>');
  $('#view-home').innerHTML = out.join('');
  renderWheel();
}

// --- Kalender ----------------------------------------------------------------
function dayClasses(n, e, showF) {
  const c = [];
  const isP = n <= today && C.isPeriodDay(e);
  if (isP) c.push('period');
  else if (A.predicted.has(n)) c.push('pred');
  if (!isP && showF && (A.fertile.has(n) || A.pastFertile.has(n))) c.push('fertile');
  if (!isP && showF && (A.ovulation.has(n) || A.pastOvulation.has(n))) c.push('ov');
  if (n === today) c.push('today');
  if (n > today) c.push('future');
  return c;
}
// Band, zu dem ein Tag gehört: zusammenhängende Tage werden im Kalender verbunden gezeichnet
const bandOf = n => { const c = dayClasses(n, state.days[C.toIso(n)], state.settings.showFertile); return c.includes('period') ? 'period' : c.includes('pred') ? 'pred' : c.includes('fertile') ? 'fertile' : ''; };
// „Weitere Einträge“: alles außer Periode und Schmierblutung (die haben ihr eigenes Zeichen)
const hasOther = e => hasExtra(e) && (Object.keys(e.tags).some(k => k !== 'period' && k !== 'spot') || e.custom.length > 0 || hasSleepInfo(e) || !!e.weight || !!e.note.trim());
const lensHit = e => !!ui.lens && !!e && (ui.lens.cat === 'custom' ? e.custom.includes(ui.lens.id) : (e.tags[ui.lens.cat] || []).includes(ui.lens.id));
function dayLabel(n, cls, e) {
  const parts = [fLong(n)];
  if (cls.includes('today')) parts.push('heute');
  if (cls.includes('period')) parts.push('Periode');
  if (cls.includes('pred')) parts.push('Periode vorhergesagt');
  if (cls.includes('ov')) parts.push('Eisprung geschätzt');
  else if (cls.includes('fertile')) parts.push('fruchtbar');
  if (e && e.tags.spot) parts.push('Schmierblutung');
  if (e && hasOther(e)) parts.push('weitere Einträge');
  if (lensHit(e)) parts.push(tagInfo(ui.lens.cat, ui.lens.id).label);
  return parts.join(', ');
}
// Hervorheben: einen Eintrag auswählen und sehen, an welchen Tagen er vorkam – im Monat und im Jahr
function lensRow() {
  const opts = favorites(state.days, '0000-00-00', { min: 2, max: 14 });
  if (ui.lens && !tagInfo(ui.lens.cat, ui.lens.id)) ui.lens = null;
  // Die aktive Auswahl bleibt in der Reihe, auch wenn sie inzwischen zu selten ist – sonst ließe sie sich nicht mehr abwählen
  if (ui.lens && !opts.some(o => o.cat === ui.lens.cat && o.id === ui.lens.id)) opts.push(ui.lens);
  if (!opts.length) return '';
  const chips = opts.map(o => {
    const t = tagInfo(o.cat, o.id);
    const on = !!ui.lens && ui.lens.cat === o.cat && ui.lens.id === o.id;
    return `<button class="chip compact tone-${t.tone}${on ? ' on' : ''}" data-act="lens" data-cat="${o.cat}" data-id="${esc(o.id)}" aria-pressed="${on}"><span class="em" aria-hidden="true">${t.emoji}</span>${esc(t.label)}</button>`;
  }).join('');
  return `<div class="lens"><p class="mini-label">Im Kalender hervorheben</p><div class="lens-row">${chips}</div></div>`;
}
const calBar = isNow => `<div class="cal-bar"><div class="seg-tabs small" role="group" aria-label="Ansicht"><button data-act="cal-month-view" class="${ui.calView === 'month' ? 'on' : ''}" aria-pressed="${ui.calView === 'month'}">Monat</button><button data-act="cal-year-view" class="${ui.calView === 'year' ? 'on' : ''}" aria-pressed="${ui.calView === 'year'}">Jahr</button></div><span class="grow"></span>${isNow ? '' : '<button class="btn small" data-act="cal-today">Heute</button>'}${Object.keys(state.days).length ? `<button class="round" data-act="search-open" aria-label="Einträge durchsuchen">${icon('search')}</button>` : ''}</div>`;
const legend = year => {
  const showF = state.settings.showFertile;
  return `<div class="legend"><span><i class="lg lg-period"></i>Periode</span><span><i class="lg lg-pred"></i>Vorhersage</span>${showF ? '<span><i class="lg lg-fertile"></i>Fruchtbar</span><span><i class="lg lg-ov"></i>Eisprung</span>' : ''}${year ? '' : '<span><i class="lg lg-spot"></i>Schmierblutung</span><span><i class="lg lg-log"></i>Weitere Einträge</span>'}</div>`;
};

// Jahresansicht: 12 Mini-Monate, Monat antippen öffnet ihn
function yearSummary(y) {
  const periods = A.periods.filter(p => yearOf(p.start) === y).length;
  const cyc = A.cycles.filter(c => yearOf(c.start) === y && !c.note);
  const parts = [plural(periods, 'Periode', 'Perioden')];
  if (cyc.length) parts.push(`Zyklus im Schnitt ${Math.round(cyc.reduce((s, c) => s + c.length, 0) / cyc.length)} Tage`);
  if (ui.lens) {
    const n = Object.entries(state.days).filter(([iso, e]) => iso.startsWith(`${y}-`) && C.toNum(iso) <= today && lensHit(e)).length;
    parts.push(`${tagInfo(ui.lens.cat, ui.lens.id).label} an ${plural(n, 'Tag', 'Tagen')}`);
  }
  return parts.join(', ');
}
function renderYear() {
  const y = ui.y;
  const lens = lensRow(); // zuerst: räumt eine ungültige Auswahl auf
  let months = '';
  for (let m = 0; m < 12; m++) {
    const first = Math.round(Date.UTC(y, m, 1) / C.DAY);
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let dots = '<i class="md blank"></i>'.repeat(weekdayIdx(first));
    let pCount = 0, hits = 0;
    for (let d = 0; d < dim; d++) {
      const n = first + d;
      const e = state.days[C.toIso(n)];
      const cls = dayClasses(n, e, state.settings.showFertile);
      if (cls.includes('period')) pCount++;
      const hit = n <= today && lensHit(e);
      if (hit) { cls.push('hit'); hits++; }
      dots += `<i class="md ${cls.join(' ')}"></i>`;
    }
    const isCur = y === yearOf(today) && m === monthOf(today);
    months += `<button class="mini-month${isCur ? ' current' : ''}" data-act="cal-open-month" data-m="${m}" aria-label="${esc(fMonth(first))}${pCount ? `, ${plural(pCount, 'Periodentag', 'Periodentage')}` : ''}${hits ? `, ${esc(tagInfo(ui.lens.cat, ui.lens.id).label)} an ${plural(hits, 'Tag', 'Tagen')}` : ''}"><span class="mm-name">${esc(fMonthName(first))}</span><span class="mm-grid" aria-hidden="true">${dots}</span></button>`;
  }
  $('#view-cal').innerHTML = `${calBar(y === yearOf(today))}
    <div class="card cal-card"><p class="year-sum">${esc(yearSummary(y))}</p><div class="year-grid${ui.lens ? ' lensed' : ''}">${months}</div></div>
    ${lens}${legend(true)}`;
}
function renderCal() {
  if (ui.calView === 'year') return renderYear();
  const first = Math.round(Date.UTC(ui.y, ui.m, 1) / C.DAY);
  const dim = new Date(Date.UTC(ui.y, ui.m + 1, 0)).getUTCDate();
  const isCur = ui.y === yearOf(today) && ui.m === monthOf(today);
  if (ui.calSel === null || ui.calSel < first || ui.calSel >= first + dim) ui.calSel = isCur ? today : null; // nur Tage, die man auch sieht
  const lens = lensRow();
  const lensEm = ui.lens ? tagInfo(ui.lens.cat, ui.lens.id).emoji : '';
  let cells = '<span class="day blank"></span>'.repeat(weekdayIdx(first));
  for (let d = 0; d < dim; d++) {
    const n = first + d;
    const e = state.days[C.toIso(n)];
    const cls = dayClasses(n, e, state.settings.showFertile);
    const band = bandOf(n), col = weekdayIdx(n);
    if (band) {
      if (d > 0 && bandOf(n - 1) === band) cls.push(col ? 'l' : 'lw'); // verbunden mit dem Vortag (lw: Zeilenanfang)
      if (d < dim - 1 && bandOf(n + 1) === band) cls.push(col < 6 ? 'r' : 'rw');
    }
    if (n === ui.calSel && !ui.mark) cls.push('sel');
    let marks = '';
    if (ui.lens) marks = n <= today && lensHit(e) ? `<span class="em">${lensEm}</span>` : '';
    else if (e && n <= today) marks = (e.tags.spot ? '<i class="m-spot"></i>' : '') + (hasOther(e) ? '<i class="m-log"></i>' : '');
    cells += `<button class="day ${cls.join(' ')}" data-day="${n}" aria-label="${esc(dayLabel(n, cls, e))}"${n === ui.calSel && !ui.mark ? ' aria-current="date"' : ''}><span class="dn">${d + 1}</span><span class="dm" aria-hidden="true">${marks}</span></button>`;
  }
  $('#view-cal').innerHTML = `${ui.mark
    ? '<div class="mark-bar"><p><b>Periodentage markieren</b><br>Tage antippen oder darüberwischen.</p><button class="btn small primary" data-act="mark">Fertig</button></div>'
    : calBar(isCur)}
    <div class="card cal-card${ui.mark ? ' marking' : ''}">
      <div class="cal-grid wd" aria-hidden="true">${WD2.map(w => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid days">${cells}</div>
      ${legend(false)}
    </div>
    ${ui.mark ? '' : `<div id="cal-day">${ui.calSel !== null ? dayCard(ui.calSel, 'cal') : '<p class="hint">Tippe auf einen Tag, um ihn anzusehen oder etwas einzutragen.</p>'}</div>
    <button class="btn wide tonal" data-act="mark">${icon('drop')}Periodentage markieren</button>
    ${lens}`}`;
}
// Tag antippen: unten zeigen, was dort steht. Noch einmal antippen öffnet das Tracking.
function selectDay(n) {
  if (ui.calSel === n) { if (n <= today) openTracker(n); return; }
  ui.calSel = n;
  for (const b of $$('#view-cal .day[data-day]')) {
    const on = Number(b.dataset.day) === n;
    b.classList.toggle('sel', on);
    if (on) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
  }
  $('#cal-day').innerHTML = dayCard(n, 'cal');
}

// Periodentage durch Antippen oder Darüberwischen markieren. Der erste Tag entscheidet: war er leer, wird
// eingetragen, sonst ausgetragen. Gespeichert wird beim Loslassen, mit „Rückgängig“.
const paint = { on: false, id: null, from: 0, to: 0, add: true, done: 0 };
const paintRange = () => { const a = Math.min(paint.from, paint.to), b = Math.max(paint.from, paint.to); return Array.from({ length: b - a + 1 }, (_, i) => a + i); };
function paintShow() {
  const set = new Set(paint.on ? paintRange() : []);
  for (const b of $$('#view-cal .day[data-day]')) {
    const hit = set.has(Number(b.dataset.day));
    b.classList.toggle('paint-add', hit && paint.add);
    b.classList.toggle('paint-del', hit && !paint.add);
  }
}
function setPeriodDays(ns, add) {
  for (const n of ns) {
    const e = entry(n);
    if (add === C.isPeriodDay(e)) continue; // die eingetragene Stärke bleibt
    if (add) choose(e.tags, 'period', 'mittel');
    else delete e.tags.period;
    putEntry(n, e);
  }
}
function applyPaint(ns, add) {
  const changed = ns.filter(n => C.isPeriodDay(state.days[C.toIso(n)]) !== add);
  if (!changed.length) return;
  // Einzelner neuer Tag ohne Nachbarn = Beginn einer Periode: den Rest in der üblichen Länge anbieten
  const alone = add && ns.length === 1 && ![-3, -2, -1, 1, 2, 3].some(d => C.isPeriodDay(state.days[C.toIso(ns[0] + d)]));
  const more = alone ? Array.from({ length: A.periodLen }, (_, i) => ns[0] + i).filter(n => n <= today) : [];
  if (more.length > 1) {
    change(ns, () => setPeriodDays(ns, true), 'Periodentag eingetragen', { action: `Auf ${more.length} Tage ergänzen`, run: () => change(more, () => setPeriodDays(more, true), `${more.length} Periodentage eingetragen`) });
  } else change(changed, () => setPeriodDays(changed, add), `${plural(changed.length, 'Periodentag', 'Periodentage')} ${add ? 'eingetragen' : 'entfernt'}`);
}
function shiftMonth(delta) {
  if (ui.calView === 'year') ui.y += delta;
  else {
    const d = new Date(Date.UTC(ui.y, ui.m + delta, 1));
    ui.y = d.getUTCFullYear();
    ui.m = d.getUTCMonth();
  }
  renderCal();
  renderTop();
  slideCal(delta);
}
// Kalender blättert in die Richtung, in die es weitergeht
function slideCal(delta) {
  if (!delta || !motionOk()) return;
  const g = $('#view-cal .cal-grid.days') || $('#view-cal .year-grid');
  if (g) g.classList.add(delta > 0 ? 'slide-next' : 'slide-prev');
}
// Suche
function searchSheet() {
  return `<label class="search"><input id="entry-search" type="search" placeholder="Notiz, Tag oder Symptom" value="${esc(ui.searchQ)}" autocomplete="off" enterkeyhint="search" aria-label="Einträge durchsuchen">${icon('search')}</label><div id="search-results" aria-live="polite">${searchResultsHtml()}</div>`;
}
function searchResultsHtml() {
  const q = ui.searchQ.trim();
  if (q.length < 2) return '<p class="hint">Durchsucht Notizen, eigene Tags und Symptome.</p>';
  const res = searchEntries(state.days, q, 40).filter(r => C.toNum(r.iso) <= today);
  if (!res.length) return `<p class="hint">Nichts gefunden für „${esc(q)}“.</p>`;
  const rows = res.map(r => {
    const n = C.toNum(r.iso);
    const chips = r.tags.slice(0, 4).map(t => { const i = tagInfo(t.cat, t.id); return i ? miniChip(i) : ''; }).join('');
    const note = r.note ? `<span class="sr-note">${esc(r.note.pre)}<mark>${esc(r.note.hit)}</mark>${esc(r.note.post)}</span>` : '';
    return `<li><button class="sr-item" data-act="open-day" data-n="${n}"><b>${esc(fWdTitle(n))}</b>${chips ? `<span class="mini-chips">${chips}</span>` : ''}${note}</button></li>`;
  }).join('');
  return `<p class="hint">${res.length >= 40 ? 'Die neuesten 40 Treffer' : plural(res.length, 'Treffer', 'Treffer')}</p><ul class="sr-list">${rows}</ul>`;
}

// --- Statistik ---------------------------------------------------------------
const fact = (label, value, sub = '') => `<div class="fact"><span class="f-label">${label}</span><b>${value}</b>${sub ? `<span class="f-sub">${sub}</span>` : ''}</div>`;
const emptyCard = (ic, title, text, btn = '') => `<div class="card empty">${icon(ic, 'big')}<h3>${title}</h3><p>${text}</p>${btn}</div>`;
const statRow = (label, value, sub = '') => `<div class="stat-row"><div><span class="row-title">${label}</span>${sub ? `<span class="row-sub">${sub}</span>` : ''}</div><b>${value}</b></div>`;
const reportCard = () => `<button class="card link-card" data-act="report-open">${icon('report', 'lead')}<span><b>Bericht für den Arzttermin</b><small>Zyklen und Beschwerden als PDF, auf deinem Gerät erstellt</small></span>${icon('right', 'go')}</button>`;

function regularText() {
  const d = A.longest - A.shortest;
  const word = d <= 4 ? 'sehr gleichmäßig' : d <= 8 ? 'gleichmäßig' : 'mit deutlichen Schwankungen';
  return d === 0 ? `Deine letzten ${A.usedCycles} Zyklen waren alle gleich lang.` : `Deine letzten ${A.usedCycles} Zyklen dauerten ${A.shortest} bis ${A.longest} Tage, ${word}.`;
}
function statsCycle() {
  if (!A.hasData) return emptyCard('drop', 'Noch keine Periode eingetragen', 'Markier im Kalender die Tage deiner letzten Periode, dann erscheinen hier deine Zyklen.', '<button class="btn primary" data-act="start-mark">Im Kalender markieren</button>');
  const out = [];
  out.push(`<div class="card lead-card">
    <p class="lead-num"><b>${A.cycleLen}</b> Tage</p>
    <p class="lead-text">${A.usedCycles ? 'dauert dein Zyklus im Schnitt.' : 'ist der Standardwert, bis ein ganzer Zyklus eingetragen ist.'}${A.usedCycles >= 2 ? ` ${regularText()}` : ''}</p>
    <div class="facts three">
      ${fact('Periode', plural(A.periodLen, 'Tag', 'Tage'), A.usedPeriods ? 'im Schnitt' : 'Standardwert')}
      ${fact('Vorhersage', A.spread !== null ? `± ${plural(A.spread, 'Tag', 'Tage')}` : '–', A.spread !== null ? 'Genauigkeit' : 'ab 3 Zyklen')}
      ${fact('Erfasst', plural(A.cycles.length, 'Zyklus', 'Zyklen'), `seit ${fDMon(A.periods[0].start)} ${yearOf(A.periods[0].start)}`)}
    </div></div>`);

  const extra = p => p.extra.reduce((s, e) => s + e.end - e.start + 1, 0);
  const rows = [{ start: A.last.start, length: A.cycleDay, periodDays: A.last.end - A.last.start + 1, extraDays: extra(A.last), note: '', current: true }, ...[...A.cycles].reverse()];
  const LIMIT = 8;
  const shown = ui.allCycles ? rows : rows.slice(0, LIMIT);
  // sehr lange Zyklen (fehlt ein Eintrag?) sollen die anderen nicht zusammenstauchen
  const max = Math.max(35, A.cycleLen + 4, ...rows.filter(r => !r.note).map(r => Math.min(r.length, C.MAX_CYCLE)));
  const pct = x => `${Math.min(100, (x / max) * 100).toFixed(2)}%`;
  let lastY = null;
  const list = shown.map(r => {
    const y = yearOf(r.start);
    const yearHead = y !== lastY ? `<li class="cy-year">${y}</li>` : '';
    lastY = y;
    const cyc = C.cycleAt(r.start, A, today);
    const win = state.settings.showFertile && cyc && cyc.win && !r.note ? cyc.win : null;
    const ws = win ? Math.max(win.start - r.start, r.periodDays) : 0;
    const label = `${r.current ? 'Laufender Zyklus' : 'Zyklus'} ab ${fDMY(r.start)}: ${r.current ? `Tag ${r.length}` : plural(r.length, 'Tag', 'Tage')}, Periode ${plural(r.periodDays, 'Tag', 'Tage')}`;
    const sub = [r.extraDays ? `Zwischenblutung ${plural(r.extraDays, 'Tag', 'Tage')}` : '', r.note ? `nicht mitgezählt: ${r.note}` : ''].filter(Boolean).join(', ');
    return `${yearHead}<li class="${r.note ? 'excluded' : ''}"><button data-act="cal-goto" data-n="${r.start}" aria-label="${esc(label)}${sub ? `, ${esc(sub)}` : ''}. Im Kalender zeigen">
      <span class="cy-date">${fDMon(r.start)}</span>
      <span class="cy-bar"><span class="cy-len${r.current ? ' run' : ''}" style="width:${pct(r.length)}"></span>${win && win.start - r.start < r.length ? `<span class="cy-fert" style="left:${pct(ws)};width:${pct(Math.max(0, Math.min(win.end - r.start + 1, r.length) - ws))}"></span>` : ''}<span class="cy-per" style="width:${pct(r.periodDays)}"></span></span>
      <span class="cy-num">${r.current ? `Tag ${r.length}` : r.length}</span>
      ${sub ? `<span class="cy-sub">${esc(sub)}</span>` : ''}</button></li>`;
  }).join('');
  out.push(`<div class="card"><h3>Deine Zyklen</h3><p class="muted">Länge in Tagen, antippen öffnet den Kalender.</p>
    <ul class="cycles">${list}</ul>
    ${rows.length > LIMIT ? `<button class="btn small tonal wide" data-act="cycles-all">${ui.allCycles ? 'Weniger zeigen' : `Alle ${rows.length} zeigen`}</button>` : ''}
    <div class="legend"><span><i class="lg lg-period"></i>Periode</span>${state.settings.showFertile ? '<span><i class="lg lg-fertile"></i>Fruchtbar (geschätzt)</span>' : ''}</div></div>`);
  out.push(weightCard(), reportCard());
  return out.join('');
}

// Gewicht als Linie, dahinter die Periodentage: Schwankungen rund um die Periode sind so sofort zu sehen
function weightCard() {
  const all = Object.entries(state.days).filter(([iso, e]) => e.weight && C.toNum(iso) <= today).map(([iso, e]) => ({ n: C.toNum(iso), w: e.weight })).sort((a, b) => a.n - b.n);
  if (!all.length) return '';
  const last = all[all.length - 1];
  const pts = all.filter(p => p.n >= last.n - 120);
  const read = p => `${fWdTitle(p.n)}: <b>${fmtKg(p.w)}</b>`;
  const diff = Math.round((last.w - pts[0].w) * 10) / 10;
  const trend = pts.length > 1 ? `<p class="muted">${diff === 0 ? 'Unverändert' : `${diff > 0 ? '+' : '−'}${fmtKg(Math.abs(diff))}`} seit ${fDMY(pts[0].n)}</p>` : '';
  let chart = '';
  if (pts.length >= 3) {
    const W = 320, H = 120, n0 = pts[0].n, n1 = Math.max(last.n, n0 + 1);
    const lo = Math.floor(Math.min(...pts.map(p => p.w)) - 0.5), hi = Math.ceil(Math.max(...pts.map(p => p.w)) + 0.5);
    const x = n => 6 + ((n - n0) / (n1 - n0)) * (W - 12), y = w => H - 8 - ((w - lo) / (hi - lo)) * (H - 16);
    const bands = A.periods.filter(p => p.end >= n0 && p.start <= n1).map(p => { const a = x(Math.max(n0, p.start)), b = x(Math.min(n1, p.end + 1)); return `<rect class="wc-per" x="${a.toFixed(1)}" y="0" width="${Math.max(2, b - a).toFixed(1)}" height="${H}" rx="3"/>`; }).join('');
    const dots = pts.length <= 40 ? pts.map(p => `<circle class="wc-dot" cx="${x(p.n).toFixed(1)}" cy="${y(p.w).toFixed(1)}" r="3"/>`).join('') : `<circle class="wc-dot" cx="${x(last.n).toFixed(1)}" cy="${y(last.w).toFixed(1)}" r="4"/>`;
    // unsichtbare Streifen: großzügige Trefferfläche je Messpunkt
    const hits = pts.map((p, i) => { const a = i ? (x(pts[i - 1].n) + x(p.n)) / 2 : 0, b = i < pts.length - 1 ? (x(p.n) + x(pts[i + 1].n)) / 2 : W; return `<rect class="hit" data-tip="${esc(read(p))}" x="${a.toFixed(1)}" y="0" width="${Math.max(0, b - a).toFixed(1)}" height="${H}"/>`; }).join('');
    chart = `<div class="wc"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewichtsverlauf von ${fDMY(n0)} bis ${fDMY(last.n)}, zwischen ${fmtKg(Math.min(...pts.map(p => p.w)))} und ${fmtKg(Math.max(...pts.map(p => p.w)))}">${bands}<path class="wc-line" d="M${pts.map(p => `${x(p.n).toFixed(1)} ${y(p.w).toFixed(1)}`).join('L')}"/>${dots}${hits}</svg><div class="wc-axis"><span>${fDMon(n0)}</span><span>${fDMon(last.n)}</span></div></div>
      <div class="legend"><span><i class="lg lg-line"></i>Gewicht</span>${bands ? '<span><i class="lg lg-pred"></i>Periodentage</span>' : ''}</div>`;
  }
  return `<div class="card"><h3>Gewicht</h3>${trend}<p class="readout" aria-live="polite">${read(last)}</p>${chart}</div>`;
}

// Zyklus auf einen Blick: je Eintrag ein Streifen über die Zyklustage
function statsPatterns() {
  const all = heatmap(state, A, today, { rows: 200, minCount: 5 });
  const cats = CATS.filter(c => heatCats().includes(c.id));
  if (ui.patCat && !cats.some(c => c.id === ui.patCat)) ui.patCat = null;
  const h = ui.patCat ? heatmap(state, A, today, { cat: ui.patCat, rows: 20 }) : heatmap(state, A, today, { rows: 10 });
  if (!cats.length) return emptyCard('chart', 'Noch keine Muster', 'Trag ein paar Zyklen lang ein, wie es dir geht. Dann siehst du hier, was wann im Zyklus auftritt.', '<button class="btn primary" data-act="track-today">Heute eintragen</button>');
  const out = [];
  // Was klar an einer Stelle im Zyklus gehäuft vorkommt, als Satz
  const found = all.rows.filter(r => r.when && r.placed >= 5).slice(0, 4);
  if (found.length) out.push(`<div class="card"><h3>Das fällt auf</h3><ul class="finds">${found.map(r => { const t = tagInfo(r.cat, r.id); return t ? `<li><span class="em" aria-hidden="true">${t.emoji}</span><p><b>${esc(t.label)}</b><br>${r.when}</p></li>` : ''; }).join('')}</ul></div>`);
  const L = h.len;
  const ov = Math.max(L - A.luteal, A.periodLen); // wie in der Vorhersage (0 = Zyklustag 1)
  const showF = state.settings.showFertile;
  let band = '', axis = '';
  for (let d = 0; d < L; d++) {
    band += `<i class="${d < A.periodLen ? 'p' : showF && d >= ov - 5 && d <= ov + 1 ? 'f' : ''}"></i>`;
    axis += `<i>${d === 0 || (d + 1) % 7 === 0 ? d + 1 : ''}</i>`;
  }
  const rows = h.rows.map(r => {
    const t = tagInfo(r.cat, r.id);
    if (!t) return '';
    const label = ui.patCat && r.cat !== 'custom' ? OPT[r.cat][r.id].label : t.label;
    const when = r.when || (r.spread ? 'über den Zyklus verteilt' : '');
    const cells = r.cells.map((c, d) => `<i class="l${c ? Math.max(1, Math.ceil((c / r.max) * 4)) : 0}" data-tip="${esc(`${esc(label)}, Zyklustag ${d + 1}: <b>${c}×</b>`)}"></i>`).join('');
    return `<div class="heat-row tone-${t.tone}">
      <div class="heat-label"><span class="em" aria-hidden="true">${t.emoji}</span><b>${esc(label)}</b><small>${r.total}×</small></div>
      ${A.hasData ? `<div class="heat-strip" role="img" aria-label="${esc(label)}: ${r.total}-mal eingetragen${when ? `, ${when}` : ''}">${cells}</div>` : ''}
      ${when ? `<p class="heat-when">${when}</p>` : ''}</div>`;
  }).join('');
  const chips = `<div class="lens-row filter"><button class="chip compact plain${ui.patCat ? '' : ' on'}" data-act="pat-cat" data-cat="" aria-pressed="${!ui.patCat}">Häufigste</button>${cats.map(c => `<button class="chip compact plain${ui.patCat === c.id ? ' on' : ''}" data-act="pat-cat" data-cat="${c.id}" aria-pressed="${ui.patCat === c.id}">${esc(c.name)}</button>`).join('')}</div>`;
  out.push(`${chips}<div class="card heat-card" style="--n:${L}"><h3>${A.hasData ? 'Dein Zyklus auf einen Blick' : 'Deine Einträge'}</h3>
    ${A.hasData ? `<p class="muted">Jede Spalte ist ein Zyklustag. Je kräftiger, desto öfter eingetragen.</p>
    <p class="readout" aria-live="polite">Tippe auf ein Feld für die Anzahl.</p>
    <div class="heat-strip band" aria-hidden="true">${band}</div>
    <div class="heat-strip axis" aria-hidden="true">${axis}</div>` : '<p class="muted">Wann im Zyklus etwas auftritt, siehst du, sobald eine Periode eingetragen ist.</p>'}
    ${rows || '<p class="muted">Dafür gibt es noch zu wenige Einträge.</p>'}
    ${A.hasData ? `<div class="legend"><span><i class="lg lg-period"></i>Periode</span>${showF ? '<span><i class="lg lg-ovfill"></i>Fruchtbar (geschätzt)</span>' : ''}</div>` : ''}
  </div>`);
  return out.join('');
}
const heatCats = () => heatmap(state, A, today, { rows: 0 }).cats;

// Jahresrückblick
function reviewYears() {
  const cur = yearOf(today);
  const ys = new Set([cur]);
  for (const iso of Object.keys(state.days)) { const y = Number(iso.slice(0, 4)); if (y <= cur) ys.add(y); }
  return [...ys].sort((a, b) => a - b);
}
function statsYear() {
  const years = reviewYears();
  if (!years.includes(ui.reviewYear)) ui.reviewYear = years[years.length - 1];
  const y = ui.reviewYear, i = years.indexOf(y);
  const r = yearReview(state, A, y, today);
  const nav = years.length > 1 ? `<div class="year-nav">
    <button class="round" data-act="year-prev" aria-label="Vorheriges Jahr"${i <= 0 ? ' disabled' : ''}>${icon('left')}</button><h2>${y}</h2>
    <button class="round" data-act="year-next" aria-label="Nächstes Jahr"${i >= years.length - 1 ? ' disabled' : ''}>${icon('right')}</button></div>` : '';
  if (!r.tracked) return nav + emptyCard('calendar', `Keine Einträge für ${y}`, 'Sobald du etwas einträgst, erscheint hier dein Rückblick.');
  const maxM = Math.max(1, ...r.months);
  const bars = r.months.map((m, k) => { const name = fMonthName(Math.round(Date.UTC(y, k, 1) / C.DAY)); return `<div class="ym" data-tip="${name}: <b>${plural(m, 'Tag', 'Tage')}</b>"><span class="ym-bar"><span class="bar" style="height:${m ? Math.max(6, (m / maxM) * 100).toFixed(0) : 0}%"></span></span><i>${name.charAt(0)}</i></div>`; }).join('');
  const chip = t => { const info = t && tagInfo(t.cat, t.id); return info ? miniChip(info) : ''; };
  const out = [nav];
  out.push(`<div class="card lead-card"><p class="lead-num"><b>${r.tracked}</b> ${r.tracked === 1 ? 'Tag' : 'Tage'}</p>
    <p class="lead-text">hast du ${y} festgehalten.${r.streak >= 3 ? ` Deine längste Serie: ${r.streak} Tage am Stück.` : ''}</p>
    <div class="ym-row" role="img" aria-label="Tage mit Einträgen je Monat: ${r.months.join(', ')}">${bars}</div>
    <p class="readout" aria-live="polite">Tage mit Einträgen je Monat</p></div>`);
  out.push(`<div class="card"><div class="facts two">
    ${fact('Perioden', r.periods, plural(r.periodDays, 'Periodentag', 'Periodentage'))}
    ${fact('Zyklus im Schnitt', r.avgCycle ? plural(r.avgCycle, 'Tag', 'Tage') : '–', !r.cycles ? 'ab zwei Perioden' : r.shortest === r.longest ? `aus ${plural(r.cycles, 'Zyklus', 'Zyklen')}` : `${r.shortest} bis ${r.longest} Tage`)}
    ${fact('Schlaf im Schnitt', r.avgSleep ? fmtSleep(r.avgSleep) : '–', r.sleepNights ? `aus ${plural(r.sleepNights, 'Nacht', 'Nächten')}` : 'keine Einträge')}
    ${fact('Notizen', r.notes, r.notes === 1 ? 'Tag mit Notiz' : 'Tage mit Notiz')}</div></div>`);
  const top = r.top.map(t => { const c = chip(t); return c ? `<li>${c}<span class="ex-sub">${t.n}×</span></li>` : ''; }).join('');
  if (top) out.push(`<div class="card"><h3>Am häufigsten eingetragen</h3><ul class="expect">${top}</ul></div>`);
  const hi = [];
  if (chip(r.topFeel)) hi.push(statRow('Häufigstes Gefühl', chip(r.topFeel), `${r.topFeel.n}×`));
  if (chip(r.topPain)) hi.push(statRow('Häufigster Schmerz', chip(r.topPain), `${r.topPain.n}×`));
  if (hi.length) out.push(`<div class="card"><h3>Auffällig in ${y}</h3>${hi.join('')}</div>`);
  return out.join('');
}

// Alle Nächte, zu denen etwas eingetragen ist (Dauer, Uhrzeiten, Tablette oder Schlafqualität)
function sleepNights() {
  return Object.entries(state.days).map(([iso, e]) => {
    const q = e.tags.sleepq || [];
    return {
      n: C.toNum(iso), sleep: e.sleep, bed: e.bed, wake: e.wake,
      pill: !!e.pill, pillAt: e.pill ? e.pill.at : null,
      rested: q.includes('erholt') ? true : q.includes('muede') ? false : null,
      has: hasSleepInfo(e) || q.length > 0,
    };
  }).filter(x => x.has && x.n <= today).sort((a, b) => a.n - b.n);
}
function sleepChart(nights, goal) {
  const byN = new Map(nights.map(x => [x.n, x]));
  const days = Array.from({ length: 14 }, (_, i) => today - 13 + i);
  const max = Math.max(goal + 90, ...days.map(n => (byN.get(n) || {}).sleep || 0));
  const cols = days.map(n => {
    const x = byN.get(n);
    const v = x && x.sleep;
    const h = v ? Math.max(3, (v / max) * 100) : 0;
    return `<div class="bar-col" data-tip="${esc(`${fWdTitle(n)}: <b>${v ? fmtSleep(v) : 'kein Eintrag'}</b>${x && x.pill ? ', mit Tablette' : ''}`)}"><span class="bar ${v >= goal - 15 ? 'ok' : 'under'}" style="height:${h.toFixed(1)}%"></span></div>`;
  }).join('');
  const labels = days.map(n => `<span>${(byN.get(n) || {}).pill ? '<b class="pill-mark"></b>' : ''}<i>${WD1[weekdayIdx(n)]}</i></span>`).join('');
  return `<div class="card"><h3>Letzte 14 Nächte</h3><p class="readout" aria-live="polite">Tippe auf einen Balken für die genaue Dauer.</p>
    <div class="chart" role="img" aria-label="Schlafdauer der letzten 14 Nächte">
      <div class="plot">${cols}<div class="goal-line" style="bottom:${((goal / max) * 100).toFixed(1)}%"><span>Ziel ${fmtSleep(goal)}</span></div></div>
      <div class="chart-labels">${labels}</div></div>
    <div class="legend"><span><i class="lg bar-ok"></i>Ziel erreicht (ab ${fmtSleep(goal - 15)})</span><span><i class="lg bar-under"></i>darunter</span>${days.some(n => (byN.get(n) || {}).pill) ? '<span><i class="lg pill-mark"></i>Schlaftablette</span>' : ''}</div></div>`;
}
// Sind fruchtbare Tage ausgeblendet, zählen ihre Nächte zur Follikel- bzw. Lutealphase
const nightPhase = n => { const p = C.phaseOf(n, A); return p === 'eisprung' && !state.settings.showFertile ? dayPhase(n).phase : p; };
const phaseRows = (map, fmtVal) => PHASES.filter(([k]) => map[k]).map(([k, name, ph]) => statRow(`<i class="dot ph-${ph}" aria-hidden="true"></i>${name}`, fmtVal(map[k]), plural(map[k].n, 'Nacht', 'Nächte'))).join('');
function pillCard(nights) {
  if (!nights.some(x => x.pill)) return '';
  // Verglichen werden nur Nächte, seit es das Tabletten-Tracking gibt (bzw. ab der ersten eingetragenen Tablette)
  const firstPill = nights.find(x => x.pill).n;
  const since = Math.min(C.toNum(state.meta.pillSince), firstPill);
  nights = nights.filter(x => x.n >= since);
  const p = S.pillStats(nights, today);
  let body = '';
  if (p.nights7) body += statRow('Letzte 7 Tage', plural(p.pills7, 'Nacht', 'Nächte'), `von ${plural(p.nights7, 'eingetragenen Nacht', 'eingetragenen Nächten')}`);
  if (p.nights30) body += statRow('Letzte 30 Tage', plural(p.pills30, 'Nacht', 'Nächte'), `von ${plural(p.nights30, 'eingetragenen Nacht', 'eingetragenen Nächten')}`);
  if (p.pillTime) body += statRow('Einnahme im Schnitt', `${S.fmtTime(p.pillTime.mean)} Uhr`, `± ${p.pillTime.sd} Min.`);
  if (p.gapToBed !== null) body += statRow('Bis zum Schlafengehen', `${p.gapToBed} Min.`);
  if (p.avgWith !== null && p.avgWithout !== null) body += statRow('Schlaf mit Tablette', fmtSleep(p.avgWith), `ohne: ${fmtSleep(p.avgWithout)}`);
  if (p.restedWith !== null && p.restedWithout !== null) body += statRow('Erholt aufgewacht mit Tablette', `${p.restedWith} %`, `ohne: ${p.restedWithout} %`);
  if (A.hasData) {
    const rows = phaseRows(S.pillShareBy(nights, nightPhase), v => `${v.share} %`);
    if (rows) body += `<h4>Nächte mit Tablette je Zyklusphase</h4>${rows}`;
  }
  return `<div class="card"><h3>Schlaftabletten</h3>${body}<p class="muted">Nur deine eigenen Einträge zum Nachvollziehen, keine medizinische Bewertung.</p></div>`;
}
function statsSleep() {
  const nights = sleepNights();
  if (!nights.length) return emptyCard('moon', 'Noch keine Schlafdaten', 'Abends auf „Schlafen gehen“ tippen, morgens auf „Aufgewacht“. Oder beim Tracken unter „Schlaf“ eintragen.', '<button class="btn primary" data-act="track-sleep">Letzte Nacht eintragen</button>');
  const goal = state.settings.sleepGoal;
  const st = S.sleepStats(nights, today, goal);
  const out = [];
  out.push(`<div class="card lead-card"><p class="lead-num">${st.avg7 ? bigSleep(st.avg7) : '<b>–</b>'}</p>
    <p class="lead-text">${st.avg7 ? `Schlaf im Schnitt der letzten 7 Tage (${plural(st.n7, 'Nacht', 'Nächte')}).` : 'In den letzten 7 Tagen ist kein Schlaf eingetragen.'}</p>
    <div class="facts three">
    ${fact('30 Tage', st.avg30 ? fmtHM(st.avg30) : '–', 'im Schnitt')}
    ${fact('Schlafdefizit', st.debt7 === null ? '–' : st.debt7 === 0 ? 'keins' : fmtHM(st.debt7), '7 Tage')}
    ${fact('Ziel erreicht', st.n7 ? `${st.goalMet7} von ${st.n7}` : '–', `Nächten`)}</div></div>`);
  out.push(sleepChart(nights, goal));
  if (st.bed || st.wake) {
    out.push(`<div class="card"><h3>Schlafrhythmus</h3><p class="muted">Letzte 14 Tage</p>
      ${st.bed ? statRow('Schlafen gegangen', `${S.fmtTime(st.bed.mean)} Uhr`, `± ${st.bed.sd} Min., ${S.regularity(st.bed.sd)}`) : ''}
      ${st.wake ? statRow('Aufgewacht', `${S.fmtTime(st.wake.mean)} Uhr`, `± ${st.wake.sd} Min., ${S.regularity(st.wake.sd)}`) : ''}</div>`);
  }
  if (A.hasData) {
    const all = nights.filter(x => x.sleep);
    const avgAll = all.length ? Math.round(all.reduce((s, x) => s + x.sleep, 0) / all.length) : 0;
    const rows = phaseRows(S.averageBy(nights, nightPhase), v => `${fmtHM(v.avg)} <small>${fmtDiff(v.avg - avgAll)}</small>`);
    out.push(`<div class="card"><h3>Schlaf je Zyklusphase</h3>${rows ? `<p class="muted">Verglichen mit deinem Gesamtschnitt (${fmtHM(avgAll)})</p>${rows}` : '<p class="muted">Ab 2 Nächten je Phase siehst du hier, ob du z. B. vor der Periode schlechter schläfst.</p>'}</div>`);
  }
  out.push(pillCard(nights));
  return out.join('');
}
function renderStats() {
  if (!Object.keys(state.days).length) {
    $('#view-stats').innerHTML = emptyCard('chart', 'Noch keine Daten', 'Sobald du Periodentage, Schlaf und Symptome einträgst, siehst du hier deine Zyklen und Muster.', '<button class="btn primary" data-act="track-today">Heute eintragen</button>');
    return;
  }
  const tabs = [['cycle', 'Zyklus'], ['patterns', 'Muster'], ['sleep', 'Schlaf'], ['year', 'Jahr']];
  const seg = `<div class="seg-tabs" role="tablist" aria-label="Statistik">${tabs.map(([k, l]) => `<button role="tab" data-act="stats-tab" data-v="${k}" aria-selected="${ui.statsTab === k}" class="${ui.statsTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  $('#view-stats').innerHTML = seg + ({ sleep: statsSleep, patterns: statsPatterns, year: statsYear }[ui.statsTab] || statsCycle)();
}

// --- Bericht für den Arzttermin --------------------------------------------------------------
const report = { months: 6, name: true, parts: Object.fromEntries(PARTS.map(p => [p[0], p[3]])) };
function reportSheet() {
  return `<p class="muted">Fasst deine Einträge auf ein bis zwei Seiten zusammen. Das PDF entsteht auf deinem Gerät, du entscheidest, wohin es geht.</p>
    <p class="mini-label">Zeitraum</p>
    <div class="seg-tabs" role="group" aria-label="Zeitraum">${[3, 6, 12].map(m => `<button data-act="report-months" data-m="${m}" class="${report.months === m ? 'on' : ''}" aria-pressed="${report.months === m}">${m} Monate</button>`).join('')}</div>
    <p class="mini-label">Was soll hinein?</p>
    <div class="rows"><div class="row"><div><div class="row-title">Zyklen</div><div class="row-sub">Längen, Periodendauer, stärkste Blutung</div></div><span class="row-note">immer</span></div>
    ${PARTS.map(([k, t, d]) => switchRow(t, d, `data-report="${k}"`, report.parts[k])).join('')}
    ${state.settings.name ? switchRow('Mein Name', esc(state.settings.name), 'data-report="name"', report.name) : ''}</div>
    <button class="btn primary wide big" data-act="report-go">${icon('report')}PDF erstellen</button>`;
}
async function makeReport() {
  const bytes = buildReport(state, A, today, { months: report.months, parts: report.parts, name: report.name ? state.settings.name : '' });
  const how = await shareFile(new File([bytes], `zyklusbericht-${C.toIso(today)}.pdf`, { type: 'application/pdf' }), 'Zyklusbericht');
  if (!how) return;
  closeSheet();
  toast(how === 'shared' ? 'Bericht geteilt' : 'Bericht als PDF gespeichert');
}

// --- Mehr: Übersicht mit Unterseiten -----------------------------------------------------------
const switchRow = (title, sub, attr, on) => `<label class="row"><div><div class="row-title">${title}</div>${sub ? `<div class="row-sub">${sub}</div>` : ''}</div><span class="switch"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><span></span></span></label>`;
const fmtSetting = (key, v) => (key === 'sleepGoal' ? fmtSleep(v) : plural(v, 'Tag', 'Tage'));
const stepRow = (key, label, sub) => `<div class="row"><div><div class="row-title">${label}</div><div class="row-sub">${sub}</div></div>
  <div class="stepper" data-key="${key}"><button data-step="-1" aria-label="${label} verringern"${state.settings[key] <= RANGES[key][0] ? ' disabled' : ''}>−</button><output>${fmtSetting(key, state.settings[key])}</output><button data-step="1" aria-label="${label} erhöhen"${state.settings[key] >= RANGES[key][1] ? ' disabled' : ''}>+</button></div></div>`;
const lastBackupText = () => (state.meta.lastBackup ? `zuletzt ${fDMY(C.todayNum(new Date(state.meta.lastBackup)))}` : 'noch keins');

// Kategorien in der gewählten Reihenfolge; Periode bleibt immer oben, neue Kategorien kommen ans Ende ihrer Vorgabe
function orderedCats() {
  const pos = new Map(state.settings.catOrder.map((id, i) => [id, i]));
  return CATS.map((c, i) => ({ c, k: c.fixed ? -1 : pos.has(c.id) ? pos.get(c.id) : i })).sort((a, b) => a.k - b.k).map(x => x.c);
}
const visibleCats = () => { const h = new Set(state.settings.hiddenCats); return orderedCats().filter(c => c.fixed || !h.has(c.id)); };
function catList() {
  const hidden = new Set(state.settings.hiddenCats);
  const list = orderedCats().filter(c => !c.fixed);
  return `<div class="rows">${list.map((c, i) => `<div class="row cat-row"><label><span class="switch"><input type="checkbox" data-cat-toggle="${c.id}" aria-label="${esc(c.name)} anzeigen" ${hidden.has(c.id) ? '' : 'checked'}><span></span></span><span class="em" aria-hidden="true">${ICON[c.id]}</span><span class="row-title">${esc(c.name)}</span></label>
    <span class="move"><button data-act="cat-move" data-id="${c.id}" data-d="-1" aria-label="${esc(c.name)} nach oben"${i ? '' : ' disabled'}>${icon('up')}</button><button data-act="cat-move" data-id="${c.id}" data-d="1" aria-label="${esc(c.name)} nach unten"${i < list.length - 1 ? '' : ' disabled'}>${icon('down')}</button></span></div>`).join('')}</div>`;
}
function moveCat(id, d) {
  const ids = orderedCats().map(c => c.id);
  const i = ids.indexOf(id), j = i + d;
  if (i < 0 || j < 1 || j >= ids.length) return; // Platz 0 gehört der Periode
  [ids[i], ids[j]] = [ids[j], ids[i]];
  state.settings.catOrder = ids;
  save();
  redrawSheet();
  if (tr.n !== null) renderTrBody(); else if (ui.tab === 'settings') renderSettings();
  const b = $(`${$('#sheet').open ? '#sheet' : 'main'} [data-act="cat-move"][data-id="${id}"][data-d="${d}"]`);
  if (b) b.focus({ preventScroll: true });
}

const PAGES = {
  look: { title: 'Aussehen', html: () => {
    const s = state.settings;
    return `<div class="card"><h3>Farbthema</h3><div class="theme-pick" role="radiogroup" aria-label="Farbthema">
        ${THEMES.map(([id, name, acc, tint]) => `<label class="swatch" style="--sw:${acc};--sw2:${tint}"><input type="radio" name="theme" value="${id}" ${(THEME[s.theme] ? s.theme : 'rose') === id ? 'checked' : ''} aria-label="${esc(name)}"><i aria-hidden="true"></i><span>${esc(name)}</span></label>`).join('')}</div>
      <h4>Hell oder dunkel</h4><div class="seg-tabs" role="radiogroup" aria-label="Hell oder dunkel">${MODES.map(([k, l]) => `<button role="radio" data-act="mode" data-v="${k}" class="${s.mode === k ? 'on' : ''}" aria-checked="${s.mode === k}">${l}</button>`).join('')}</div>
      ${switchRow('Liquid Glass', 'Durchscheinende Flächen mit Lichtkanten. Ausgeschaltet sind alle Flächen deckend.', 'data-setting="glass"', s.glass)}</div>
      <div class="card rows"><label class="row"><div><div class="row-title">Dein Name</div><div class="row-sub">Für die Begrüßung. Bleibt auf diesem Gerät.</div></div><input id="name-input" class="name-input" type="text" maxlength="30" autocomplete="given-name" placeholder="Vorname" value="${esc(s.name)}"></label>
      ${switchRow('Zoomen sperren', 'Kein versehentliches Vergrößern mit zwei Fingern oder Doppeltippen.', 'data-setting="zoomLock"', s.zoomLock)}</div>`;
  } },
  show: { title: 'Startseite und Tracking', html: () => `<p class="intro">Schalte aus, was du nicht brauchst. Deine Einträge bleiben davon unberührt.</p><div class="card rows">${SHOW.map(([k, title, sub]) => switchRow(title, sub, `data-show="${k}"`, state.settings.show[k])).join('')}</div>` },
  cats: { title: 'Kategorien und Tags', html: () => {
    const tags = state.settings.customTags;
    return `<div class="card"><h3>Meine Tags</h3>${tags.length
      ? `<div class="tag-list">${tags.map(t => `<span class="tag-item">${esc(t)}<button data-del-tag="${esc(t)}" aria-label="Tag ${esc(t)} löschen">${icon('close')}</button></span>`).join('')}</div>`
      : '<p class="muted">Noch keine. Eigene Tags legst du beim Tracken unter „Meine Tags“ an.</p>'}</div>
      <p class="intro">Reihenfolge und Auswahl beim Tracken. Ausgeblendetes bleibt gespeichert.</p><div class="card">${catList()}</div>`;
  } },
  forecast: { title: 'Vorhersage', html: () => `<div class="card rows">
      ${stepRow('cycleLength', 'Zykluslänge', A.usedCycles ? `Ruht: Die App rechnet mit deinem Schnitt von ${A.cycleLen} Tagen.` : 'Gilt, bis ein ganzer Zyklus eingetragen ist.')}
      ${stepRow('periodLength', 'Periodendauer', A.usedPeriods ? `Ruht: Dein Schnitt sind ${A.periodLen} Tage.` : 'Gilt, bis eine Periode eingetragen ist.')}
      ${stepRow('lutealLength', 'Lutealphase', 'Tage vom Eisprung bis zur Periode, meist 14.')}
      ${switchRow('Fruchtbare Tage anzeigen', 'Kalender-Schätzung, kein Verhütungsmittel. Mit der Pille nicht aussagekräftig.', 'data-setting="showFertile"', state.settings.showFertile)}</div>` },
  sleep: { title: 'Schlaf', html: () => `<div class="card rows">
      ${stepRow('sleepGoal', 'Schlafziel', 'Pro Nacht, für Schlafdefizit und Diagramm.')}
      <label class="row"><div><div class="row-title">Schlaftablette</div><div class="row-sub">Mittel oder Dosis, wird beim Abhaken vorgeschlagen.</div></div>
        <input id="pillname-setting" class="name-input" type="text" maxlength="${PILL_MAX}" placeholder="z. B. Name, mg" value="${esc(state.settings.pillName)}" autocomplete="off"></label></div>` },
  push: { title: 'Mitteilungen', html: () => pushCard() },
  remind: { title: 'Erinnerungen im Kalender', html: () => remindCard() },
  backup: { title: 'Backup und Import', html: () => `<div class="card"><h3>Backup</h3>
      <p class="muted">Deine Einträge liegen nur auf diesem Gerät. Wird die App gelöscht oder das Handy gewechselt, sind sie ohne Backup weg. Leg die Datei z. B. in „Dateien“ oder iCloud ab.</p>
      <div class="btn-row"><button class="btn primary grow" data-act="export">Backup speichern</button><button class="btn" data-act="import">Backup laden</button></div>
      <p class="row-sub">Letztes Backup: ${lastBackupText().replace('zuletzt ', '')}</p></div>
    <div class="card"><h3>Aus Clue übernehmen</h3>
      <p class="muted">In Clue unter Einstellungen „Meine Daten herunterladen“, dann hier die Datei <b>measurements.json</b> oder das ZIP wählen. Deine Einträge hier bleiben erhalten, Clue ergänzt nur.</p>
      <div class="btn-row"><button class="btn" data-act="clue-import">Clue-Datei wählen</button>${undoInfo() ? '<button class="btn ghost" data-act="undo-import">Import rückgängig</button>' : ''}</div>
      ${undoInfo() ? `<p class="row-sub">Sicherheitskopie vom ${esc(undoInfo())}. „Rückgängig“ stellt den Stand vor dem Import wieder her.</p>` : ''}</div>
    <div class="card"><h3>Alles löschen</h3><p class="muted">Entfernt alle Einträge und Einstellungen von diesem Gerät.</p><button class="btn danger wide" data-act="wipe">Alle Daten löschen</button></div>` },
  news: { title: 'Neuigkeiten', html: () => `<div class="card">${NOTES.map((n, i) => `<details class="notes"${i === 0 ? ' open' : ''}><summary>Version ${esc(n.v)} <small>${esc(n.date)}</small></summary><ul class="plain">${n.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul></details>`).join('')}</div>` },
  features: { title: 'Funktionen', html: () => `<div class="card"><ul class="features">${FEATURES.map(([ic, t, d]) => `<li>${icon(ic, 'lead')}<div><b>${esc(t)}</b><p>${esc(d)}</p></div></li>`).join('')}</ul></div>` },
  privacy: { title: 'Datenschutz', html: () => `<div class="card"><ul class="plain">
      <li>Kein Konto, keine Cloud, keine Werbung, keine Analyse-Tools.</li>
      <li>Einträge verlassen dieses Gerät nie, außer du speicherst selbst ein Backup oder teilst einen Bericht.</li>
      <li>Aus dem Internet lädt die App nur ihren eigenen Programmcode (für Updates).</li>
      <li>Nur wenn du „Mitteilungen“ einschaltest: Ein Weck-Dienst bekommt die Push-Adresse dieses Geräts und Uhrzeiten, zu denen er es anstoßen soll. Keine Einträge, keine Texte, keinen Namen.</li></ul></div>` },
};
function settingsIndex() {
  const s = state.settings;
  const row = (ic, title, val, page, act = '') => `<button class="nav-row" ${act ? `data-act="${act}"` : `data-act="page" data-page="${page}"`}>${icon(ic, 'lead')}<span class="row-title">${title}</span>${val ? `<span class="row-val">${val}</span>` : ''}${icon('right', 'go')}</button>`;
  const group = (title, rows) => `<h2 class="group-title">${title}</h2><div class="card nav-card">${rows.join('')}</div>`;
  const nR = ['period', 'fertile', 'pill', 'track'].filter(k => s.remind[k]).length;
  return group('Für dich', [
    row('palette', 'Aussehen', `${(THEME[s.theme] || THEME.rose)[1]}`, 'look'),
    row('layout', 'Startseite und Tracking', '', 'show'),
    row('list', 'Kategorien und Tags', s.hiddenCats.length ? `${s.hiddenCats.length} ausgeblendet` : '', 'cats'),
    row('forecast', 'Vorhersage', `${A.cycleLen} Tage`, 'forecast'),
    row('moon', 'Schlaf', `Ziel ${fmtSleep(s.sleepGoal)}`, 'sleep'),
  ]) + group('Erinnern', [
    ...(pushConfigured() ? [row('bell', 'Mitteilungen', s.push.on ? 'an' : 'aus', 'push')] : []),
    row('remind', 'Erinnerungen im Kalender', state.meta.icsExport ? plural(nR, 'aktiv', 'aktiv') : 'aus', 'remind'),
  ]) + group('Deine Daten', [
    row('save', 'Backup und Import', lastBackupText().replace('zuletzt ', ''), 'backup'),
    row('report', 'Bericht für den Arzttermin', '', '', 'report-open'),
    row('lock', 'Datenschutz', '', 'privacy'),
  ]) + group('Über die App', [
    row('book', 'Kurzanleitung', '', '', 'guide-open'),
    row('spark', 'Neuigkeiten', `Version ${esc(APP_VERSION)}`, 'news'),
    row('info', 'Funktionen', '', 'features'),
  ]) + `<p class="foot">${plural(Object.keys(state.days).length, 'Tag', 'Tage')} eingetragen<br>Made with ❤️ by Dogu, Privacy by Design<br><button class="link" data-act="check-update">Nach Updates suchen</button></p>`;
}
function renderSettings() {
  $('#view-settings').innerHTML = ui.page ? PAGES[ui.page].html() : settingsIndex();
}
function stepSetting(key, dir) {
  const [lo, hi] = RANGES[key];
  state.settings[key] = Math.min(hi, Math.max(lo, state.settings[key] + dir * (STEPS[key] || 1)));
  commit();
}

// ---------------------------------------------------------------------------
// Tracking-Bildschirm: jede Änderung wird von selbst gespeichert, „Rückgängig“ stellt den Tag so wieder her,
// wie er beim Öffnen war.
// ---------------------------------------------------------------------------
const tr = { n: null, draft: null, base: null, dirty: false, q: '', addingTag: false, info: new Set() };
let saveTimer = null;

function openTracker(n) {
  if (n > today) return;
  closeSheet();
  if (toastRun) hideToast(); // „Rückgängig“ von der Tageskarte würde am offenen Entwurf vorbei löschen
  loadDay(n);
  tr.q = '';
  tr.addingTag = false;
  $('#tr-search').value = '';
  const trEl = $('#tracker');
  clearTimeout(trCloseT); // falls er gerade noch hinausgleitet
  trEl.classList.remove('closing');
  trEl.hidden = false; // die Einblend-Animation startet von selbst (CSS)
  document.body.classList.add('tr-open');
  setBackground(true);
  renderTracker();
  syncBar();
  $('#tr-scroll').scrollTop = 0;
  $('#tr-title').focus({ preventScroll: true });
}
function loadDay(n) {
  tr.n = n;
  tr.draft = entry(n);
  tr.base = { e: entry(n), pillName: state.settings.pillName };
  tr.dirty = false;
  tr.pill = null;
  tr.wasToday = n === today;
}
let trCloseT = null;
async function closeTracker() {
  if (!flushDraft()) {
    const v = await ask({ title: 'Speichern hat nicht geklappt', text: 'Der Speicher ist voll oder gesperrt. Beim Schließen gehen die letzten Änderungen verloren.', buttons: [['retry', 'Noch einmal versuchen', 'primary'], ['drop', 'Trotzdem schließen', '']] });
    if (v === 'retry') return closeTracker();
    if (v !== 'drop') return;
  }
  hideTracker();
}
function hideTracker() {
  if (pendingReload && !reloading) { reloading = true; setTimeout(() => location.reload(), 300); }
  const trEl = $('#tracker');
  if (motionOk()) {
    // kurz hinausgleiten lassen; währenddessen nimmt er keine Tipps mehr an (pointer-events: none)
    trEl.classList.add('closing');
    clearTimeout(trCloseT);
    trCloseT = setTimeout(() => { trEl.hidden = true; trEl.classList.remove('closing'); }, 200);
  } else trEl.hidden = true;
  document.body.classList.remove('tr-open');
  setBackground(false);
  tr.n = null;
  tr.draft = null;
  settleSleep();
  render();
  syncBar();
}
function commitDraft() {
  putEntry(tr.n, tr.draft);
  const ok = save();
  if (ok) tr.dirty = false;
  A = C.analyze(state, today);
  return ok;
}
// Offene Änderungen sofort speichern (vor dem Schließen, Tageswechsel oder wenn die App in den Hintergrund geht)
function flushDraft() {
  clearTimeout(saveTimer);
  // Ein neu getippter Tablettenname wird erst hier zur Vorgabe, nicht schon beim Tippen (sonst bliebe ein halber Name stehen)
  const p = tr.draft && tr.draft.pill, name = p ? p.name.trim().slice(0, PILL_MAX) : '';
  if (name && p.name !== (tr.base.e.pill || {}).name && name !== state.settings.pillName) { state.settings.pillName = name; tr.dirty = true; }
  return !tr.dirty || !tr.draft || commitDraft();
}
function markDirty() {
  tr.dirty = true;
  if (toastRun) hideToast();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { if (tr.dirty && tr.draft && commitDraft()) { renderTrTitle(); renderWeek(); } }, 350);
  updateJump();
  updateUndo();
}
const sameEntry = (a, b) => JSON.stringify(cleanEntry(a)) === JSON.stringify(cleanEntry(b));
function updateUndo() { $('#tr-undo').disabled = !tr.draft || sameEntry(tr.draft, tr.base.e); }
// Ein Feld, in dem gerade getippt wird, abschließen, bevor der Inhalt darunter wechselt
function leaveField() { if ($('#tr-body').contains(document.activeElement)) document.activeElement.blur(); }
function undoDay() {
  leaveField();
  const n = tr.n, lost = clone(tr.draft), had = tr.base.e.pill;
  tr.draft = clone(tr.base.e);
  state.settings.pillName = tr.base.pillName;
  tr.dirty = true;
  tr.pill = null;
  const ok = flushDraft();
  renderTracker();
  if (!ok) return; // Fehlermeldung kam schon
  // auch das lässt sich zurücknehmen, solange die Meldung steht
  toast('Der Tag ist wieder wie vorher', { action: 'Doch behalten', run: () => {
    if (tr.n === n) { tr.draft = lost; tr.dirty = true; flushDraft(); renderTracker(); return; }
    // inzwischen geschlossen oder ein anderer Tag offen
    const now = entry(n).pill;
    if (now && !had) { // beim Schließen nachgetragene Tablette behalten
      if (!lost.pill) lost.pill = now;
      else if (lost.pill.at === null) lost.pill.at = now.at;
    }
    putEntry(n, lost);
    commit();
    if (tr.n !== null) rerenderQuick(); // „Wie am Vortag“
  } });
}
function trGoto(n) {
  n = Math.min(today, n);
  if (n === tr.n) return;
  leaveField(); // gehört noch zum alten Tag
  if (!flushDraft()) return; // Fehlermeldung kam schon, Entwurf bleibt
  loadDay(n);
  renderTracker();
}

// Sprungleiste: alle Kategorien als Reihe zum Wischen; ein Tipp springt hin. Markiert ist, wo schon etwas steht.
function catHas(c, d) {
  if (!c.type) return (d.tags[c.id] || []).length > 0;
  if (c.type === 'sleep') return hasSleepInfo(d);
  if (c.type === 'note') return !!d.note.trim();
  if (c.type === 'custom') return d.custom.length > 0;
  if (c.type === 'weight') return !!d.weight;
  return false;
}
function renderJump() {
  $('#tr-jump').hidden = !state.settings.show.jump;
  $('#tr-jump').innerHTML = visibleCats().map(c => `<button class="jump${catHas(c, tr.draft) ? ' has' : ''}" data-jump="${c.id}"><span class="em" aria-hidden="true">${ICON[c.id]}</span>${esc(c.name)}</button>`).join('');
}
function updateJump() {
  if (!tr.draft) return;
  for (const b of $$('#tr-jump .jump')) b.classList.toggle('has', catHas(CAT[b.dataset.jump], tr.draft));
}
function jumpTo(id) {
  if (tr.q) { tr.q = ''; $('#tr-search').value = ''; renderTrBody(); }
  const sec = $(`#tr-body [data-sec="${id}"]`);
  if (sec) sec.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'start' });
}

// Schnell eintragen: „Wie gestern“ und die eigenen Favoriten ganz oben
function quickHtml() {
  if (tr.q.trim() || !state.settings.show.quick) return '';
  const hidden = state.settings.hiddenCats;
  const prev = state.days[C.toIso(tr.n - 1)];
  const pre = prev ? copyPreview(tr.draft, prev, hidden).map(x => tagInfo(x.cat, x.id)).filter(Boolean) : [];
  const favs = favorites(daysBut(tr.n), C.toIso(today - FAV_DAYS), { skip: hidden });
  if (!pre.length && !favs.length) return '';
  const copyBtn = pre.length
    ? `<button class="copy-btn" data-act="copy-prev">${icon('repeat', 'lead')}<span class="cb-text"><b>${tr.n === today ? 'Wie gestern' : 'Wie am Vortag'}</b><small>${esc(pre.slice(0, 3).map(t => t.label).join(', '))}${pre.length > 3 ? ` und ${pre.length - 3} mehr` : ''}</small></span><span class="cb-go" aria-hidden="true">Übernehmen</span></button>`
    : '';
  const chips = favs.map(f => {
    const t = tagInfo(f.cat, f.id);
    if (!t) return '';
    const on = f.cat === 'custom' ? tr.draft.custom.includes(f.id) : (tr.draft.tags[f.cat] || []).includes(f.id);
    const attr = f.cat === 'custom' ? `data-ctag="${esc(f.id)}"` : `data-chip="${f.cat}:${f.id}"`;
    return `<button class="chip compact tone-${t.tone}${on ? ' on' : ''}" ${attr} aria-pressed="${on}"><span class="em" aria-hidden="true">${t.emoji}</span>${esc(t.label)}</button>`;
  }).join('');
  return `<section class="tr-sec tr-quick" data-sec="quick"><div class="sec-head"><h2>Schnell eintragen</h2></div>${copyBtn}${chips ? `<div class="chips">${chips}</div>` : ''}</section>`;
}
function rerenderQuick() {
  const old = $('#tr-body [data-sec="quick"]');
  const html = quickHtml();
  if (old) { if (html) old.outerHTML = html; else old.remove(); }
  else if (html && !tr.q.trim()) $('#tr-body').insertAdjacentHTML('afterbegin', html);
}

function renderTrTitle() {
  const p = dayPhase(tr.n);
  $('#tr-title').innerHTML = `<b>${esc(tr.n === today ? `Heute, ${fTitle(tr.n)}` : fWdTitle(tr.n))}</b>${p ? `<small>Zyklustag ${p.info.day}${PHASE_NAME[p.phase] && !periodGap(p, tr.n) ? `, ${PHASE_NAME[p.phase].replace(' (geschätzt)', '')}` : ''}</small>` : ''}`;
}
function renderTracker() {
  renderTrTitle();
  renderWeek();
  renderTrBody();
  updateUndo();
}

// Die Leiste zeigt 7-Tage-Fenster, die an heute ausgerichtet sind: das erste endet heute,
// das davor eine Woche früher usw. So ist gestern immer zu sehen und nichts springt beim Antippen.
function weekStart(n) {
  const k = Math.floor((today - n) / 7);
  return today - 7 * k - 6;
}
function renderWeek() {
  const from = weekStart(tr.n);
  let days = '';
  for (let i = 0; i < 7; i++) {
    const n = from + i;
    const e = n === tr.n ? tr.draft : state.days[C.toIso(n)];
    const cls = ['wk-day', ...dayClasses(n, e, state.settings.showFertile)];
    if (n === tr.n) cls.push('sel');
    const logged = e && (n === tr.n ? hasContent(e) : true);
    days += `<button class="${cls.join(' ')}" data-wk="${n}" aria-label="${esc(fLong(n))}${logged ? ', mit Einträgen' : ''}"${n === tr.n ? ' aria-current="date"' : ''}><span class="wk-wd" aria-hidden="true">${WD2[weekdayIdx(n)]}</span><span class="wk-num">${D(n).getUTCDate()}</span><i class="wk-log${logged ? ' on' : ''}"></i></button>`;
  }
  $('#tr-week').innerHTML = `<button class="wk-nav" data-act="wk-prev" aria-label="Eine Woche zurück">${icon('left')}</button>${days}<button class="wk-nav" data-act="wk-next" aria-label="Eine Woche vor" ${from + 6 >= today ? 'disabled' : ''}>${icon('right')}</button>`;
}

function secHead(c, extra = '') {
  const open = tr.info.has(c.id);
  return `<div class="sec-head"><h2><span class="em" aria-hidden="true">${ICON[c.id] || ''}</span>${esc(c.name)}</h2>${c.info ? `<button class="info-btn" data-info="${c.id}" aria-expanded="${open}" aria-label="Mehr zu ${esc(c.name)}">${icon('info')}</button>` : ''}${extra}</div>${open ? `<p class="sec-info">${esc(c.info)}</p>` : ''}`;
}
function sectionHtml(c) {
  const q = tr.q.trim();
  const has = s => findText(s, q) !== null;
  const nameHit = !q || has(c.name) || has(c.keywords || '');
  if (!c.type) {
    const opts = nameHit ? c.opts : c.opts.filter(o => has(o[1]));
    if (!opts.length) return '';
    const sel = new Set(tr.draft.tags[c.id] || []);
    if (c.id === 'period' && nameHit) return `<section class="tr-sec" data-sec="period">${secHead(c)}${flowRow([...sel][0], id => `data-chip="period:${id}"`)}</section>`;
    const chips = opts.map(([id, label, em]) => `<button class="chip${sel.has(id) ? ' on' : ''}" data-chip="${c.id}:${id}" aria-pressed="${sel.has(id)}"><span class="em" aria-hidden="true">${em}</span>${esc(label)}</button>`).join('');
    return `<section class="tr-sec" data-sec="${c.id}">${secHead(c)}<div class="chips tone-${c.tone}">${chips}</div></section>`;
  }
  if (c.type === 'custom') {
    const all = [...state.settings.customTags];
    for (const t of tr.draft.custom) if (!all.includes(t)) all.push(t);
    const tags = nameHit ? all : all.filter(has);
    if (!nameHit && !tags.length) return '';
    const sel = new Set(tr.draft.custom);
    const add = tr.addingTag
      ? `<div class="tag-new"><input id="tag-input" type="text" maxlength="30" placeholder="z. B. Sport, Alkohol" enterkeyhint="done" aria-label="Name des neuen Tags"><button class="btn small primary" data-act="tag-add">Hinzufügen</button></div>`
      : '';
    const chips = tags.length
      ? `<div class="chips tone-violet">${tags.map(t => `<button class="chip${sel.has(t) ? ' on' : ''}" data-ctag="${esc(t)}" aria-pressed="${sel.has(t)}">${esc(t)}</button>`).join('')}</div>`
      : (tr.addingTag ? '' : '<p class="muted">Leg eigene Tags an, z. B. „Pille vergessen“, „Sport“ oder „Alkohol“.</p>');
    return `<section class="tr-sec" data-sec="custom">${secHead(c, '<button class="btn small tonal add" data-act="tag-new">Neuer Tag</button>')}${add}${chips}</section>`;
  }
  if (!nameHit) return '';
  if (c.type === 'sleep') {
    const d = tr.draft;
    const auto = d.bed !== null && d.wake !== null;
    const h = d.sleep ? String(Math.floor(d.sleep / 60)).padStart(2, '0') : '';
    const m = d.sleep ? String(d.sleep % 60).padStart(2, '0') : '';
    const ro = auto ? ' readonly tabindex="-1"' : '';
    const pill = d.pill;
    return `<section class="tr-sec" data-sec="sleep">${secHead(c)}
      <p class="muted">Gilt für die Nacht vor diesem Tag.</p>
      <div class="time-row">
        <label class="time-field"><span>Schlafen gegangen</span><input id="sl-bed" type="time" value="${d.bed !== null ? S.fmtTime(d.bed) : ''}"></label>
        <label class="time-field"><span>Aufgewacht</span><input id="sl-wake" type="time" value="${d.wake !== null ? S.fmtTime(d.wake) : ''}"></label>
      </div>
      <div class="num-box${auto ? ' auto' : ''}">
        <label><input id="sl-h" class="big-num" type="text" inputmode="numeric" autocomplete="off" placeholder="00" value="${h}" aria-label="Stunden Schlaf"${ro}><span>Std.</span></label>
        <label><input id="sl-m" class="big-num" type="text" inputmode="numeric" autocomplete="off" placeholder="00" value="${m}" aria-label="Minuten Schlaf"${ro}><span>Min.</span></label>
      </div>
      <p class="muted center" id="sl-hint">${sleepHint(d)}</p>
      <div class="chips tone-indigo"><button class="chip${pill ? ' on' : ''}" data-act="pill-toggle" aria-pressed="${!!pill}"><span class="em" aria-hidden="true">💊</span>Schlaftablette genommen</button></div>
      ${pill ? `<div class="time-row pill-row">
        <label class="time-field"><span>Eingenommen um</span><input id="pill-at" type="time" value="${pill.at !== null ? S.fmtTime(pill.at) : ''}"></label>
        <label class="time-field grow"><span>Mittel / Dosis</span><input id="pill-name" type="text" maxlength="${PILL_MAX}" placeholder="z. B. Name, mg" value="${esc(pill.name)}" autocomplete="off"></label>
      </div>` : ''}
    </section>`;
  }
  if (c.type === 'weight') {
    const w = tr.draft.weight != null ? String(tr.draft.weight).replace('.', ',') : '';
    return `<section class="tr-sec" data-sec="weight">${secHead(c)}
      <div class="num-box"><label><input id="wt" class="big-num wide" type="text" inputmode="decimal" maxlength="5" placeholder="00,0" value="${w}" aria-label="Gewicht in Kilogramm"><span>kg</span></label></div></section>`;
  }
  if (c.type === 'note') {
    return `<section class="tr-sec" data-sec="note">${secHead(c)}
      <textarea id="note" maxlength="${NOTE_MAX}" rows="4" placeholder="Gibt es noch etwas, das du festhalten möchtest?">${esc(tr.draft.note)}</textarea>
      <div class="counter"><span id="note-count">${tr.draft.note.length}</span> von ${NOTE_MAX}</div></section>`;
  }
  return '';
}
function sleepHint(d) {
  if (d.bed !== null && d.wake !== null) {
    return d.sleep ? 'Dauer aus den Uhrzeiten berechnet.' : 'Die Uhrzeiten ergeben keine sinnvolle Schlafdauer, bitte prüfen.';
  }
  return 'Uhrzeiten eintragen oder die Dauer direkt.';
}
// Uhrzeit geändert: Dauer neu rechnen, ohne den Bereich neu zu zeichnen (sonst schließt sich die Uhr-Auswahl)
function readSleepTimes() {
  const d = tr.draft;
  d.bed = S.parseTime($('#sl-bed').value);
  d.wake = S.parseTime($('#sl-wake').value);
  const auto = d.bed !== null && d.wake !== null;
  if (auto) d.sleep = S.durationFromTimes(d.bed, d.wake);
  for (const id of ['#sl-h', '#sl-m']) {
    const el = $(id);
    el.readOnly = auto;
    el.tabIndex = auto ? -1 : 0;
  }
  $('#sl-h').value = d.sleep ? String(Math.floor(d.sleep / 60)).padStart(2, '0') : '';
  $('#sl-m').value = d.sleep ? String(d.sleep % 60).padStart(2, '0') : '';
  $('#tr-body [data-sec="sleep"] .num-box').classList.toggle('auto', auto);
  $('#sl-hint').textContent = sleepHint(d);
  markDirty();
}

function renderTrBody() {
  let html = quickHtml();
  let any = false;
  for (const c of visibleCats()) { const s = sectionHtml(c); if (s) any = true; html += s; }
  renderJump();
  if (!any) html += `<p class="empty-search">Nichts gefunden für „${esc(tr.q)}“.</p>`;
  const nHidden = state.settings.hiddenCats.length;
  if (!tr.q) html += `<p class="tr-foot">${nHidden ? `${plural(nHidden, 'Kategorie ist', 'Kategorien sind')} ausgeblendet. ` : ''}<button class="link" data-act="tr-customize">Kategorien anpassen</button></p>`;
  $('#tr-body').innerHTML = html;
}
function rerenderSection(id) {
  const old = $(`#tr-body [data-sec="${id}"]`);
  if (!old) return renderTrBody();
  const html = sectionHtml(CAT[id]);
  if (html) old.outerHTML = html;
  else old.remove();
}
function toggleChip(catId, id) {
  const c = CAT[catId];
  toggle(tr.draft.tags, catId, id);
  markDirty();
  rerenderSection(catId);
  if (c.clears && $(`#tr-body [data-sec="${c.clears}"]`)) rerenderSection(c.clears);
  if (catId === 'period' || catId === 'spot') renderWeek();
  rerenderQuick();
  if ((tr.draft.tags[catId] || []).includes(id)) for (const b of $$(`#tr-body [data-chip="${catId}:${id}"]`)) pop(b);
}
function toggleCustomTag(name) {
  const i = tr.draft.custom.indexOf(name);
  if (i >= 0) tr.draft.custom.splice(i, 1);
  else tr.draft.custom.push(name);
  markDirty();
  if ($('#tr-body [data-sec="custom"]')) rerenderSection('custom');
  rerenderQuick();
  if (i < 0) for (const b of $$('#tr-body [data-ctag]')) if (b.dataset.ctag === name) pop(b);
}
function addCustomTag() {
  const inp = $('#tag-input');
  const name = (inp ? inp.value : '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) { if (inp) inp.focus(); return; }
  const tags = state.settings.customTags;
  const existing = tags.find(t => t.toLowerCase() === name.toLowerCase());
  if (!existing) {
    if (tags.length >= TAG_MAX) return toast(`Maximal ${TAG_MAX} eigene Tags`);
    tags.push(name);
    save();
  }
  const nm = existing || name;
  if (!tr.draft.custom.includes(nm)) { tr.draft.custom.push(nm); markDirty(); }
  tr.addingTag = false;
  rerenderSection('custom');
}
async function deleteCustomTag(name) {
  const n = Object.values(state.days).filter(e => e.custom.includes(name)).length;
  if (!await confirmSheet(`Tag „${name}“ löschen?`, n ? `Er wird auch aus ${plural(n, 'Tag', 'Tagen')} entfernt.` : '', 'Tag löschen', 'danger')) return;
  const before = clone(state.settings.customTags);
  const days = Object.keys(state.days).filter(iso => state.days[iso].custom.includes(name)).map(C.toNum);
  const ok = change(days, () => {
    state.settings.customTags = before.filter(t => t !== name);
    for (const d of days) { const e = entry(d); e.custom = e.custom.filter(t => t !== name); putEntry(d, e); }
  }, null);
  if (!ok) return; // Fehlermeldung steht schon da
  if (ui.lens && ui.lens.cat === 'custom' && ui.lens.id === name) ui.lens = null;
  toast('Tag gelöscht');
}

function readSleep() {
  const h = parseInt($('#sl-h').value, 10), m = parseInt($('#sl-m').value, 10);
  const hh = Number.isFinite(h) ? Math.min(24, Math.max(0, h)) : 0;
  const mm = hh >= 24 ? 0 : Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 0;
  const tot = Math.min(1440, hh * 60 + mm);
  tr.draft.sleep = tot > 0 ? tot : null;
  markDirty();
}
function readWeight(final) {
  const inp = $('#wt');
  const v = inp.value.trim().replace(',', '.');
  const f = parseFloat(v);
  const ok = Number.isFinite(f) && f >= 20 && f <= 300;
  tr.draft.weight = ok ? Math.round(f * 10) / 10 : null;
  markDirty();
  if (final) {
    if (v && !ok) toast('Gewicht bitte zwischen 20 und 300 kg');
    inp.value = tr.draft.weight != null ? String(tr.draft.weight).replace('.', ',') : '';
  }
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------
function markBackup() {
  state.meta.lastBackup = new Date().toISOString();
  save();
  render();
}
// Datei über das Teilen-Menü weitergeben, sonst herunterladen. Ergebnis: 'shared', 'saved' oder '' (abgebrochen)
async function shareFile(file, title) {
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return 'shared';
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return '';
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'saved';
}
async function exportBackup() {
  const json = JSON.stringify({ ...state, exported: new Date().toISOString() }, null, 1);
  const how = await shareFile(new File([json], `zyklus-backup-${C.toIso(today)}.json`, { type: 'application/json' }), 'Zyklus-Backup');
  if (!how) return;
  markBackup();
  toast(how === 'shared' ? 'Backup gespeichert' : 'Backup-Datei erstellt');
}
async function importBackup(file) {
  let data;
  try {
    const obj = JSON.parse(await file.text());
    if (!obj || typeof obj !== 'object' || !obj.days || typeof obj.days !== 'object' || Array.isArray(obj.days)) throw new Error('kein Backup');
    data = normalize(obj);
  } catch {
    toast('Diese Datei ist kein gültiges Zyklus-Backup');
    return;
  }
  const count = Object.keys(data.days).length;
  const own = Object.keys(state.days).length;
  if (own && !await confirmSheet('Backup laden?', `Es enthält ${plural(count, 'eingetragenen Tag', 'eingetragene Tage')}. ${own === 1 ? 'Der aktuelle Eintrag' : `Die ${own} aktuellen Einträge`} auf diesem Gerät ${own === 1 ? 'wird' : 'werden'} dabei ersetzt.`, 'Backup laden')) return;
  const before = state;
  data.settings.push.on = state.settings.push.on; // Mitteilungen hängen am Gerät: ein altes Backup schaltet sie nicht still aus
  state = data;
  if (!commit()) { state = before; refresh(); return; } // Speichern fehlgeschlagen: beim bisherigen Stand bleiben
  dropUndo();
  toast('Backup geladen');
}
// --- Mitteilungen (Push) --------------------------------------------------------------------
// Die App plant lokal, welche Mitteilung wann kommt (push.js), und gibt dem Weck-Dienst nur die Zeitpunkte.
const PUSH_STAND = 'zyklus-push-stand'; // zuletzt übermittelter Stand – spart unnötige Anfragen
let pushTimer = null;
const pushLabel = (cat, id) => { const t = tagInfo(cat, id); return t ? t.label : ''; };
const pushPlan = (grace = 0) => buildSchedule(state, A, today, Date.now(), pushLabel, grace);
function schedulePushSync() {
  if (!state || !state.settings.push.on) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncPush().catch(() => { /* beim nächsten Speichern oder Öffnen erneut */ }), 1500);
}
async function syncPush(force = false, extra = null) {
  if (!state.settings.push.on || !pushSupported() || !pushConfigured()) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) {
    // z. B. Backup auf einem neuen Gerät geladen: dort muss neu eingeschaltet werden
    state.settings.push.on = false;
    save();
    redrawSettings();
    return;
  }
  const items = pushPlan(GRACE); // gerade Fälliges bleibt noch kurz drin, damit es nicht verloren geht
  if (extra) { items.push(extra); items.sort((x, y) => x.t - y.t); }
  await storePlan(items);
  const times = scheduleTimes(items);
  // mit dem Tag im Stand: mindestens einmal täglich wird der Plan frisch übermittelt (heilt sich selbst)
  const stand = `3|${today}|${sub.endpoint}|${times.join(',')}`;
  let last = null;
  try { last = localStorage.getItem(PUSH_STAND); } catch { /* egal */ }
  if (!force && last === stand) return;
  await sendTimes(sub.endpoint, times);
  try { localStorage.setItem(PUSH_STAND, extra ? '' : stand); } catch { /* egal */ }
}
async function pushCleanup() {
  try {
    clearTimeout(pushTimer);
    try { localStorage.removeItem(PUSH_STAND); } catch { /* egal */ }
    if (!pushSupported()) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      if (pushConfigured()) await removeDevice(sub.endpoint).catch(() => { /* Dienst nicht erreichbar: das Gerät meldet sich gleich selbst ab */ });
      await sub.unsubscribe();
    }
    await storePlan([]);
  } catch { /* egal */ }
}
const redrawSettings = () => { if (tr.n === null && ui.tab === 'settings') renderSettings(); };
async function turnPushOn() {
  try {
    await subscribe(navigator.serviceWorker.ready); // fragt als Erstes die Erlaubnis an (muss im Tipp passieren)
    state.settings.push.on = true;
    await syncPush(true);
    save();
    toast('Mitteilungen sind eingeschaltet');
  } catch (err) {
    state.settings.push.on = false;
    save();
    pushCleanup(); // keine halbe Anmeldung zurücklassen
    toast(err && err.message ? err.message : 'Mitteilungen ließen sich nicht einschalten');
  }
  redrawSettings();
}
async function turnPushOff() {
  state.settings.push.on = false;
  save();
  await pushCleanup();
  toast('Mitteilungen sind aus');
  redrawSettings();
}
// Tipp auf eine Mitteilung: dorthin führen, worum es geht, und die Stelle kurz hervorheben
function spotlight(sel) {
  const el = $(sel);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: motionOk() ? 'smooth' : 'auto' });
  el.classList.add('spotlight');
  setTimeout(() => el.classList.remove('spotlight'), 2600);
}
function openFromNotice(kind) {
  checkNewDay();
  if (tr.n !== null) { if (kind === 'track') { settleSleep(); trGoto(today); } return; } // mitten im Tracken nichts wegnehmen, nur auf heute wechseln
  closeSheet(); // sonst liegt das Ziel hinter dem offenen Blatt
  endAsk(null);
  if (kind === 'track') { openTracker(today); return; }
  if (kind === 'late') {
    // vergessene Periode nachtragen: Kalender im Markier-Modus
    ui.mark = true;
    ui.calView = 'month';
    ui.y = D(today).getUTCFullYear();
    ui.m = D(today).getUTCMonth();
    switchTab('cal');
    toast('Tippe die Tage deiner Periode an');
    return;
  }
  const target = { bedtime: '#view-home .sleep-card', sleep: '#view-home .sleep-card', expect: '#view-home .expect-card', period: '#view-home .day-card', fertile: '#view-home .hero' }[kind];
  if (!target) return;
  if (kind === 'bedtime') ui.forceSleep = Date.now(); // Karte „Schlafen gehen?“ zeigen, egal wie spät es ist
  ui.wheelDay = null;
  switchTab('home');
  spotlight(target);
}
let noticeBusy = false;
async function checkNotice() {
  if (noticeBusy) return;
  noticeBusy = true;
  try { const kind = await takeOpened(); if (kind) openFromNotice(kind); } catch { /* egal */ }
  noticeBusy = false;
}
// der Vermerk kann einen Augenblick nach dem Öffnen der App eintreffen
function watchNotice() { checkNotice(); setTimeout(checkNotice, 500); setTimeout(checkNotice, 1500); }
const fPushWhen = fmt({ weekday: 'short', day: 'numeric', month: 'numeric' });
function pushNextText() {
  const next = pushPlan()[0];
  if (!next) return 'Im Moment ist keine Mitteilung geplant.';
  const day = C.todayNum(new Date(next.t));
  const title = next.title.replace(/^\S+\s/u, m => (/\p{L}/u.test(m) ? m : '')); // ohne das Symbol am Anfang
  return `Nächste Mitteilung: ${day === today ? 'heute' : fPushWhen(day)}, ${S.fmtTime(nowMin(new Date(next.t)))} Uhr, ${title}`;
}
function pushCard() {
  if (!pushConfigured()) return '';
  const p = state.settings.push;
  if (!pushSupported()) {
    return `<div class="card"><p class="muted">${isIOS && !standalone
      ? 'Mitteilungen gibt es nur in der App vom Home-Bildschirm, nicht im Safari-Tab.'
      : 'Dieser Browser unterstützt keine Mitteilungen.'}</p></div>`;
  }
  const sw = (key, title, sub) => switchRow(title, sub, `data-push="${key}"`, p[key]);
  const time = (id, v) => `<label class="row compact"><span class="row-title">um</span><input id="${id}" class="time-input" type="time" value="${S.fmtTime(v)}"></label>`;
  let body = sw('on', 'Mitteilungen einschalten', 'Aufs iPhone, auch wenn die App zu ist.');
  if (p.on) {
    body += `
    ${sw('period', 'Periode kommt', '2 Tage vorher um 9 Uhr und am erwarteten Tag um 8 Uhr.')}
    ${sw('late', 'Periode vergessen einzutragen?', 'Einmal, wenn sie 3 Tage überfällig ist.')}
    ${sw('expect', 'Was dich erwartet', 'Morgens um 9 Uhr, wenn laut deinen Einträgen etwas ansteht, z. B. Kopfschmerzen.')}
    ${sw('track', 'Ans Tracken erinnern', 'Täglich, aber nur wenn du an dem Tag noch nichts eingetragen hast.')}
    ${p.track ? time('push-track-time', p.trackTime) : ''}
    ${sw('sleepTimer', 'Schlaf-Timer läuft noch', 'Wenn er 10 Stunden nach „Schlafen gehen“ nicht beendet ist.')}
    ${sw('bedtime', 'Zeit fürs Bett', 'Täglich zur gewählten Uhrzeit.')}
    ${p.bedtime ? time('push-bed-time', p.bedTime) : ''}
    ${state.settings.showFertile ? sw('fertile', 'Fruchtbare Tage', 'Am ersten geschätzten Tag um 9 Uhr.') : ''}
    ${sw('discreet', 'Diskrete Texte', 'Auf dem Sperrbildschirm steht dann nur „Du hast eine Erinnerung“ statt z. B. „Periode in 2 Tagen“.')}
    <p class="row-sub" id="push-next">${esc(pushNextText())}</p>`;
  }
  const info = '<p class="intro">Dafür meldet sich die App bei einem kleinen Weck-Dienst an. Er erfährt nur, <b>wann</b> er dein iPhone anstoßen soll, nie deine Einträge und nie den Text. Der Text entsteht auf deinem iPhone.</p>';
  return `<div class="card rows" id="push-card">${body}</div>${info}`;
}

// --- Erinnerungen über den iPhone-Kalender (.ics) ------------------------------------------
function remindCard() {
  const r = state.settings.remind;
  const ex = state.meta.icsExport;
  const sw = (key, title, sub) => switchRow(title, sub, `data-remind="${key}"`, r[key]);
  return `<p class="intro">Die App legt Termine mit Erinnerung in deinem iPhone-Kalender an. Ohne Server, alles bleibt auf dem iPhone.</p><div class="card rows">
    ${sw('period', 'Nächste Periode', '2 Tage vorher und am Tag selbst')}
    ${sw('fertile', 'Fruchtbare Tage', 'Kalender-Schätzung, nicht sinnvoll mit der Pille')}
    ${sw('pill', 'Pille täglich', 'Wiederkehrende Erinnerung')}
    ${r.pill ? `<label class="row compact"><span class="row-title">um</span><input id="remind-pill-time" class="time-input" type="time" value="${S.fmtTime(r.pillTime)}"></label>` : ''}
    ${sw('track', 'Täglich ans Tracken erinnern', 'Wiederkehrende Erinnerung')}
    ${r.track ? `<label class="row compact"><span class="row-title">um</span><input id="remind-track-time" class="time-input" type="time" value="${S.fmtTime(r.trackTime)}"></label>` : ''}
    <button class="btn primary wide" data-act="ics-export">In den Kalender übernehmen</button>
    ${ex ? `<p class="row-sub">Zuletzt übernommen am ${esc(fDMY(C.todayNum(new Date(ex.at))))}${ex.period ? `, Periode ${esc(fDMY(C.toNum(ex.period)))}` : ''}</p>` : ''}
  </div>
    <p class="intro">Am besten wählst du in der Kalender-Abfrage einen eigenen Kalender „Zyklus“. Tägliche Erinnerungen übernimmst du nur einmal, die für die Periode nach jeder neuen Periode erneut. Die App sagt dir auf „Heute“ Bescheid, der Kalender ersetzt dann den alten Termin. Zum Abschalten löschst du den Termin im Kalender.</p>`;
}
// Gibt es eine neue Vorhersage, die noch nicht im Kalender ist? (nur, wenn schon einmal übernommen)
function icsOutdated() {
  const ex = state.meta.icsExport;
  if (!ex || !state.settings.remind.period || !A.hasData || !(A.nextStart > today)) return false;
  return ex.period !== C.toIso(A.nextStart);
}
function exportIcs(onlyPrediction = false) {
  const r = state.settings.remind;
  const { events, notes } = reminderEvents(A, r, today, onlyPrediction);
  if (!events.length) { toast(notes[0] || 'Bitte zuerst eine Erinnerung einschalten'); return; }
  const ics = buildIcs(events);
  const a = document.createElement('a');
  a.rel = 'noopener';
  if (standalone) {
    // App vom Home-Bildschirm: iOS öffnet dort keine Kalenderdateien. Deshalb die Kalender-Seite im
    // Safari-Fenster öffnen; die Termine stehen nur hinter dem # (geht nie an einen Server).
    a.href = `kalender.html#${encodeURIComponent(ics)}`;
    a.target = '_blank';
  } else {
    // Normales Safari: Download-Link öffnet direkt den Kalender-Dialog
    const url = URL.createObjectURL(new File([ics], 'zyklus-erinnerungen.ics', { type: 'text/calendar' }));
    a.href = url;
    a.download = 'zyklus-erinnerungen.ics';
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
  state.meta.icsExport = { at: new Date().toISOString(), period: r.period && A.hasData && A.nextStart > today ? C.toIso(A.nextStart) : null };
  save();
  if (notes.length) setTimeout(() => toast(notes[0]), 400);
  render();
}

// --- Import aus Clue ---------------------------------------------------------------------
const UNDO_KEY = `${KEY}-vor-import`;
const UNDO_DAYS = 14; // so lange lässt sich ein Import rückgängig machen, danach wird die Kopie gelöscht
function dropUndo() { try { localStorage.removeItem(UNDO_KEY); } catch { /* egal */ } }
function undoInfo() {
  try {
    const s = JSON.parse(localStorage.getItem(UNDO_KEY));
    const t = s && Date.parse(s.at);
    if (!Number.isFinite(t)) return '';
    if (Date.now() - t > UNDO_DAYS * 86400e3) { dropUndo(); return ''; }
    return fDMY(C.todayNum(new Date(t)));
  } catch { return ''; }
}
async function importClue(file) {
  try {
    const files = await readImportFile(await file.arrayBuffer());
    let json = null;
    for (const f of files) {
      try { const j = JSON.parse(f.text); if (looksLikeClue(j)) { json = j; break; } } catch { /* nächste Datei */ }
    }
    if (!json) throw new Error('Keine Clue-Messungen gefunden – bitte die Datei „measurements.json“ aus dem Clue-Export wählen');
    const { days: raw, unknown } = parseClue(json, today, C.toNum);
    const incoming = {};
    for (const [iso, e] of Object.entries(raw)) {
      if (!C.isValidIso(iso)) continue; // z. B. 31.02. – gibt es nicht, würde sonst auf einen anderen Tag rutschen
      const c = cleanEntry(e);
      if (c) incoming[iso] = c;
    }
    const res = mergeDays(state.days, incoming, 'Clue');
    const periodDays = Object.values(incoming).filter(e => C.isPeriodDay(e)).length;
    const lines = [
      `${plural(Object.keys(incoming).length, 'Tag', 'Tage')} mit Einträgen gefunden, davon ${plural(periodDays, 'Periodentag', 'Periodentage')}.`,
      `${res.stats.neu} neu, ${res.stats.ergaenzt} ergänzt, ${res.stats.unveraendert} schon vorhanden.`,
    ];
    if (res.stats.konflikte) lines.push(`${res.stats.konflikte}× widersprechen sich Clue und diese App. Dort bleiben deine Einträge von hier.`);
    if (unknown.length) lines.push(`Als eigene Tags übernommen: ${unknown.slice(0, 6).map(([t]) => t).join(', ')}${unknown.length > 6 ? ' …' : ''}`);
    lines.push('Du kannst den Import danach wieder rückgängig machen.');
    if (!await confirmSheet('Clue-Daten übernehmen?', lines.join('\n'), 'Importieren')) return;
    try {
      localStorage.setItem(UNDO_KEY, JSON.stringify({ at: new Date().toISOString(), data: state }));
    } catch {
      if (!await confirmSheet('Trotzdem importieren?', 'Die Sicherheitskopie für „Rückgängig“ ließ sich nicht speichern.', 'Importieren')) return;
    }
    const merged = {};
    // noch einmal auf dem Stand von jetzt: während der Rückfrage kann ein anderes Fenster etwas eingetragen haben
    for (const [iso, e] of Object.entries(mergeDays(state.days, incoming, 'Clue').days)) {
      const c = cleanEntry(e);
      if (c) merged[iso] = c;
    }
    state.days = merged;
    const tags = state.settings.customTags;
    for (const [t] of unknown) if (tags.length < TAG_MAX && !tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t);
    if (!commit()) return; // Fehlermeldung kam schon
    toast(`Clue-Daten importiert: ${res.stats.neu} neue Tage`);
  } catch (err) {
    toast(err && err.message ? err.message : 'Import fehlgeschlagen');
  }
}
async function undoImport() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(UNDO_KEY)); } catch { /* egal */ }
  if (!saved || !saved.data) return toast('Keine Sicherheitskopie gefunden');
  if (!await confirmSheet('Import rückgängig machen?', `Du bekommst den Stand vom ${fDMY(C.todayNum(new Date(saved.at)))} zurück. Was du seitdem eingetragen hast, geht dabei verloren.`, 'Import rückgängig machen', 'danger')) return;
  const { meta, settings: { push: { on } } } = state; // laufender Schlaf-Timer, Backup-Datum, Mitteilungen usw. bleiben
  state = normalize(saved.data);
  state.meta = meta;
  state.settings.push.on = on;
  if (!commit()) return;
  dropUndo();
  render();
  toast('Import rückgängig gemacht');
}

async function wipe() {
  const n = Object.keys(state.days).length;
  const v = await ask({ title: 'Alle Daten löschen?', text: `${plural(n, 'eingetragener Tag', 'eingetragene Tage')} und alle Einstellungen werden von diesem Gerät entfernt. Ohne Backup gibt es kein Zurück.`, buttons: [...(n ? [['save', 'Erst Backup speichern', 'primary']] : []), ['wipe', 'Endgültig löschen', 'danger']] });
  if (v === 'save') return exportBackup();
  if (v !== 'wipe') return;
  const hadPush = state.settings.push.on;
  state = freshData();
  if (hadPush) pushCleanup();
  Object.assign(ui, { mark: false, lens: null, searchQ: '', wheelDay: null, calSel: null, patCat: null });
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(KEY) && k !== KEY) keys.push(k); }
    for (const k of keys) localStorage.removeItem(k);
  } catch { /* egal */ }
  if (!commit()) return;
  switchTab('home');
  toast('Alle Daten gelöscht');
}
// ---------------------------------------------------------------------------
// Bedienung
// ---------------------------------------------------------------------------
// Zu welcher Nacht gehört ein Zeitpunkt? Eine Nacht gehört zum Tag des Aufwachens: ab 12 Uhr ist das der nächste Tag.
function nightOf(ts) {
  const d = new Date(ts);
  return C.todayNum(d) + (d.getHours() >= 12 ? 1 : 0);
}
// Abgehakte Tablette in den Eintrag ihrer Nacht schreiben (wenn dort noch keine steht) und das Häkchen lösen
const addPill = (e, ts) => {
  if (!e.pill) e.pill = { at: nowMin(new Date(ts)), name: state.settings.pillName };
  else if (e.pill.at === null) e.pill.at = nowMin(new Date(ts)); // von Hand angetippt, die Uhrzeit ist aber bekannt
};
function flushPill() {
  const m = state.meta;
  if (!m.sleepPill) return false;
  const at = m.sleepPillAt || Date.now();
  const n = nightOf(at);
  const e = entry(n);
  addPill(e, at);
  putEntry(n, e);
  m.sleepPill = false;
  m.sleepPillAt = null;
  return true;
}
// Nur den Timer beenden – eine abgehakte Tablette bleibt, bis sie ihrer Nacht zugeordnet ist
function clearSleepTimer() {
  state.meta.sleepStart = null;
}
// Beim Start, regelmäßig und beim Zurückkommen: zu lange Timer beenden, Tabletten vergangener Nächte eintragen
function settleSleep() {
  const m = state.meta;
  let changed = false;
  if (m.sleepStart && Date.now() - m.sleepStart > 20 * 3600e3) {
    m.sleepStart = null;
    changed = true;
    setTimeout(() => toast('Der Schlaf-Timer lief über 20 Stunden und wurde beendet – bitte die Nacht beim Tracken eintragen'), 300);
  }
  if (m.sleepPill && !m.sleepStart && nightOf(m.sleepPillAt || Date.now()) !== tr.n) { // nicht am offenen Entwurf vorbei schreiben
    const n = nightOf(m.sleepPillAt || Date.now());
    const now = new Date();
    const t = C.todayNum(now);
    if (t > n || (t === n && now.getHours() >= 4)) changed = flushPill() || changed;
  }
  if (changed) {
    save();
    A = C.analyze(state, today);
  }
  return changed;
}
async function stopSleep() {
  const m = state.meta;
  const begun = m.sleepStart;
  if (!begun) return;
  const end = Date.now();
  const mins = clockMins(begun, end);
  if (mins < 30) {
    if (!await confirmSheet('Timer beenden?', 'Das waren weniger als 30 Minuten. Die Schlafdauer wird nicht gespeichert.', 'Timer beenden')) return;
    clearSleepTimer();
    commit();
    return;
  }
  if (mins > 20 * 60) {
    clearSleepTimer();
    flushPill();
    commit();
    toast('Der Timer lief über 20 Stunden, bitte den Schlaf beim Tracken eintragen');
    return;
  }
  const wakeDay = C.todayNum(new Date(end));
  let replace = true;
  const had = entry(wakeDay);
  if (had.sleep || had.bed !== null) {
    const v = await ask({ title: 'Schlaf ist schon eingetragen', text: `Für heute steht dort ${had.sleep ? fmtSleep(had.sleep) : 'eine Uhrzeit'}. Der Timer hat ${fmtSleep(mins)} gemessen.`, buttons: [['timer', 'Timer-Messung übernehmen', 'primary'], ['keep', 'Vorhandenen Eintrag behalten', '']] });
    if (!v) return; // Timer läuft weiter
    replace = v === 'timer';
  }
  const e = entry(wakeDay);
  if (replace) {
    e.bed = nowMin(new Date(begun));
    e.wake = nowMin(new Date(end));
    e.sleep = mins; // tatsächlich vergangene Zeit – stimmt auch in der Nacht der Zeitumstellung
  }
  if (m.sleepPill) addPill(e, m.sleepPillAt || begun);
  m.sleepPill = false;
  m.sleepPillAt = null;
  putEntry(wakeDay, e);
  clearSleepTimer();
  commit();
  if (!replace) toast(e.pill ? 'Vorhandener Schlaf bleibt, Tablette ist eingetragen' : 'Vorhandener Schlaf bleibt');
  else if (mins > 12 * 60) {
    toast('Über 12 Stunden, bitte prüfen, wann du wirklich aufgewacht bist');
    openTracker(wakeDay);
    jumpNow('sleep');
  } else toast(`Guten Morgen! ${fmtSleep(mins)} geschlafen`);
}
const jumpNow = id => { const sec = $(`#tr-body [data-sec="${id}"]`); if (sec) sec.scrollIntoView({ block: 'start' }); };

// Ein Tipp auf der Tageskarte: sofort eintragen oder wieder herausnehmen
function quickFlow(n, id) {
  const e = entry(n);
  const cur = C.isPeriodDay(e) ? e.tags.period[0] : null;
  const label = OPT.period[id].label;
  if (cur === id) delete e.tags.period;
  else choose(e.tags, 'period', id);
  if (change([n], () => putEntry(n, e), cur === id ? 'Periode für diesen Tag entfernt' : `Periode eingetragen: ${label}`)) pop($(`main [data-flow="${id}"][data-n="${n}"].on`));
}
function quickTag(n, cat, id) {
  const e = entry(n);
  if (cat === 'custom') { const i = e.custom.indexOf(id); if (i >= 0) e.custom.splice(i, 1); else e.custom.push(id); } else toggle(e.tags, cat, id);
  const lost = CAT[cat] && CAT[cat].clears === 'period' && C.isPeriodDay(state.days[C.toIso(n)]);
  const had = state.days[C.toIso(n)];
  const gone = cat !== 'custom' && had ? (had.tags[cat] || []).filter(x => x !== id && !(e.tags[cat] || []).includes(x)).length : 0;
  const msg = lost ? 'Periode durch Schmierblutung ersetzt' : gone ? `${tagInfo(cat, id).label} eingetragen, ${plural(gone, 'Eintrag', 'Einträge')} ersetzt` : null;
  if (change([n], () => putEntry(n, e), msg)) pop($(cat === 'custom' ? `main [data-qtag="${CSS.escape(id)}"].on` : `main [data-q="${cat}:${id}"].on`));
}
function goMonth(n) { ui.calView = 'month'; ui.y = yearOf(n); ui.m = monthOf(n); }

const ACTIONS = {
  'start-mark'() {
    ui.mark = true;
    goMonth(today);
    switchTab('cal');
  },
  'start-len'(el) { start.len = Math.min(10, Math.max(1, start.len + Number(el.dataset.d))); $('#start-len').textContent = start.len; },
  'start-go'() {
    const iso = $('#start-date').value;
    if (!C.isValidIso(iso)) { toast('Wähl zuerst den Tag, an dem deine letzte Periode begonnen hat'); $('#start-date').focus(); return; }
    const from = C.toNum(iso);
    if (from > today) { toast('Der Tag liegt in der Zukunft'); return; }
    const ns = Array.from({ length: start.len }, (_, i) => from + i).filter(n => n <= today);
    if (start.len >= 2) state.settings.periodLength = start.len;
    wheel.bloom = true;
    change(ns, () => setPeriodDays(ns, true), 'Eingetragen, deine Vorhersage steht');
    window.scrollTo(0, 0);
  },
  'go-backup'() { switchTab('settings', 'backup'); },
  'period-since'(el) {
    const d = Number(el.dataset.d);
    const ns = Array.from({ length: d + 1 }, (_, i) => today - d + i);
    ui.wheelDay = null;
    change(ns, () => setPeriodDays(ns, true), `Periode ${['seit heute', 'seit gestern', 'seit vorgestern'][d]} eingetragen`);
  },
  'track-today'() { openTracker(today); },
  'cal-prev'() { shiftMonth(-1); },
  'cal-next'() { shiftMonth(1); },
  'cal-today'() {
    const pos = () => (ui.calView === 'year' ? ui.y * 12 : ui.y * 12 + ui.m);
    const before = pos();
    ui.y = yearOf(today);
    ui.m = monthOf(today);
    ui.calSel = null;
    renderCal();
    renderTop();
    slideCal(pos() - before);
  },
  'cal-year-view'() { ui.calView = 'year'; render(); window.scrollTo(0, 0); fadeIn($('#view-cal')); },
  'cal-month-view'() { ui.calView = 'month'; render(); fadeIn($('#view-cal')); },
  'cal-open-month'(el) { ui.m = Number(el.dataset.m); ui.calView = 'month'; render(); window.scrollTo(0, 0); fadeIn($('#view-cal')); },
  'cal-goto'(el) { const n = Number(el.dataset.n); goMonth(n); ui.calSel = n; ui.mark = false; switchTab('cal'); },
  'cycles-all'() { ui.allCycles = !ui.allCycles; renderStats(); },
  'mark'() { ui.mark = !ui.mark; renderCal(); window.scrollTo(0, 0); },
  'lens'(el) {
    const { cat, id } = el.dataset;
    const x = $('.lens-row').scrollLeft;
    ui.lens = ui.lens && ui.lens.cat === cat && ui.lens.id === id ? null : { cat, id };
    renderCal();
    $('.lens-row').scrollLeft = x;
  },
  'pat-cat'(el) {
    const x = $('#view-stats .lens-row').scrollLeft;
    ui.patCat = el.dataset.cat || null;
    renderStats();
    $('#view-stats .lens-row').scrollLeft = x;
  },
  'search-open'() { openSheet('Einträge durchsuchen', searchSheet, 'tall'); $('#entry-search').focus(); $('#entry-search').select(); }, // letzte Suche bleibt stehen, Tippen ersetzt sie
  'sheet-close'() { closeSheet(); },
  'report-open'() { openSheet('Bericht für den Arzttermin', reportSheet); },
  'report-months'(el) { report.months = Number(el.dataset.m); redrawSheet(); },
  'report-go'() { makeReport().catch(() => toast('Der Bericht ließ sich nicht erstellen')); },
  'tr-close'() { closeTracker(); },
  'tr-undo'() { undoDay(); },
  'tr-customize'() { openSheet('Kategorien anpassen', () => `<p class="muted">Ausgeblendetes taucht beim Tracken nicht mehr auf. Gespeicherte Einträge bleiben erhalten.</p>${catList()}`); },
  'cat-move'(el) { moveCat(el.dataset.id, Number(el.dataset.d)); },
  'wk-prev'() { trGoto(tr.n - 7); },
  'wk-next'() { trGoto(tr.n + 7); },
  'tag-new'() {
    tr.addingTag = true;
    rerenderSection('custom');
    const inp = $('#tag-input');
    if (inp) inp.focus();
  },
  'tag-add'() { addCustomTag(); },
  'copy-prev'() {
    const n = copyTags(tr.draft, state.days[C.toIso(tr.n - 1)], state.settings.hiddenCats);
    if (!n) return;
    markDirty();
    renderTrBody();
    toast(`${plural(n, 'Eintrag', 'Einträge')} übernommen`);
  },
  'open-day'(el) { openTracker(Number(el.dataset.n)); },
  'wheel-goto'(el) { setWheelDay(Number(el.dataset.n), true); window.scrollTo({ top: 0, behavior: motionOk() ? 'smooth' : 'auto' }); },
  'wheel-center'() { if (wheelSel() === today) openTracker(today); else setWheelDay(today, true); },
  'year-prev'() { const ys = reviewYears(); const i = ys.indexOf(ui.reviewYear); if (i > 0) { ui.reviewYear = ys[i - 1]; renderStats(); } },
  'year-next'() { const ys = reviewYears(); const i = ys.indexOf(ui.reviewYear); if (i >= 0 && i < ys.length - 1) { ui.reviewYear = ys[i + 1]; renderStats(); } },
  'pill-toggle'() {
    // aus und wieder an: Uhrzeit und getippter Name kommen zurück
    if (tr.draft.pill) { tr.pill = tr.draft.pill; tr.draft.pill = null; } else tr.draft.pill = tr.pill || { at: null, name: state.settings.pillName };
    markDirty();
    rerenderSection('sleep');
  },
  'stats-tab'(el) {
    if (ui.statsTab === el.dataset.v) return;
    ui.statsTab = el.dataset.v;
    renderStats();
    slideThumbs();
    const b = $(`#view-stats [data-act="stats-tab"][data-v="${ui.statsTab}"]`);
    if (b) b.focus({ preventScroll: true });
  },
  'page'(el) { switchTab('settings', el.dataset.page); },
  'page-back'() { switchTab('settings'); },
  'mode'(el) { state.settings.mode = el.dataset.v; save(); applyTheme(true); renderSettings(); slideThumbs(); },
  'news-ok'() { state.meta.seenVersion = APP_VERSION; save(); renderHome(); },
  'news-all'() { state.meta.seenVersion = APP_VERSION; save(); switchTab('settings', 'news'); },
  'guide-open'() { openGuide(); },
  'guide-later'() { state.meta.guideSeen = true; save(); renderHome(); toast('Du findest sie unter „Mehr“, Kurzanleitung'); },
  'guide-close'() { closeGuide(); },
  'guide-prev'() { guideGo(guide.i - 1); },
  'guide-next'() { if (guide.i === GUIDE.length - 1) closeGuide(); else guideGo(guide.i + 1); },
  'guide-goto'(el) { guideGo(Number(el.dataset.i)); },
  'backup-later'() { state.meta.backupLater = new Date().toISOString(); save(); renderHome(); toast('Erinnerung kommt in einer Woche wieder'); },
  'track-sleep'() { openTracker(today); jumpNow('sleep'); },
  'sleep-start'() {
    settleSleep();
    ui.forceSleep = 0;
    state.meta.sleepStart = Date.now();
    if (state.meta.sleepPill && !state.meta.sleepPillAt) state.meta.sleepPillAt = Date.now();
    commit();
    toast('Gute Nacht! Morgens auf „Aufgewacht“ tippen.');
  },
  async 'sleep-cancel'() {
    if (!await confirmSheet('Schlaf-Timer abbrechen?', 'Die Schlafdauer wird nicht gespeichert.', 'Timer abbrechen', 'danger')) return;
    clearSleepTimer();
    commit();
  },
  'sleep-stop'() { stopSleep(); },
  'wheel-prev'() { setWheelDay(wheelSel() - 1, true); },
  'wheel-next'() { setWheelDay(wheelSel() + 1, true); },
  'open-patterns'() { ui.statsTab = 'patterns'; switchTab('stats'); },
  'check-update'() {
    toast('Suche nach Updates …');
    const done = () => setTimeout(() => location.reload(), 600);
    if (swReg) swReg.update().then(done, done);
    else done();
  },
  'export'() { exportBackup(); },
  'import'() { $('#import-file').click(); },
  'wipe'() { wipe(); },
  'clue-import'() { $('#clue-file').click(); },
  'ics-export'() { exportIcs(false); },
  'ics-export-next'() { exportIcs(true); },
  'undo-import'() { undoImport(); },
};

document.addEventListener('click', ev => {
  const el = ev.target.closest('button, [data-act]');
  if (!el || el.disabled) return;
  checkNewDay();
  const d = el.dataset;
  if (d.ask !== undefined) return endAsk(d.ask);
  if (el.id === 'toast-btn') return runToast();
  if (d.tab) return switchTab(d.tab);
  if (d.day) {
    const n = Number(d.day);
    if (!ui.mark) return selectDay(n);
    // Markieren läuft über paint (Finger/Maus). Hier nur Tastatur und Vorlesehilfen, die nur einen Klick schicken.
    if (Date.now() - paint.done > 500 && n <= today) applyPaint([n], !C.isPeriodDay(state.days[C.toIso(n)]));
    return;
  }
  if (d.wk) return trGoto(Number(d.wk));
  if (d.jump) return jumpTo(d.jump);
  if (d.chip) { const [cat, id] = d.chip.split(':'); return toggleChip(cat, id); }
  if (d.ctag !== undefined) return toggleCustomTag(d.ctag);
  if (d.flow) return quickFlow(Number(d.n), d.flow);
  if (d.q) { const [cat, id] = d.q.split(':'); return quickTag(Number(d.n), cat, id); }
  if (d.qtag !== undefined) return quickTag(Number(d.n), 'custom', d.qtag);
  if (d.info) {
    if (tr.info.has(d.info)) tr.info.delete(d.info); else tr.info.add(d.info);
    rerenderSection(d.info);
    const b = $(`#tr-body [data-info="${d.info}"]`);
    if (b) b.focus({ preventScroll: true });
    return;
  }
  if (d.step) return stepSetting(el.closest('.stepper').dataset.key, Number(d.step));
  if (d.delTag !== undefined) return deleteCustomTag(d.delTag);
  if (d.act && ACTIONS[d.act]) ACTIONS[d.act](el);
});
// Diagramme: Antippen oder Darüberfahren zeigt den genauen Wert in der Zeile über dem Diagramm
function showTip(ev) {
  const el = ev.target.closest && ev.target.closest('[data-tip]');
  if (!el) return;
  const card = el.closest('.card');
  const out = card && card.querySelector('.readout');
  if (!out) return;
  out.innerHTML = el.dataset.tip;
  for (const x of card.querySelectorAll('.tipped')) x.classList.remove('tipped');
  el.classList.add('tipped');
}
document.addEventListener('pointerdown', showTip);
document.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') showTip(ev); });

// Dialoge: Tipp auf den Hintergrund oder Escape schließt sie
$('#ask').addEventListener('close', () => { if (!$('#ask').open) endAsk(null); }); // „close“ kommt verspätet: eine schon gestellte nächste Frage nicht abbrechen
$('#sheet').addEventListener('close', () => { sheetDraw = null; $('#sheet-body').innerHTML = ''; });
for (const dlg of $$('dialog')) dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });

document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'tr-search') { tr.q = t.value; renderTrBody(); return; }
  if (t.id === 'entry-search') { ui.searchQ = t.value; $('#search-results').innerHTML = searchResultsHtml(); return; }
  if (t.id === 'start-date') { start.date = t.value; return; }
  if (!tr.draft) return;
  if (t.id === 'note') {
    tr.draft.note = t.value.slice(0, NOTE_MAX);
    $('#note-count').textContent = tr.draft.note.length;
    markDirty();
  } else if (t.id === 'sl-h' || t.id === 'sl-m') {
    // wie eine Digitaluhr: immer die letzten zwei Ziffern, so kann man in ein volles Feld weitertippen
    t.value = t.value.replace(/\D/g, '').slice(-2);
    readSleep();
  } else if (t.id === 'sl-bed' || t.id === 'sl-wake') {
    readSleepTimes();
  } else if (t.id === 'pill-at' && tr.draft.pill) {
    tr.draft.pill.at = S.parseTime(t.value);
    markDirty();
  } else if (t.id === 'pill-name' && tr.draft.pill) {
    tr.draft.pill.name = t.value.slice(0, PILL_MAX);
    markDirty();
  } else if (t.id === 'wt') {
    t.value = t.value.replace(/[^\d.,]/g, '');
    readWeight(false);
  }
});

document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.setting) {
    // nicht alles neu zeichnen: der Schalter soll sichtbar umlegen
    state.settings[t.dataset.setting] = t.checked;
    save();
    applyZoomLock();
    applyTheme();
  } else if (t.dataset.report) {
    if (t.dataset.report === 'name') report.name = t.checked;
    else report.parts[t.dataset.report] = t.checked;
  } else if (t.dataset.push) {
    const k = t.dataset.push;
    if (k === 'on') { if (t.checked) turnPushOn(); else turnPushOff(); } // nicht warten: die Erlaubnis-Abfrage muss im Tipp starten
    else { state.settings.push[k] = t.checked; save(); redrawSettings(); }
  } else if (t.id === 'push-track-time' || t.id === 'push-bed-time') {
    const v = S.parseTime(t.value);
    // nicht neu zeichnen: iOS meldet jede Drehung am Uhrzeit-Rad, ein Neuzeichnen würde es sofort schließen
    if (v !== null) { state.settings.push[t.id === 'push-track-time' ? 'trackTime' : 'bedTime'] = v; save(); const pn = $('#push-next'); if (pn) pn.textContent = pushNextText(); }
  } else if (t.dataset.show) {
    // nicht alles neu zeichnen: der Schalter soll sichtbar umlegen
    state.settings.show[t.dataset.show] = t.checked;
    save();
  } else if (t.name === 'theme' && THEME[t.value]) {
    // nicht alles neu zeichnen: die Farben gleiten über, die Auswahl bleibt, wo sie ist
    state.settings.theme = t.value;
    save();
    applyTheme(true);
    const nm = $('#theme-name');
    if (nm) nm.textContent = THEME[t.value][1];
  } else if (t.dataset.catToggle) {
    const id = t.dataset.catToggle;
    const hidden = new Set(state.settings.hiddenCats);
    if (t.checked) hidden.delete(id); else hidden.add(id);
    state.settings.hiddenCats = [...hidden];
    save();
    if (tr.n !== null) renderTrBody();
  } else if (t.id === 'name-input') {
    // nicht alles neu zeichnen: sonst geht ein gleichzeitiger Tipp auf einen Knopf verloren
    const name = t.value.trim().slice(0, 30);
    state.settings.name = name;
    save();
    if (ui.tab === 'home') $('#title').textContent = homeTitle();
    const h = $('.welcome h2');
    if (h) h.textContent = `Willkommen${name ? `, ${name}` : ''}!`;
  } else if (t.id === 'sleep-pill') {
    state.meta.sleepPill = t.checked;
    state.meta.sleepPillAt = t.checked ? Date.now() : null;
    save();
  } else if (t.id === 'pillname-setting') {
    state.settings.pillName = t.value.trim().slice(0, PILL_MAX);
    save();
  } else if (t.dataset.remind) {
    state.settings.remind[t.dataset.remind] = t.checked;
    save();
    if (tr.n === null && ui.tab === 'settings') renderSettings();
  } else if (t.id === 'remind-pill-time' || t.id === 'remind-track-time') {
    const v = S.parseTime(t.value);
    if (v !== null) { state.settings.remind[t.id === 'remind-pill-time' ? 'pillTime' : 'trackTime'] = v; save(); }
  } else if (t.id === 'clue-file') {
    const f = t.files && t.files[0];
    t.value = '';
    if (f) importClue(f);
  } else if (t.id === 'import-file') {
    const f = t.files && t.files[0];
    t.value = '';
    if (f) importBackup(f);
  } else if ((t.id === 'sl-h' || t.id === 'sl-m') && tr.draft) {
    // nur das verlassene Feld aufhübschen, das andere nicht anfassen
    const max = t.id === 'sl-h' ? 24 : 59;
    if (t.value !== '') t.value = String(Math.min(max, parseInt(t.value, 10) || 0)).padStart(2, '0');
    if (parseInt($('#sl-h').value, 10) >= 24 && $('#sl-m').value) $('#sl-m').value = '00'; // max. 24:00
  } else if (t.id === 'wt' && tr.draft) {
    readWeight(true);
  }
});

// Zahlenfelder beim Antippen komplett markieren, damit Tippen den alten Wert ersetzt
document.addEventListener('focusin', ev => {
  const t = ev.target;
  if (t.classList && t.classList.contains('big-num')) setTimeout(() => { try { t.setSelectionRange(0, t.value.length); } catch { /* egal */ } }, 0);
});

// Tagesrad drehen: Winkeländerung am Ring = Tage (eine Umdrehung = ein Zyklus). Die Mitte dreht nicht,
// dort lässt sich die Seite ganz normal scrollen.
function wheelAngle(ev, el) {
  const r = el.getBoundingClientRect();
  const dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
  return { ang: Math.atan2(dy, dx), dist: Math.hypot(dx, dy) / (r.width / 2) };
}
document.addEventListener('pointerdown', ev => {
  if (startPaint(ev)) return;
  const el = ev.target.closest && ev.target.closest('#wheel');
  if (!el || !wheel.cyc || wheel.dragging) return; // ein zweiter Finger dreht nicht mit
  const { ang, dist } = wheelAngle(ev, el);
  if (dist < 0.5 || dist > 1.08) return;
  Object.assign(wheel, { dragging: true, id: ev.pointerId, lastAng: ang, startAng: ang, acc: 0, moved: 0, el });
  try { el.setPointerCapture(ev.pointerId); } catch { /* egal */ }
  ev.preventDefault();
});
document.addEventListener('pointermove', ev => {
  if (paint.on) return movePaint(ev);
  if (!wheel.dragging || ev.pointerId !== wheel.id) return;
  const { ang } = wheelAngle(ev, wheel.el);
  let d = ang - wheel.lastAng;
  if (d > Math.PI) d -= 2 * Math.PI;
  else if (d < -Math.PI) d += 2 * Math.PI;
  wheel.lastAng = ang;
  wheel.moved += Math.abs(d);
  wheel.acc += (d / (2 * Math.PI)) * wheel.cyc.len;
  // ab einem halben Tag gilt der nächste Tag als gewählt; der Rest bleibt als stufenloser Versatz
  const steps = Math.round(wheel.acc);
  if (steps) {
    const want = wheelSel() + steps;
    wheel.acc -= steps;
    setWheelDay(want);
    if (wheelSel() !== want) wheel.acc = 0; // am Anfang/Ende der Daten: nicht weiterdrehen
  }
  followFinger();
});
document.addEventListener('pointerup', ev => {
  if (paint.on) return endPaint(ev, true);
  if (!wheel.dragging || ev.pointerId !== wheel.id) return;
  wheel.dragging = false;
  if (wheel.moved < 0.08) {
    // kurzer Tipp auf den Ring: zu diesem Tag gleiten
    wheel.acc = 0;
    const frac = ((wheel.startAng + Math.PI / 2) / (2 * Math.PI) + 1) % 1;
    setWheelDay(wheel.cyc.start + Math.min(wheel.cyc.len - 1, Math.floor(frac * wheel.cyc.len)), true);
  } else snapWheel();
});
document.addEventListener('pointercancel', ev => {
  if (paint.on) return endPaint(ev, false);
  if (!wheel.dragging || ev.pointerId !== wheel.id) return;
  wheel.dragging = false;
  snapWheel();
});

// Markieren im Kalender: Finger aufsetzen, über die Tage ziehen, loslassen
const dayAt = ev => { const el = document.elementFromPoint(ev.clientX, ev.clientY); const b = el && el.closest('#view-cal .day[data-day]'); return b ? Number(b.dataset.day) : null; };
function startPaint(ev) {
  if (!ui.mark || ui.tab !== 'cal' || paint.on || ev.button > 0) return false;
  const b = ev.target.closest && ev.target.closest('#view-cal .day[data-day]');
  if (!b) return false;
  const n = Number(b.dataset.day);
  if (n > today) { toast('In der Zukunft gibt es nur die Vorhersage'); return true; }
  Object.assign(paint, { on: true, id: ev.pointerId, from: n, to: n, add: !C.isPeriodDay(state.days[C.toIso(n)]) });
  paintShow();
  return true;
}
function movePaint(ev) {
  if (ev.pointerId !== paint.id) return;
  const n = dayAt(ev);
  if (n === null) return;
  const to = Math.min(today, n);
  if (to !== paint.to) { paint.to = to; paintShow(); }
}
function endPaint(ev, ok) {
  if (ev.pointerId !== paint.id) return;
  paint.on = false;
  paint.done = Date.now(); // der Klick, der jetzt noch folgt, gehört schon dazu
  const ns = paintRange();
  paintShow();
  if (ok) applyPaint(ns, paint.add);
}

// Auf- und Zuklappen: Inhalt blendet beim Antippen ein
document.addEventListener('click', ev => {
  const sum = ev.target.closest && ev.target.closest('details > summary');
  if (sum && !sum.parentElement.open) replay(sum.parentElement, 'opening', 400);
}, true);

document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.id === 'tag-input') { ev.preventDefault(); addCustomTag(); }
  if (ev.target.id === 'wheel') {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 }[ev.key];
    if (by || ev.key === 'Home') { ev.preventDefault(); setWheelDay(ev.key === 'Home' ? today : wheelSel() + by, true); }
  }
  if (!$('#guide').hidden) {
    if (ev.key === 'Escape') closeGuide();
    else if (ev.key === 'ArrowRight') guideGo(guide.i + 1);
    else if (ev.key === 'ArrowLeft') guideGo(guide.i - 1);
    return;
  }
  if (ev.key === 'Escape' && tr.n !== null && !$('dialog[open]')) closeTracker();
});

// Wischen: Monat im Kalender (nur auf dem Monatsblatt, nicht beim Markieren), Woche im Tracking
function onSwipe(el, fn, within = null) {
  let x = 0, y = 0, ok = false;
  el.addEventListener('touchstart', e => { const p = e.changedTouches[0]; x = p.clientX; y = p.clientY; ok = e.touches.length === 1 && (!within || !!e.target.closest(within)); }, { passive: true });
  el.addEventListener('touchend', e => {
    const p = e.changedTouches[0];
    const dx = p.clientX - x, dy = p.clientY - y;
    if (ok && Math.abs(dx) > 60 && Math.abs(dy) < 45) fn(dx < 0 ? 1 : -1);
  }, { passive: true });
}
onSwipe($('#view-cal'), dir => { if (!ui.mark) shiftMonth(dir); }, '.cal-card');
onSwipe($('#tr-week'), dir => { if (tr.n !== null) trGoto(tr.n + 7 * dir); });
onSwipe($('#guide-body'), dir => guideGo(guide.i + dir));
dragTabs(tab => switchTab(tab));
// Im Tracker läuft der Inhalt unter der gläsernen Kopfzeile durch: ihre Höhe bestimmt, wo er anfängt
if ('ResizeObserver' in window) new ResizeObserver(([x]) => { const h = x.target.offsetHeight; if (h) $('#tracker').style.setProperty('--trh', `${h}px`); }).observe($('.tr-top'));

// Kopfzeile bekommt erst beim Scrollen einen Hintergrund
const onScroll = () => document.documentElement.classList.toggle('scrolled', window.scrollY > 6);
addEventListener('scroll', onScroll, { passive: true });

// App geht in den Hintergrund (iOS kann sie dann jederzeit beenden): offene Änderungen sofort sichern.
// Beim Zurückkommen: neuer Tag? Update da?
let swReg = null;
let pendingReload = false; // Update kam während des Trackens
let reloading = false;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (tr.n !== null) flushDraft();
  } else {
    checkNewDay();
    const settled = settleSleep(); // vor dem Tageswechsel, damit der neue Tag die Tablette der Nacht schon zeigt
    // Tracker stand noch auf dem gestrigen „Heute“: am neuen Morgen auf heute wechseln, sonst landet alles auf dem Vortag
    if (tr.n !== null && tr.wasToday && tr.n < today && new Date().getHours() >= 4 && !$('dialog[open]')) trGoto(today);
    if (pendingReload && tr.n === null && !reloading) { reloading = true; location.reload(); return; }
    if (settled && tr.n === null) render();
    schedulePushSync();
    watchNotice();
    if (swReg) swReg.update().catch(() => {});
  }
});
addEventListener('pagehide', () => { if (tr.n !== null) flushDraft(); });
// In einem zweiten Fenster geändert (nur im Browser möglich): dessen Stand übernehmen statt ihn zu überschreiben
addEventListener('storage', ev => {
  if (ev.key !== KEY || !ev.newValue) return;
  state = load();
  if (toastRun) hideToast(); // „Rückgängig“ würde die Änderung von dort mit verwerfen
  applyTheme();
  // Noch nicht Gespeichertes steht im Entwurf und bleibt. Der offene Tag wird nur neu geladen, wenn er sich dort geändert hat.
  const reload = tr.n !== null && !tr.dirty && !sameEntry(entry(tr.n), tr.draft);
  if (reload) loadDay(tr.n);
  else if (tr.n !== null) tr.base.pillName = state.settings.pillName;
  refresh();
  if (reload) renderTracker();
  else if (tr.n !== null) rerenderQuick(); // „Wie gestern“
});
function tick() {
  checkNewDay();
  const settled = settleSleep();
  if (tr.n !== null || ui.tab !== 'home') return;
  if (settled) renderHome();
  $('#title').textContent = homeTitle();
  const el = $('#sleep-elapsed');
  if (el && state.meta.sleepStart) el.textContent = fmtSleep(sleepElapsed());
  const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (sleepMode() !== lastSleepMode && !typing && !wheel.dragging) renderHome();
}
setInterval(tick, 30000);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
// Kurze Meldung, auf Wunsch mit einem Knopf (z. B. „Rückgängig“). Längere Texte bleiben länger stehen.
let toastTimer = null;
let toastRun = null;
function toast(msg, { action = '', run = null } = {}) {
  const t = $('#toast');
  const host = $('#ask').open ? $('#ask') : $('#sheet').open ? $('#sheet') : document.body; // über einem offenen Blatt sichtbar bleiben
  if (t.parentElement !== host) host.appendChild(t);
  $('#toast-text').textContent = msg;
  $('#toast-btn').textContent = action;
  $('#toast-btn').hidden = !action;
  toastRun = run;
  t.classList.toggle('has-btn', !!action);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 6000 : Math.max(2600, msg.length * 65));
}
function hideToast() { clearTimeout(toastTimer); $('#toast').classList.remove('show'); toastRun = null; }
function runToast() { const run = toastRun; hideToast(); if (run) run(); }

// --- Zoom-Sperre: Seitenkopf (viewport), CSS (touch-action) und Safaris eigene Zoom-Gesten ----------
const VIEWPORT_LOCKED = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
const VIEWPORT_FREE = 'width=device-width, initial-scale=1, viewport-fit=cover';
function applyZoomLock() {
  const lock = state.settings.zoomLock !== false;
  document.documentElement.classList.toggle('nozoom', lock);
  const vp = document.querySelector('meta[name="viewport"]');
  if (vp) vp.setAttribute('content', lock ? VIEWPORT_LOCKED : VIEWPORT_FREE);
}
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, ev => { if (state.settings.zoomLock !== false) ev.preventDefault(); }, { passive: false });
}
// Doppeltippen zum Zoomen auch auf älteren iOS-Versionen abfangen (zwei Tipps kurz hintereinander)
let lastTouchEnd = 0;
document.addEventListener('touchend', ev => {
  if (state.settings.zoomLock === false) return;
  const now = Date.now();
  if (now - lastTouchEnd < 300 && ev.cancelable && !ev.target.closest('input, textarea, select, button, label, [data-act], #wheel')) ev.preventDefault();
  lastTouchEnd = now;
}, { passive: false });
applyZoomLock();

settleSleep();
if (needsSave && storageOk) save();
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // Welcher Service Worker hat diese Seite ausgeliefert? Neu laden nur, wenn danach ein ANDERER aktiv wird
  // (nicht bei der Erstinstallation) – und nie mitten im Tracken: dann beim Schließen des Trackers.
  let current = navigator.serviceWorker.controller;
  const onActivated = w => {
    if (!w || w === current) return;
    if (!current) { current = w; return; } // Erstinstallation: nichts neu laden
    current = w;
    if (reloading) return;
    if (tr.n !== null) { pendingReload = true; toast('Update geladen – wird nach dem Tracken aktiv'); return; }
    reloading = true;
    location.reload();
  };
  const applyUpdate = () => onActivated(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', applyUpdate);
  navigator.serviceWorker.register('./sw.js')
    .then(reg => {
      swReg = reg;
      // zusätzlich über den Zustand des neuen Service Workers – iOS meldet controllerchange nicht immer zuverlässig
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'activated') onActivated(nw); });
      });
      syncPush().catch(() => { /* später erneut */ });
      return reg.update();
    })
    .catch(() => { /* offline-Cache ist nur Komfort */ });
}
// Tipp auf eine Mitteilung „Tag tracken?“ öffnet gleich das Tracking
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', ev => {
    if (ev.data && ev.data.zyklus) checkNotice();
  });
}
if (location.search) history.replaceState(null, '', location.pathname);
watchNotice();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// nur für automatische Tests
window.__zyklus = {
  get state() { return state; }, get analysis() { return A; }, get wheelDay() { return wheelSel(); },
  get wheelAngle() { return wheel.angle; }, get wheelCycle() { return wheel.cyc && { start: wheel.cyc.start, len: wheel.cyc.len }; },
};
