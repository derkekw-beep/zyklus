// Kleiner PDF-Schreiber ohne Fremdcode: Text (Helvetica), Linien und Flächen auf A4-Seiten.
// Reicht für den Bericht zum Arzttermin – die Datei entsteht komplett auf dem Gerät. Ohne DOM, in Node testbar.
// Koordinaten in Punkt (1/72 Zoll), Ursprung oben links.

export const A4 = { w: 595, h: 842 };

// Breiten der Zeichen 32–126 in 1/1000 der Schriftgröße (Helvetica / Helvetica-Bold)
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
// Zeichen außerhalb von Latin-1, die der Zeichensatz der PDF-Schrift (WinAnsi) trotzdem kennt
const ANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e };
const EXTRA = { 'ß': [611, 611], '–': [556, 556], '—': [1000, 1000], '…': [1000, 1000], '„': [333, 500], '“': [333, 500], '”': [333, 500], '‚': [222, 278], '‘': [222, 278], '’': [222, 278], '•': [350, 350], '·': [278, 278], '±': [584, 584], '×': [584, 584], 'Ø': [778, 778], '€': [556, 556], '‰': [1000, 1000], '™': [1000, 1000], '‹': [333, 333], '›': [333, 333] };

// Die Schrift kennt nur westeuropäische Zeichen. Andere Buchstaben werden zum Grundbuchstaben („ğ“ zu „g“), Vergleiche
// ausgeschrieben, alles Übrige zu „?“, damit in einer Notiz nichts unbemerkt fehlt. Nur Emojis und Steuerzeichen fallen weg.
const SWAP = { 'ẞ': 'SS', '\u2010': '-', '\u2212': '-', '\u2044': '/', '′': "'", '″': '"', '↑': '(hoch)', '↓': '(tief)', 'ı': 'i', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', '≥': '>=', '≤': '<=', '≈': '~', '≠': '!=', '→': '->', '←': '<-', '✓': 'x', '✔': 'x' };
const known = ch => { const c = ch.codePointAt(0); return (c >= 32 && c <= 126) || (c >= 0xa1 && c <= 0xff) || !!ANSI[ch]; };
export function pdfText(s) {
  let out = '';
  for (const ch of String(s).normalize('NFC').replace(/\u00ad/g, '').replace(/[\p{Z}\t\n]/gu, ' ')) {
    if (known(ch)) { out += ch; continue; }
    const plain = SWAP[ch] || [...ch.normalize('NFKD')].map(c => (known(c) ? c : SWAP[c] || '')).join('');
    out += plain || (/[\p{Extended_Pictographic}\p{Emoji_Component}\p{C}\p{M}]/u.test(ch) ? '' : '?');
  }
  return out;
}
function charWidth(ch, bold) {
  const c = ch.charCodeAt(0);
  if (c >= 32 && c <= 126) return (bold ? WB : W)[c - 32];
  if (EXTRA[ch]) return EXTRA[ch][bold ? 1 : 0];
  const base = ch.normalize('NFD').charCodeAt(0); // ä ist so breit wie a
  return base >= 32 && base <= 126 ? (bold ? WB : W)[base - 32] : 556;
}
export function textWidth(s, size, bold = false) {
  let w = 0;
  for (const ch of pdfText(s)) w += charWidth(ch, bold);
  return (w * size) / 1000;
}
// Text auf eine Breite umbrechen; überlange Wörter werden getrennt
export function wrap(s, size, max, bold = false) {
  const lines = [];
  for (const para of String(s).split(/\r?\n/)) {
    let line = '';
    for (let word of pdfText(para).split(/ +/)) {
      while (textWidth(word, size, bold) > max) {
        let i = word.length - 1;
        while (i > 1 && textWidth(word.slice(0, i), size, bold) > max) i--;
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, i));
        word = word.slice(i);
      }
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, bold) > max) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

const num = x => String(Math.round(x * 100) / 100);
const rgb = hex => [1, 3, 5].map(i => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
const literal = s => {
  let out = '';
  for (const ch of pdfText(s)) {
    const code = ANSI[ch] || ch.charCodeAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
    else out += code > 126 ? `\\${code.toString(8).padStart(3, '0')}` : ch;
  }
  return `(${out})`;
};

export function createPdf({ title = '' } = {}) {
  const pages = [];
  let cur = null;
  const doc = {
    get pageCount() { return pages.length; },
    addPage() { cur = []; pages.push(cur); return doc; },
    toPage(i) { cur = pages[i]; return doc; },
    // y = Grundlinie der Schrift; align: 'left' | 'right' | 'center' bezogen auf x
    text(x, y, s, { size = 10, bold = false, color = '#2a1a22', align = 'left' } = {}) {
      const w = align === 'left' ? 0 : textWidth(s, size, bold);
      const px = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
      cur.push(`BT /${bold ? 'F2' : 'F1'} ${num(size)} Tf ${rgb(color)} rg ${num(px)} ${num(A4.h - y)} Td ${literal(s)} Tj ET`);
      return doc;
    },
    rect(x, y, w, h, color) { cur.push(`${rgb(color)} rg ${num(x)} ${num(A4.h - y - h)} ${num(w)} ${num(h)} re f`); return doc; },
    line(x1, y1, x2, y2, color = '#eadfe4', width = 0.7) { cur.push(`${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(A4.h - y1)} m ${num(x2)} ${num(A4.h - y2)} l S`); return doc; },
    // fertige Datei als Bytes
    build() {
      const objs = [];
      const n = pages.length;
      objs.push('<< /Type /Catalog /Pages 2 0 R >>');
      objs.push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`);
      objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      objs.push(`<< /Title ${literal(title)} /Producer (Zyklus) >>`);
      pages.forEach((ops, i) => {
        const body = ops.join('\n');
        objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
        objs.push(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
      });
      let out = '%PDF-1.4\n';
      const at = [];
      objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      return Uint8Array.from(out, c => c.charCodeAt(0)); // nur ASCII: Umlaute stehen als \ooo im Text
    },
  };
  return doc;
}
