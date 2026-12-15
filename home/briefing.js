// The "Download briefing" PDF: what the page shows for one country and indicator, laid out
// for A4. It has the prototype's sections (key figures, trajectories, causes or context,
// comparison countries, policy evidence, interpretation, sources), filled from the same data
// the page draws, with the chart drawn as vector lines.

import { sourceUrls } from "../assets/js/source-registry.js";
import { num } from "../assets/js/format.js";
import { Pdf, PAGE, textWidth } from "./pdf.js";

const M = 48;                       // page margin
const W = PAGE.w - 2 * M;           // content width
const INK = "#1b1b1b", MUTED = "#5f6b66", LINE = "#d6ddd4", GREEN = "#146b60", GRID = "#e4e8e2";

/**
 * @param {object} v  the view the page has just drawn: c, id, metric, years, series, cards
 *   (the four key figures, each {label, value, foot}), causes, related, peers, ranked, match,
 *   evidence (the placeholder text), codYear, built, url
 * @returns {Blob} the PDF
 */
export function briefingPdf(v) {
  const { c, metric } = v;
  const pct = metric.unit.startsWith("%");
  const fmt = (x) => (x == null ? "–" : `${num(x)}${pct ? "%" : ""}`);
  const pdf = new Pdf();
  let y = M;

  const need = (h) => { if (y + h > PAGE.h - M - 20) { pdf.addPage(); y = M; } };
  const heading = (s) => {
    need(40); y += 14;
    pdf.text(M, y, s, { size: 12, bold: true }); y += 6;
    pdf.line(M, y, M + W, y, { color: LINE, width: 0.75 }); y += 14;
  };
  const para = (s, { size = 9.5, color = INK, bold = false, indent = 0 } = {}) => {
    for (const ln of pdf.wrap(s, W - indent, size, bold)) {
      need(13); pdf.text(M + indent, y, ln, { size, color, bold }); y += size * 1.38;
    }
    y += 3;
  };

  // ---- Header
  pdf.rect(0, 0, PAGE.w, 6, { fill: "#153f34" });
  y += 6;
  pdf.text(M, y, "COMPASS  ·  CHILD HEALTH 2050  ·  BRIEFING", { size: 7.5, bold: true, color: GREEN }); y += 26;
  pdf.text(M, y, c.name, { size: 24, bold: true }); y += 20;
  pdf.text(M, y, `${metric.label} · ${metric.unit}`, { size: 11, color: MUTED }); y += 14;
  pdf.text(M, y, `Data built ${v.built} · ${metric.population} · both sexes`, { size: 8.5, color: MUTED }); y += 18;

  // ---- Key figures: the page's four cards
  const gap = 8, cw = (W - 3 * gap) / 4, ch = 62;
  v.cards.forEach((k, i) => {
    const x = M + i * (cw + gap);
    pdf.rect(x, y, cw, ch, { stroke: LINE, fill: "#ffffff" });
    pdf.wrap(k.label, cw - 16, 7.5).slice(0, 2).forEach((ln, j) => pdf.text(x + 8, y + 14 + j * 9, ln, { size: 7.5, color: MUTED }));
    const big = textWidth(k.value, 15, true) <= cw - 16 ? 15 : 11;
    pdf.text(x + 8, y + 40, k.value, { size: big, bold: true });
    pdf.wrap(k.foot, cw - 16, 6.8).slice(0, 2).forEach((ln, j) => pdf.text(x + 8, y + 51 + j * 8, ln, { size: 6.8, color: MUTED }));
  });
  y += ch + 8;

  // ---- Trajectories: chart, legend, table
  heading("Trajectories");
  drawChart(pdf, M, y, W, 190, v);
  y += 190 + 10;
  let lx = M;
  for (const s of v.series) {
    const label = s.name + (s.type === "peer" ? " (comparison)" : "");
    const w = 24 + textWidth(label, 8) + 16;
    if (lx + w > M + W) { lx = M; y += 13; }
    pdf.line(lx, y - 3, lx + 18, y - 3, { color: s.color, width: s.type === "country" ? 2.4 : 1.6, dash: s.dash ? s.dash.split(" ").map(Number) : null });
    pdf.text(lx + 24, y, label, { size: 8 });
    lx += w;
  }
  y += 18;
  para(metric.sparse
    ? "Survey estimates: each dot is a survey, joined by straight lines. Where two surveys share a year, the one with the larger sample."
    : `Annual estimates as published. Source: ${metric.source}.`, { size: 8, color: MUTED });

  // The values: every fifth year and the latest, or for survey data, each place's first
  // survey since the chart's start and its latest, since survey years rarely line up.
  const li = v.years.length - 1;
  const nameW = 170;
  const table = metric.sparse
    ? { head: ["First survey", "Year", "Latest survey", "Year", "Surveys"],
        rows: v.series.map((s) => {
          const seen = s.values.map((x, i) => (x == null ? -1 : i)).filter((i) => i >= 0);
          const a = seen[0], b = seen.at(-1);
          return [s, seen.length ? [fmt(s.values[a]), String(v.years[a]), fmt(s.values[b]), String(v.years[b]), String(seen.length)] : ["–", "", "–", "", "0"]];
        }) }
    : (() => {
        const cols = v.years.map((_, i) => i).filter((i) => v.years[i] % 5 === 0 || i === li);
        return { head: cols.map((i) => String(v.years[i])), rows: v.series.map((s) => [s, cols.map((i) => fmt(s.values[i]))]) };
      })();
  const colW = (W - nameW) / table.head.length;
  need(18 + 14 * (v.series.length + 1));
  y += 4;
  pdf.text(M, y, `Values in ${metric.unit}`, { size: 7.5, color: MUTED });
  table.head.forEach((h, j) => pdf.text(M + nameW + (j + 1) * colW - 4, y, h, { size: 8, bold: true, align: "right" }));
  y += 5; pdf.line(M, y, M + W, y, { color: LINE, width: 0.75 }); y += 12;
  for (const [s, cells] of table.rows) {
    pdf.text(M, y, truncate(s.name, nameW - 8, 8.5), { size: 8.5, bold: s.type === "country" });
    cells.forEach((t, j) => pdf.text(M + nameW + (j + 1) * colW - 4, y, t, { size: 8.5, align: "right" }));
    y += 5; pdf.line(M, y, M + W, y, { color: GRID, width: 0.5 }); y += 10;
  }

  // ---- Causes of death, or the indicator's context
  if (metric.group === "mortality") {
    const age = metric.causes === "u5" ? "deaths under age 5" : "deaths in the first 28 days";
    heading(`What are children dying from? (${v.codYear})`);
    if (v.causes) {
      para(`Shares of ${age} in ${c.name}, both sexes (${num(v.causes.deaths)} deaths), from WHO's Global Health Estimates 2023. The groups do not overlap and add up to 100%. Undernutrition is a risk factor running across these causes, not a cause of its own.`);
      const top = Math.max(...v.causes.rows.map((r) => r.value));
      for (const r of v.causes.rows) {
        need(16);
        pdf.text(M, y, r.name, { size: 8.5 });
        const bw = (r.value / top) * 230;
        pdf.rect(M + 200, y - 7, 230, 7, { fill: "#eef1eb" });
        pdf.rect(M + 200, y - 7, Math.max(1, bw), 7, { fill: GREEN });
        pdf.text(M + W, y, `${num(r.value)}%`, { size: 8.5, bold: true, align: "right" });
        y += 15;
      }
    } else {
      para(`WHO's Global Health Estimates do not cover ${c.name}.`);
    }
  } else if (metric.group === "nutrition") {
    heading("Nutrition in context");
    para(`Definition: ${metric.definition}`);
    para("Stunting, wasting and underweight are separate, overlapping indicators of undernutrition: a child can meet more than one definition, so they must not be added into an overall malnutrition rate. Wasting is a prevalence, not the number of episodes over a year.");
    if (v.related) para(`${v.related.label}, ${v.related.year}: ${num(v.related.value)}%.`, { bold: true });
  } else {
    heading("Drinking water in context");
    para(`Definition: ${metric.definition}`);
    para("Coverage is for the whole population, not only children. At least basic includes safely managed water; basic access alone does not establish that the water is safe.");
  }

  // ---- Comparison countries
  heading(`Countries like ${c.name}`);
  if (v.peers.length) {
    for (const p of v.peers) {
      need(14);
      pdf.text(M, y, p.name, { size: 9.5, bold: true });
      pdf.text(M + 170, y, `${num(p.score)}/100`, { size: 9.5 });
      if (p.closest.length) pdf.text(M + 230, y, `closest on ${p.closest.join(" and ")}`, { size: 8.5, color: MUTED });
      y += 14;
    }
  } else {
    para("No comparison countries selected.");
  }
  if (v.ranked.length) para(`Closest matches for this indicator: ${v.ranked.slice(0, 5).map((p) => `${p.name} ${num(p.score)}`).join(", ")}.`, { size: 8.5, color: MUTED });
  para(`Countries are ranked by how close their profile was in 2000 on: ${v.match.map((m) => `${m.label} (${m.w}%)`).join(", ")}. Each difference is scaled by its range across countries, weighted and summed; the score is 100 x (1 - distance). It is a simple screen on a few published characteristics, not a validated measure of comparability.`, { size: 8.5, color: MUTED });

  // ---- Policy evidence (the preliminary records, as on the page)
  heading("Evidence behind the pathways");
  para(v.evidence, { color: MUTED });

  // ---- Interpretation and sources
  heading("Interpretation");
  para("The matching is provisional. Governance, health spending, donor dependence, conflict and further nutrition measures are not in the country profiles. The scores do not say whether a policy would transfer between countries. All values are point estimates; uncertainty intervals are not shown.");
  if (v.causes) para("Nutritional deficiencies, where coded as the underlying cause, are counted in All other causes here. Deaths attributable to undernutrition overlap the underlying causes, so they cannot be added to these shares.");
  para("Questions for the evidence: when was a policy implemented, were its targets met, were services delivered and financing sustained, and what evidence points the other way? These trajectories do not establish the effect of any policy.");
  para("Every number is an estimate as its source published it, rounded for display. Countries that started in a similar place and followed different paths are worth a closer look; the comparison alone does not show what caused the difference.");
  heading("Sources");
  const sources = [`${metric.source}: ${metric.label.toLowerCase()}`, sourceUrls(metric.source)];
  if (metric.group === "mortality") sources.push("WHO Global Health Estimates 2023: causes of death");
  if (v.series.some((s) => s.type === "benchmark")) sources.push("UN IGME: the regional, income-group and world lines (aggregates it publishes)");
  sources.push("World Bank World Development Indicators, UN World Population Prospects 2024 and the WHO/UNICEF JMP: the 2000 profiles used to match countries");
  for (const s of sources) para(`•  ${s}`, { size: 8.5 });
  para(`This briefing was made from ${v.url}`, { size: 7.5, color: MUTED });

  // ---- Footer on every page
  pdf.pages.forEach((ops, i) => {
    pdf.ops = ops;
    pdf.line(M, PAGE.h - 34, M + W, PAGE.h - 34, { color: LINE, width: 0.5 });
    pdf.text(M, PAGE.h - 22, "Compass · Child Health 2050 · childhealth2050.org", { size: 7.5, color: MUTED });
    pdf.text(M + W, PAGE.h - 22, `Page ${i + 1} of ${pdf.pages.length}`, { size: 7.5, color: MUTED, align: "right" });
  });
  return pdf.blob();
}

