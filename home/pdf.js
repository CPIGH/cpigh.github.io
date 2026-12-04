// A small PDF writer for the briefing: A4 pages of text, lines and filled shapes, in the two
// fonts every PDF reader has built in (Helvetica and Helvetica-Bold), so the file needs no
// embedded fonts and the site needs no PDF library.
//
// Coordinates are points from the TOP-left of the page, as on screen; the writer flips them
// into PDF's bottom-left system. Text is written in the fonts' WinAnsi encoding, which covers
// Latin letters with accents and the common punctuation; anything else becomes "?", so
// callers should keep to plain text (no arrows or maths symbols).

export const PAGE = { w: 595.28, h: 841.89 };

// Unicode code points that WinAnsi places in 0x80-0x9F; everything else from 0x20 to 0xFF is
// the same as Latin-1.
const WIN = { 0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x2c6: 0x88, 0x2030: 0x89, 0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x2dc: 0x98, 0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f };
// Symbols WinAnsi lacks, written the way they would be typed.
const PLAIN = { "\u2212": "-", "\u2264": "<=", "\u2265": ">=", "\u2192": "->", "\u2190": "<-",
  "\u2191": "up", "\u2193": "down", "\u2248": "~", "\u00d7": "x", "\u2009": " ", "\u202f": " " };
function winAnsi(s) {
  let out = "";
  for (const ch of [...String(s).normalize("NFC")].map((c) => PLAIN[c] ?? c).join("")) {
    const c = ch.codePointAt(0);
    const b = (c >= 0x20 && c < 0x7f) || (c >= 0xa0 && c <= 0xff) ? c : WIN[c] ?? 0x3f;
    out += String.fromCharCode(b);
  }
  return out;
}
const pdfString = (s) => `(${winAnsi(s).replace(/[\\()]/g, (c) => `\\${c}`)})`;

// Text width in points. A canvas measures it in Helvetica, or Arial where Helvetica is not
// installed: the two share their widths, which is why Arial exists.
const ctx = document.createElement("canvas").getContext("2d");
export function textWidth(s, size, bold = false) {
  ctx.font = `${bold ? "bold " : ""}${size}px Helvetica, Arial, sans-serif`;
  return ctx.measureText(String(s)).width;
}

const rgb = (hex) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(" ");
};
const f = (n) => (Math.round(n * 100) / 100).toString();

export class Pdf {
  constructor() { this.pages = []; this.addPage(); }

  addPage() { this.ops = []; this.pages.push(this.ops); }

  /** Text at (x, y), y being the baseline. align: "left", "right" or "center". */
  text(x, y, s, { size = 10, bold = false, color = "#1b1b1b", align = "left" } = {}) {
    const w = align === "left" ? 0 : textWidth(s, size, bold);
    const x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    this.ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg ${f(x0)} ${f(PAGE.h - y)} Td ${pdfString(s)} Tj ET`);
  }

  /** Words of `s` broken into lines no wider than `width`. */
  wrap(s, width, size, bold = false) {
    const lines = [];
    let line = "";
    for (const word of String(s).split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, bold) > width) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  line(x1, y1, x2, y2, { color = "#1b1b1b", width = 1, dash = null } = {}) {
    this.polyline([[x1, y1], [x2, y2]], { color, width, dash });
  }

  polyline(points, { color = "#1b1b1b", width = 1, dash = null } = {}) {
    if (points.length < 2) return;
    const path = points.map(([x, y], i) => `${f(x)} ${f(PAGE.h - y)} ${i ? "l" : "m"}`).join(" ");
    this.ops.push(`q ${rgb(color)} RG ${f(width)} w 1 J 1 j [${dash ? dash.join(" ") : ""}] 0 d ${path} S Q`);
  }

  rect(x, y, w, h, { fill = null, stroke = null, width = 0.75 } = {}) {
    const r = `${f(x)} ${f(PAGE.h - y - h)} ${f(w)} ${f(h)} re`;
    if (fill && stroke) this.ops.push(`q ${rgb(fill)} rg ${rgb(stroke)} RG ${f(width)} w ${r} B Q`);
    else if (fill) this.ops.push(`q ${rgb(fill)} rg ${r} f Q`);
    else if (stroke) this.ops.push(`q ${rgb(stroke)} RG ${f(width)} w ${r} S Q`);
  }

  circle(cx, cy, r, { fill = "#1b1b1b" } = {}) {
    // Four Bezier arcs; 0.5523 is the usual control-point factor for a quarter circle.
    const k = 0.5523 * r, y = PAGE.h - cy;
    this.ops.push(`q ${rgb(fill)} rg ${f(cx + r)} ${f(y)} m ` +
      `${f(cx + r)} ${f(y + k)} ${f(cx + k)} ${f(y + r)} ${f(cx)} ${f(y + r)} c ` +
      `${f(cx - k)} ${f(y + r)} ${f(cx - r)} ${f(y + k)} ${f(cx - r)} ${f(y)} c ` +
      `${f(cx - r)} ${f(y - k)} ${f(cx - k)} ${f(y - r)} ${f(cx)} ${f(y - r)} c ` +
      `${f(cx + k)} ${f(y - r)} ${f(cx + r)} ${f(y - k)} ${f(cx + r)} ${f(y)} c f Q`);
  }

  /** The finished file, as a Blob. */
  blob() {
    const objects = [];        // object bodies; object n is objects[n - 1]
    const add = (body) => { objects.push(body); return objects.length; };
    const catalog = add(null), pages = add(null);
    const font1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const font2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const kids = this.pages.map((ops) => {
      const stream = ops.join("\n");
      const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      return add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] ` +
        `/Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> >> /Contents ${content} 0 R >>`);
    });
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pages} 0 R >>`;
    objects[pages - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;

    // Every character is one byte (WinAnsi), so string lengths are byte offsets.
    let out = "%PDF-1.4\n";
    const offsets = objects.map((body, i) => {
      const at = out.length;
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
      return at;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
      offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
      `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: "application/pdf" });
  }
}
