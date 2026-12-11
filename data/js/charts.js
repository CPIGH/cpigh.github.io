// The Data Explorer's two charts: lines for a trend, bars for a decomposition.
//
// Both are plain SVG strings drawn to fit their host. All paint comes from site.css and
// explorer.css through classes and the site's chart tokens (--series-1..3, --chart-grid,
// --chart-axis), so dark mode works, and assets/js/svg-standalone.js can read the styles
// back when a reader downloads the figure. Text in a figure is never grey and never wears
// a series colour (ADR-043): a coloured mark beside it carries the identity.

import { num, printsExactly } from "../../assets/js/format.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Round steps (1, 2, 2.5, 5 times a power of ten) covering [lo, hi] in about n intervals.
// A step is passed over when a tick it lands on would PRINT as another number: labels show
// two significant figures (2026-12-11), so 12.5 would read "13" and 105 "110".
export function niceTicks(lo, hi, n = 5) {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  let t = [];
  for (const step of [1, 2, 2.5, 5, 10, 20].map((k) => k * p).filter((s) => s >= raw)) {
    t = [];
    for (let v = Math.floor(lo / step) * step; v <= hi + step * 1e-9; v += step) t.push(+v.toFixed(10));
    if (t.at(-1) < hi) t.push(+(t.at(-1) + step).toFixed(10));
    if (t.every((v) => printsExactly(v))) return t;
  }
  return t;
}

// Text width at the figure's label size, so gutters fit the longest name rather than a guess.
const ctx = document.createElement("canvas").getContext("2d");
function textWidth(s, px = 12.5) {
  ctx.font = `${px}px ${getComputedStyle(document.body).fontFamily}`;
  return ctx.measureText(s).width;
}

// One tooltip for the page, placed beside the pointer.
const tip = document.createElement("div");
tip.className = "dx-tip";
tip.hidden = true;
document.body.appendChild(tip);
function showTip(html, ev) {
  tip.innerHTML = html;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}
const hideTip = () => { tip.hidden = true; };

/**
 * A line per location over time.
 * @param {Element} host
 * @param {{years:number[], series:{code,name,slot,values:(number|null)[]}[], zero:boolean,
 *          unit:string, title:string, sparse?:boolean}} o  `zero`: start the axis at 0
 *          (rates and shares do; life expectancy does not). `slot` is 1-3, the location's
 *          series colour. `sparse`: survey data, joined across missing years.
 */
