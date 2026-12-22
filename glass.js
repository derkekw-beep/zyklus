// Liquid Glass: die Bewegung zum Material. Das Aussehen selbst steht in style.css (Abschnitt „Glas“).
// 1) Schein unter dem Finger  2) Linse in der Tableiste, auch zum Ziehen  3) Umschalter, deren Feld hinübergleitet
// Safari kann keine echte Lichtbrechung in Webseiten (SVG-Filter im backdrop-filter), deshalb entsteht die Tiefe
// aus Unschärfe, Sättigung und Lichtkanten – das läuft auf dem iPhone flüssig.

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SPRING = 'cubic-bezier(.3, 1.4, .5, 1)';

// 1) Schein: folgt dem Punkt, an dem der Finger aufsetzt
const LIT = '.round, .btn, .tab-add, .tab-pill, .flow-btn';
let lit = null;
const place = ev => {
  const r = lit.getBoundingClientRect();
  lit.style.setProperty('--px', `${Math.round(ev.clientX - r.left)}px`);
  lit.style.setProperty('--py', `${Math.round(ev.clientY - r.top)}px`);
};
const unlit = () => { if (lit) lit.classList.remove('lit'); lit = null; };
document.addEventListener('pointerdown', ev => {
  unlit();
  lit = ev.target.closest && ev.target.closest(LIT);
  if (!lit || lit.disabled) { lit = null; return; }
  place(ev);
  lit.classList.add('lit');
}, { passive: true });
document.addEventListener('pointermove', ev => { if (lit) place(ev); }, { passive: true });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, unlit, { passive: true });

// 2) Tableiste: Die Linse gleitet zum gewählten Bereich. Man kann sie auch greifen und hinüberziehen.
const pill = document.querySelector('.tab-pill');
const lens = pill.querySelector('.tab-lens');
const tabs = [...pill.querySelectorAll('[data-tab]')];
let at = null;
export function lensTo(tab) {
  const i = Math.max(0, tabs.findIndex(b => b.dataset.tab === tab));
  const far = at === null ? 0 : Math.abs(i - at);
  at = i;
  pill.style.setProperty('--x', i);
  // unterwegs zieht sie sich in die Länge wie ein Tropfen
  if (far > 0.05 && !calm.matches && lens.animate) {
    const s = 1 + Math.min(far, 2) * 0.14;
    lens.firstElementChild.animate([{ transform: 'none' }, { transform: `scale(${s}, .88)`, offset: 0.35 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
  }
}
export function dragTabs(pick) {
  let id = null, x0 = 0, on = false, endedAt = 0;
  const pos = ev => {
    const r = pill.getBoundingClientRect();
    return Math.min(tabs.length - 1, Math.max(0, ((ev.clientX - r.left - 5) / (r.width - 10)) * tabs.length - 0.5));
  };
  const near = i => tabs.forEach((b, k) => b.classList.toggle('near', k === i));
  const end = (ev, ok) => {
    if (ev.pointerId !== id) return;
    id = null;
    if (!on) return;
    on = false;
    endedAt = Date.now();
    pill.classList.remove('drag');
    near(-1);
    const from = at;
    at = null; // kein Tropfen-Effekt: die Linse ist ja schon da
    const i = ok ? Math.round(pos(ev)) : from;
    lensTo(tabs[i].dataset.tab);
    if (i !== from) pick(tabs[i].dataset.tab);
  };
  pill.addEventListener('pointerdown', ev => { if (ev.button > 0 || id !== null) return; id = ev.pointerId; x0 = ev.clientX; });
  pill.addEventListener('pointermove', ev => {
    if (ev.pointerId !== id) return;
    if (ev.pointerType === 'mouse' && !ev.buttons) return end(ev, false); // außerhalb losgelassen
    if (!on) {
      if (Math.abs(ev.clientX - x0) < 8) return;
      on = true;
      try { pill.setPointerCapture(id); } catch { /* dann eben ohne */ }
      pill.classList.add('drag');
    }
    const p = pos(ev);
    pill.style.setProperty('--x', p.toFixed(3));
    near(Math.round(p));
  });
  pill.addEventListener('pointerup', ev => end(ev, true));
  pill.addEventListener('pointercancel', ev => end(ev, false));
  // der Klick, der auf das Ziehen folgt, ist schon erledigt
  pill.addEventListener('click', ev => { if (Date.now() - endedAt < 350) { ev.stopPropagation(); ev.preventDefault(); } }, true);
}

// 3) Umschalter werden mit der Seite neu gezeichnet. Hier steht, wo das Feld vorher war, damit es hinübergleitet.
const was = new Map();
export function slideThumbs() {
  for (const seg of document.querySelectorAll('.seg-tabs')) {
    const all = [...seg.children];
    const i = all.findIndex(b => b.classList.contains('on'));
    const key = seg.getAttribute('aria-label');
    const from = was.get(key);
    was.set(key, i);
    if (i < 0 || from === undefined || from < 0 || from === i || !all[from] || calm.matches || !all[i].offsetWidth) continue;
    const dx = all[from].offsetLeft - all[i].offsetLeft;
    try {
      all[i].animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${dx * 0.4}px) scale(1.1, .92)`, offset: 0.4 }, { transform: 'none' }], { duration: 380, easing: SPRING, pseudoElement: '::before' });
    } catch { /* ältere Browser: springt einfach um */ }
  }
}