// The trajectory chart: the same series, colours and dashes as on the page.
function drawChart(pdf, x0, y0, w, h, v) {
  const pct = v.metric.unit.startsWith("%");
  const vals = v.series.flatMap((s) => s.values).filter((x) => x != null);
  const hi = Math.max(...vals);
  const step = hi >= 100 ? 50 : hi >= 50 ? 20 : hi >= 20 ? 10 : hi > 10 ? 5 : 2;
  const max = Math.min(pct ? 100 : Infinity, Math.ceil(hi / step) * step);
  const L = 30, B = 16;
  const n = v.years.length;
  const x = (i) => x0 + L + (n === 1 ? 0 : (i / (n - 1)) * (w - L - 4));
  const y = (val) => y0 + (1 - val / max) * (h - B);
  for (let t = 0; t <= max + 1e-9; t += step) {
    pdf.line(x0 + L, y(t), x0 + w, y(t), { color: GRID, width: 0.5 });
    pdf.text(x0 + L - 5, y(t) + 3, num(t), { size: 7.5, color: MUTED, align: "right" });
  }
  v.years.forEach((yr, i) => {
    if (yr % 5 === 0) pdf.text(x(i), y0 + h - 2, String(yr), { size: 7.5, color: MUTED, align: "center" });
  });
  const sparse = !!v.metric.sparse;
  for (const s of [...v.series].reverse()) {
    const dash = s.dash ? s.dash.split(" ").map(Number) : null;
    let run = [];
    const flush = () => { if (run.length > 1) pdf.polyline(run, { color: s.color, width: s.type === "country" ? 2.2 : 1.5, dash }); run = []; };
    s.values.forEach((val, i) => {
      if (val == null) { if (!sparse) flush(); return; }
      run.push([x(i), y(val)]);
    });
    flush();
    s.values.forEach((val, i) => {
      if (val != null && (sparse || s.values.filter((q) => q != null).length === 1)) pdf.circle(x(i), y(val), 2.2, { fill: s.color });
    });
    const last = s.values.map((q, i) => (q == null ? -1 : i)).filter((i) => i >= 0).at(-1);
    if (last != null) pdf.circle(x(last), y(s.values[last]), s.type === "country" ? 3 : 2.2, { fill: s.color });
  }
}

// Shortened with an ellipsis to fit `width`.
function truncate(s, width, size) {
  if (textWidth(s, size) <= width) return s;
  while (s.length > 1 && textWidth(`${s}…`, size) > width) s = s.slice(0, -1);
  return `${s}…`;
}