export function lineChart(host, o) {
  const W = Math.max(340, Math.min(host.clientWidth || 720, 880));
  const H = 340;
  const longest = Math.max(0, ...o.series.map((s) => textWidth(s.name)));
  const m = { t: 14, r: Math.min(170, 16 + longest), b: 30, l: 48 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const ys = o.years, n = ys.length;

  const finite = o.series.flatMap((s) => s.values).filter(Number.isFinite);
  let lo = o.zero ? 0 : Math.min(...finite), hi = Math.max(...finite);
  if (!o.zero) { const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad; }
  const ticks = niceTicks(lo, hi, 5);
  lo = ticks[0]; hi = ticks.at(-1);
  const x = (i) => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * ih;
  const xStep = iw / Math.max(1, n - 1) < 14 ? 10 : 5;

  let g = "";
  for (const t of ticks) {
    g += `<line class="dx-grid" x1="${m.l}" x2="${m.l + iw}" y1="${y(t)}" y2="${y(t)}"/>`;
    g += `<text class="dx-tick" x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${num(t)}</text>`;
  }
  ys.forEach((yr, i) => {
    if (yr % xStep) return;
    g += `<line class="dx-axis" x1="${x(i)}" x2="${x(i)}" y1="${m.t + ih}" y2="${m.t + ih + 4}"/>`;
    g += `<text class="dx-tick" x="${x(i)}" y="${m.t + ih + 18}" text-anchor="middle">${yr}</text>`;
  });
  g += `<line class="dx-axis" x1="${m.l}" x2="${m.l + iw}" y1="${m.t + ih}" y2="${m.t + ih}"/>`;

  // A modelled series breaks where the source has no value rather than bridging the gap.
  // A survey series (o.sparse) is only ever observed in some years, so its points are
  // joined across the gaps and each survey gets a dot, which says where the data are.
  const ends = [];
  for (const s of o.series) {
    let d = "", pen = false, last = -1;
    s.values.forEach((v, i) => {
      if (!Number.isFinite(v)) { if (!o.sparse) pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true; last = i;
    });
    if (last < 0) continue;
    g += `<path class="dx-line" d="${d}" style="stroke:var(--series-${s.slot})"/>`;
    // Dots for every survey, and for a lone point of any series, which has no line to see.
    if (o.sparse || s.values.filter(Number.isFinite).length === 1) {
      s.values.forEach((v, i) => {
        if (Number.isFinite(v)) g += `<circle class="dx-dot ring" cx="${x(i)}" cy="${y(v)}" r="4" style="fill:var(--series-${s.slot})"/>`;
      });
    }
    ends.push({ s, i: last, ly: y(s.values[last]) });
  }
  // End labels name each line; nudged apart so two lines ending close stay readable.
  ends.sort((a, b) => a.ly - b.ly);
  for (let k = 1; k < ends.length; k++) ends[k].ly = Math.max(ends[k].ly, ends[k - 1].ly + 15);
  for (const e of ends) {
    g += `<text class="dx-label" x="${x(e.i) + 8}" y="${e.ly + 4}">${esc(e.s.name)}</text>`;
  }

  host.innerHTML =
    `<svg class="dx-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" tabindex="0"
          aria-label="${esc(o.title)}">${g}
       <line class="dx-cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" visibility="hidden"/>
       <g class="dx-hover"></g>
       <rect class="dx-hit" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}"/>
     </svg>`;

  // Hover and arrow keys pick a year; the crosshair, dots and tooltip follow it.
  const svg = host.querySelector("svg");
  const cross = svg.querySelector(".dx-cross"), dots = svg.querySelector(".dx-hover");
  let cur = -1;
  function pick(i, ev) {
    cur = Math.max(0, Math.min(n - 1, i));
    cross.setAttribute("x1", x(cur)); cross.setAttribute("x2", x(cur));
    cross.setAttribute("visibility", "visible");
    const rows = o.series
      .map((s) => ({ s, v: s.values[cur] }))
      .sort((a, b) => (Number.isFinite(b.v) ? b.v : -Infinity) - (Number.isFinite(a.v) ? a.v : -Infinity));
    dots.innerHTML = rows.filter((r) => Number.isFinite(r.v)).map((r) =>
      `<circle class="dx-dot ring" cx="${x(cur)}" cy="${y(r.v)}" r="4.5" style="fill:var(--series-${r.s.slot})"/>`).join("");
    const html = `<strong>${ys[cur]}</strong>` + rows.map((r) =>
      `<div class="dx-tip-row"><span class="sw" style="background:var(--series-${r.s.slot})"></span>
         <span>${esc(r.s.name)}</span><b>${num(r.v)}</b></div>`).join("") +
      `<div class="dx-tip-unit">${esc(o.unit)}</div>`;
    const box = svg.getBoundingClientRect();
    showTip(html, ev ?? { clientX: box.left + x(cur), clientY: box.top + m.t + 10 });
  }
  const hit = svg.querySelector(".dx-hit");
  hit.addEventListener("pointermove", (ev) => {
    const box = svg.getBoundingClientRect();
    pick(Math.round(((ev.clientX - box.left - m.l) / iw) * (n - 1)), ev);
  });
  const clear = () => { cross.setAttribute("visibility", "hidden"); dots.innerHTML = ""; hideTip(); cur = -1; };
  hit.addEventListener("pointerleave", clear);
  svg.addEventListener("blur", clear);
  svg.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    ev.preventDefault();
    pick(cur < 0 ? n - 1 : cur + (ev.key === "ArrowRight" ? 1 : -1));
  });
  return svg;
}

/**
 * Horizontal bars from a zero line, one per row, with optional heading rows between them.
 * @param {Element} host
 * @param {{rows:{name:string,value:number,color?:string,heading?:boolean}[], color:string,
 *          unit:string, total:number, title:string, domain?:[number,number]}} o  rows in the
 *          order to draw them. A row's `color` (a CSS colour or var()) overrides the chart's
 *          `color`. A `heading` row draws its name and value as a group title, with no bar.
 *          `total` is what the bars add up to (the gap), used for each bar's share in the
 *          tooltip; `domain` sets the scale, so charts stacked for comparison share one.
 */
export function barChart(host, o) {
  const W = Math.max(340, Math.min(host.clientWidth || 640, 760));
  const ROW = 24, HEAD = 26, BAR = 16, R = 4;
  const bars = o.rows.filter((r) => !r.heading);
  const nameW = Math.max(...bars.map((r) => textWidth(r.name))) + 14;
  const vals = bars.map((r) => r.value);
  const vmin = Math.min(0, ...vals, ...(o.domain ?? [])), vmax = Math.max(0, ...vals, ...(o.domain ?? []));
  // Room for the value labels beyond each bar end.
  const padL = vmin < 0 ? 52 : 4, padR = 52;
  const x0 = nameW + padL, x1 = W - padR;
  const span = vmax - vmin || 1;
  const x = (v) => x0 + ((v - vmin) / span) * (x1 - x0);

  let g = "", yc = 5, zeroTop = null;
  o.rows.forEach((r, i) => {
    if (r.heading) {
      // A group title: a swatch in the group's colour, the name, and the group's total.
      yc += i ? 8 : 0;
      const cy = yc + HEAD / 2 + 3;
      g += `<rect class="dx-swatch" x="0" y="${cy - 9}" width="10" height="10" rx="2" style="fill:${r.color}"/>`;
      g += `<text class="dx-group" x="16" y="${cy}">${esc(r.name)}<tspan class="dx-group-total" dx="8">${num(r.value)}</tspan></text>`;
      yc += HEAD;
      return;
    }
    const cy = yc + ROW / 2, top = cy - BAR / 2;
    zeroTop ??= yc;
    const a = x(0), b = x(r.value), w = Math.abs(b - a);
    g += `<g class="dx-bar" data-i="${i}">`;
    g += `<rect class="dx-bar-hit" x="0" y="${yc}" width="${W}" height="${ROW}"/>`;
    g += `<text class="dx-label" x="${nameW - 10}" y="${cy + 4}" text-anchor="end">${esc(r.name)}</text>`;
    if (w >= 0.5) {
      // Rounded at the data end, square at the zero line.
      const rr = Math.min(R, w);
      const d = r.value >= 0
        ? `M${a},${top}h${w - rr}a${rr},${rr} 0 0 1 ${rr},${rr}v${BAR - 2 * rr}a${rr},${rr} 0 0 1 ${-rr},${rr}h${-(w - rr)}z`
        : `M${a},${top}h${-(w - rr)}a${rr},${rr} 0 0 0 ${-rr},${rr}v${BAR - 2 * rr}a${rr},${rr} 0 0 0 ${rr},${rr}h${w - rr}z`;
      g += `<path class="dx-barfill" d="${d}" style="fill:${r.color ?? o.color}"/>`;
    }
    const lx = r.value >= 0 ? b + 6 : b - 6;
    g += `<text class="dx-value" x="${lx}" y="${cy + 4}" text-anchor="${r.value >= 0 ? "start" : "end"}">${num(r.value)}</text>`;
    g += `</g>`;
    yc += ROW;
  });
  const H = yc + 5;
  g += `<line class="dx-zero" x1="${x(0)}" x2="${x(0)}" y1="${(zeroTop ?? 5) - 3}" y2="${H - 2}"/>`;

  host.innerHTML = `<svg class="dx-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"
                         aria-label="${esc(o.title)}">${g}</svg>`;
  const svg = host.querySelector("svg");
  for (const el of svg.querySelectorAll(".dx-bar")) {
    const r = o.rows[+el.dataset.i];
    el.addEventListener("pointermove", (ev) => showTip(
      `<strong>${esc(r.name)}</strong><div class="dx-tip-row"><span>Contribution</span><b>${num(r.value)}</b></div>
       <div class="dx-tip-row"><span>Share of the gap</span><b>${o.total ? num((100 * r.value) / o.total) + "%" : "–"}</b></div>
       <div class="dx-tip-unit">${esc(o.unit)}</div>`, ev));
    el.addEventListener("pointerleave", hideTip);
  }
  return svg;
}
