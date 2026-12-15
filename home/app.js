// The landing page: one country at a glance, from the estimates as published.
//
// The layout, styles, hero, indicator definitions and the way comparison countries and the
// briefing work come from the Compass design (prototype 0.2, November 2026). The numbers
// come from the site's data files (assets/data/), fetched only when shown.

import { locations, indicatorIndex, indicator, causesOfDeath, peerProfiles } from "../assets/js/data.js";
import { setCompassContext } from "../assets/js/compass-shell.js";
import { sourceLinks, sourceUrls, esc as safe } from "../assets/js/source-registry.js";
import { renderPolicyCandidates } from "../assets/js/policy-episodes.js";
import { num } from "../assets/js/format.js";
import { briefingPdf } from "./briefing.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// What the page offers, in this order, and what each needs beyond the catalogue. An entry
// shows only once the data build has produced its file.
const LANDING = {
  u5mr: { group: "mortality", causes: "u5", population: "children under age 5",
    definition: "Probability of dying before age 5, expressed per 1,000 live births." },
  nmr: { group: "mortality", causes: "neo", population: "newborns aged 0–27 days",
    definition: "Probability of dying in the first 28 completed days of life, expressed per 1,000 live births." },
  stunting: { group: "nutrition", population: "children under age 5",
    definition: "Share of children under 5 whose length/height-for-age is below −2 standard deviations from the WHO Child Growth Standards median; includes moderate and severe stunting." },
  wasting: { group: "nutrition", population: "children under age 5",
    definition: "Share of children under 5 whose weight-for-length/height is below −2 standard deviations from the WHO Child Growth Standards median; includes moderate and severe wasting. This anthropometric indicator does not capture every clinical definition of acute malnutrition." },
  underweight: { group: "nutrition", population: "children under age 5",
    definition: "Share of children under 5 whose weight-for-age is below −2 standard deviations from the WHO Child Growth Standards median; includes moderate and severe underweight." },
  water_basic: { group: "water", population: "total population (all ages)",
    definition: "Share of the population using an improved drinking-water source with a collection round trip of no more than 30 minutes, including queuing. At least basic includes safely managed services; basic access alone does not establish water safety." },
};
const GROUP_LABEL = { mortality: "Child survival", nutrition: "Nutrition · under age 5", water: "Water · total population" };
// A country's World Bank income group, as locations.json names it, to IGME's aggregate.
const INCOME = { "Low-income countries": "WB_LI", "Lower-middle-income countries": "WB_LMI",
  "Upper-middle-income countries": "WB_UMI", "High-income countries": "WB_HI" };
const INCOME_SHORT = { WB_LI: "Low-income countries", WB_LMI: "Lower-middle-income countries",
  WB_UMI: "Upper-middle-income countries", WB_HI: "High-income countries" };
const FROM = 2000;
const MAX_PEERS = 2;
// The prototype's colours: the country green, two comparison countries, grey benchmarks
// told apart by their dashes.
const COLOR = { country: "#146b60", peers: ["#b77730", "#7162ac"],
  region: "#7b8793", income: "#435d74", world: "#9aa3a9" };
const DASH = { region: "6 5", income: "2 5", world: "12 4" };

// "Countries like ...": what two countries are compared on, and how much each counts
// (ADR-051). All are the countries' values in 2000, so later outcomes do not drive the match
// and the years since show who did better. The weights are a first choice, written down
// here so they can be read and changed; they are not a validated model.
const MATCH = [
  { key: "base", w: 30 },                         // the chosen indicator in 2000
  { key: "gdp", w: 20, label: "GDP per capita" }, // compared on a log scale
  { key: "e0", w: 15, label: "life expectancy" },
  { key: "tfr", w: 15, label: "fertility" },
  { key: "urban", w: 10, label: "urban share" },
  { key: "region", w: 10, label: "region" },      // same Global Health 2050 region or not
];
// A pair is scored only if they can be compared on at least this much of the weight.
const MIN_WEIGHT = 70;
// The prototype's "Evidence behind the pathways" is kept as a placeholder until reviewed
// policy episodes exist (ADR-051): its four records were AI-written and unreviewed.
const EVIDENCE = "Four preliminary policy records, each linked to its source, can be opened under Policy evidence. None has been reviewed, and none establishes that a policy changed mortality. Before drawing a conclusion about this country, check when a policy was implemented, whether its targets were met, how it was financed, what evidence points the other way, and how it lines up with the data.";

const [LJ, IX, COD, PROF] = await Promise.all([locations(), indicatorIndex(), causesOfDeath(), peerProfiles()]);
const META = Object.fromEntries(Object.keys(LANDING).filter((id) => IX.indicators[id])
  .map((id) => [id, { ...IX.indicators[id], ...LANDING[id] }]));
const isMortality = (id) => META[id].group === "mortality";
const isPercent = (id) => !isMortality(id);
const fmt = (v, id) => (v == null ? "–" : `${num(v)}${isPercent(id) ? "%" : ""}`);
const matchLabel = (m, id) => m.label ?? `${META[id].label.toLowerCase()} in 2000`;

// Countries with under-five mortality: every country IGME estimates.
const U5 = await indicator("u5mr");
const COUNTRIES = Object.entries(LJ.locations)
  .filter(([c, l]) => l.type === "country" && U5.series[c])
  .map(([id, l]) => ({ id, name: l.label, income: INCOME[l.income], region: PROF.countries[id]?.bench ?? null }))
  .sort((a, b) => a.name.localeCompare(b.name));
const byId = (id) => COUNTRIES.find((c) => c.id === id);

const query = new URLSearchParams(location.search);
let state = {
  country: byId(query.get("country"))?.id || "",
  indicator: META[query.get("indicator")] ? query.get("indicator") : "u5mr",
  // null means "the closest matches", worked out once the indicator's file is loaded.
  peers: query.has("peers") ? query.get("peers").split(",").filter((id) => byId(id)).slice(0, MAX_PEERS) : null,
  region: query.get("region") !== "0",
  income: query.get("income") === "1",
  world: query.get("world") === "1",
  year: query.has("inspect_year") ? +query.get("inspect_year") - FROM : null,
};
let returnFocus = null;
let view = null;   // what was last drawn, for the briefing

function announce(text) { $("#announcer").textContent = text; }
function syncURL() {
  const q = new URLSearchParams();
  if (state.country) {
    q.set("country", state.country); q.set("indicator", state.indicator);
    if (state.peers) q.set("peers", state.peers.join(","));
    if (!state.region) q.set("region", "0");
    if (state.income) q.set("income", "1");
    if (state.world) q.set("world", "1");
    if (state.year != null) q.set("inspect_year", FROM + state.year);
  }
  history.replaceState(null, "", `${location.pathname}${q.size ? "?" + q : ""}`);
  setCompassContext({locs: state.country ? [state.country, ...(state.peers??[])] : [], indicator:state.indicator});
}

// ---- Data for one view -------------------------------------------------------------------

const lastIndex = (v) => { for (let i = v.length - 1; i >= 0; i--) if (v[i] != null) return i; return -1; };
const firstIndex = (v) => v.findIndex((x) => x != null);

// A country's value of the indicator in 2000, or for a survey series the survey nearest
// 2000 within five years.
function baseline(file, code) {
  const v = file.series[code]?.["3"];
  if (!v) return null;
  let best = null, gap = 6;
  file.meta.years.forEach((y, i) => {
    if (v[i] != null && Math.abs(y - 2000) < gap) { gap = Math.abs(y - 2000); best = v[i]; }
  });
  return best;
}

function baselineYear(file, code) {
  const v=file.series[code]?.["3"]??[];let year=null,gap=6;
  file.meta.years.forEach((y,i)=>{if(v[i]!=null && Math.abs(y-2000)<gap){year=y;gap=Math.abs(y-2000)}});
  return year;
}

// The countries most like `c` for this indicator, best first, each with its score out of
// 100 and the two dimensions it is closest on.
function rankPeers(c, file) {
  const profile = (id) => {
    const p = PROF.countries[id] ?? {};
    return { base: baseline(file, id), gdp: p.gdp > 0 ? Math.log10(p.gdp) : null,
             e0: p.e0, tfr: p.tfr, urban: p.urban, region: p.region };
  };
  const pool = COUNTRIES.map((k) => ({ id: k.id, f: profile(k.id) })).filter((p) => p.f.base != null);
  const me = profile(c.id);
  if (me.base == null) return [];
  const range = {};
  for (const m of MATCH) {
    if (m.key === "region") continue;
    const v = pool.map((p) => p.f[m.key]).filter((x) => x != null);
    range[m.key] = Math.max(...v) - Math.min(...v) || 1;
  }
  return pool.filter((p) => p.id !== c.id).map((p) => {
    let d = 0, w = 0;
    const parts = [];
    for (const m of MATCH) {
      const a = me[m.key], b = p.f[m.key];
      if (a == null || b == null) continue;
      const diff = m.key === "region" ? (a === b ? 0 : 1) : Math.abs(a - b) / range[m.key];
      d += m.w * diff; w += m.w;
      parts.push({ label: matchLabel(m, state.indicator), diff });
    }
    return { id: p.id, name: byId(p.id).name, w, baselineYear: baselineYear(file, p.id), baselineValue: baseline(file, p.id),
             score: 100 * (1 - d / w),
             closest: parts.sort((x, y) => x.diff - y.diff).slice(0, 2).map((x) => x.label) };
  }).filter((p) => p.w >= MIN_WEIGHT)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// The country, its comparison countries and the benchmarks, from FROM on.
function seriesFor(c, file) {
  const all = file.meta.years, keep = all.map((y) => y >= FROM);
  const years = all.filter((_, i) => keep[i]);
  const pick = (code) => (file.series[code]?.["3"] ?? years.map(() => null)).filter((_, i) => keep[i]);
  const out = [{ id: c.id, name: c.name, values: pick(c.id), color: COLOR.country, type: "country" }];
  state.peers.forEach((id, i) => out.push({ id, name: byId(id).name, values: pick(id), color: COLOR.peers[i], type: "peer" }));
  const bench = [
    ["region", c.region, c.region && `${LJ.locations[c.region]?.label ?? c.region}`, "UNICEF region"],
    ["income", c.income, INCOME_SHORT[c.income], "World Bank income group"],
    ["world", "WORLD", "World", "world"],
  ];
  for (const [key, code, name, kind] of bench) {
    if (state[key] && code && file.series[code]) {
      out.push({ id: code, name, kind, values: pick(code), color: COLOR[key], dash: DASH[key], type: "benchmark" });
    }
  }
  return { years, series: out };
}

function changeSummary(values, years, id) {
  const i0 = firstIndex(values), i1 = lastIndex(values);
  if (i0 < 0 || i1 <= i0) return null;
  const delta = values[i1] - values[i0];
  const better = META[id].direction === "higher" ? delta > 0 : delta < 0;
  return {
    arrow: delta < 0 ? "↓" : delta > 0 ? "↑" : "→", word: delta < 0 ? "Down" : delta > 0 ? "Up" : "Flat", improvement: better,
    value: isMortality(id) ? `${num((Math.abs(delta) / values[i0]) * 100)}%` : `${num(Math.abs(delta))} pp`,
    foot: `${isMortality(id) ? "relative change" : "percentage-point change"}, ${years[i0]}–${years[i1]}`,
  };
}

function causeRows(c) {
  const key = META[state.indicator].causes, d = COD.data[c.id]?.[key];
  if (!d) return null;
  const rows = COD.meta.causes.map((name, i) => ({ name, value: d.share[i] }));
  // The largest groups by name; the rest, and the residual "All other causes", as one row.
  const named = rows.filter((r) => r.name !== "All other causes").sort((a, b) => b.value - a.value);
  const top = named.slice(0, 7).filter((r) => r.value >= 1);
  const rest = rows.filter((r) => !top.includes(r)).reduce((s, r) => s + r.value, 0);
  return { rows: [...top, { name: "All other causes", value: rest }], deaths: d.deaths };
}

// ---- Rendering ---------------------------------------------------------------------------

function emptyView() {
  // The six countries where the most children under 5 died in the latest GHE year.
  const top = Object.entries(COD.data).filter(([id]) => byId(id))
    .sort((a, b) => b[1].u5.deaths - a[1].u5.deaths).slice(0, 6);
  return `<div class="start-view"><div class="start-intro"><span class="round-icon" aria-hidden="true">⌖</span><div>
    <h3>Where would you like to explore?</h3><p>Choose any country above, or start with one of the six where the most children under 5 died in ${COD.meta.year}.</p></div></div>
    <div class="country-grid">${top.map(([id, d]) => `<button class="country-card" data-country="${id}"><span class="country-code">${id}</span><span><strong>${esc(byId(id).name)}</strong>
      <small>${num(d.u5.deaths / 1000)} thousand deaths under 5 in ${COD.meta.year}</small></span><span class="arrow" aria-hidden="true">↗</span></button>`).join("")}</div>
    <p class="coverage-note">${COUNTRIES.length} countries. Mortality from UN IGME; causes of death from WHO's Global Health Estimates.</p></div>`;
}

function peerPanel(c, ranked) {
  const metric = META[state.indicator];
  // The closest matches, and any chosen country that is not among them.
  const shown = ranked.slice(0, 6);
  for (const id of state.peers) {
    if (!shown.some((p) => p.id === id)) shown.push(ranked.find((p) => p.id === id) ?? { id, name: byId(id).name, score: null, closest: [] });
  }
  const full = state.peers.length >= MAX_PEERS;
  const others = COUNTRIES.filter((k) => k.id !== c.id && !shown.some((p) => p.id === k.id));
  return `<div class="peer-panel"><div class="peer-top"><div><h3>Countries like ${esc(c.name)}</h3>
      <p>${ranked.length ? `Provisional matches for ${esc(metric.label.toLowerCase())}, using the indicator near 2000 and available country context.` : `No ${esc(metric.label.toLowerCase())} estimate for ${esc(c.name)} around 2000 to match on; add comparison countries yourself.`}</p></div>
      <button class="text-button" data-action="matching">How matching works ↗</button></div>
    <fieldset style="border:0;padding:0;margin:0"><legend class="sr-only">Select up to two comparison countries</legend>
      <div class="peer-options">${shown.map((p) => `<label class="peer-option" title="${p.closest.length ? `Closest on ${esc(p.closest.join(" and "))}` : "Added by you"}">
        <input type="checkbox" name="peer" value="${p.id}" ${state.peers.includes(p.id) ? "checked" : full ? "disabled" : ""}>
        <span>${esc(p.name)}<small>${p.score == null ? "added" : `${num(p.score)}/100 · ${p.w}% of the weights · ${p.baselineYear}`}</small></span></label>`).join("")}</div></fieldset>
    <p class="scope-warning">The matching is provisional: governance, health spending, donor dependence, conflict and further nutrition measures are not in the country profiles. The score uses six dimensions and does not say whether a policy would transfer between countries.</p><div class="peer-meta"><span>${state.peers.length}/${MAX_PEERS} selected · ${full ? "Remove a country to choose another." : "Select up to two countries."}
        <label class="peer-add">Add another <select id="peer-add" ${full ? "disabled" : ""}><option value="">Choose a country…</option>${others.map((k) => `<option value="${k.id}">${esc(k.name)}</option>`).join("")}</select></label></span>
      <button class="text-button" data-action="reset-peers">Use closest matches ↺</button></div></div>`;
}

function chart(c, years, series, file) {
  const id = state.indicator, metric = META[id];
  const width = 700, height = 290, L = 46, R = 20, T = 22, B = 33;
  const highest = Math.max(...series.flatMap((s) => s.values).filter((v) => v != null));
  const step = highest >= 100 ? 50 : highest >= 50 ? 20 : highest >= 20 ? 10 : highest > 10 ? 5 : 2;
  const max = Math.min(isPercent(id) ? 100 : Infinity, Math.ceil(highest / step) * step);
  const x = (yr) => L + ((yr - years[0]) / (years.at(-1) - years[0])) * (width - L - R);
  const y = (v) => T + (1 - v / max) * (height - T - B);
  const yi = state.year, year = years[yi];
  const ticks = Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => Math.min(i * step, max));
  // Modelled series break at a missing year; survey series join their surveys and dot each.
  const sparse = !!metric.sparse;
  const path = (vals) => { let d = "", pen = false; vals.forEach((v, i) => { if (v == null) { if (!sparse) pen = false; return; } d += `${pen ? "L" : "M"}${x(years[i]).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }); return d; };
  const dots = (s) => (sparse ? s.values.map((v, i) => (v == null ? "" : `<circle cx="${x(years[i])}" cy="${y(v)}" r="3" fill="${s.color}" stroke="white" stroke-width="1"/>`)).join("") : "");
  const xTicks = years.filter((yr) => yr % 5 === 0);
  // A benchmark is offered only where the source publishes it: JME's survey estimates and
  // JMP's country file have no regional, income-group or world aggregates.
  const offered = [
    ["region", c.region, c.region && `${LJ.locations[c.region]?.label} (UNICEF region)`],
    ["income", c.income, INCOME_SHORT[c.income]],
    ["world", "WORLD", "World"],
  ].filter(([, code]) => code && file.series[code]);
  const toExplorer = [c.id, ...state.peers].slice(0, 3).join(",");
  return `<article class="panel trajectory-panel" aria-labelledby="trajectory-title"><div class="panel-header"><div><h3 id="trajectory-title">${isMortality(id) ? "Child-survival trajectories" : "Country trajectories"}</h3>
    <p>${esc(metric.label)} · ${esc(metric.unit)} · ${metric.direction} is better</p></div></div>
    <div class="benchmark-controls">${offered.length
      ? offered.map(([key, , name]) => `<label><input id="bm-${key}" type="checkbox" ${state[key] ? "checked" : ""}>${esc(name)}</label>`).join("")
      : `<span>No regional or world estimates in this dataset</span>`}</div>
    <div class="chart-wrap"><svg class="trajectory-chart" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chart-title chart-desc">
      <title id="chart-title">${esc(metric.label)} in ${esc(series.map((s) => s.name).join(", "))}, ${years[0]}–${years.at(-1)}</title>
      <desc id="chart-desc">${esc(metric.source)}. Exact values are in the table below.</desc>
      ${ticks.map((v) => `<line x1="${L}" y1="${y(v)}" x2="${width - R}" y2="${y(v)}" class="chart-grid"/><text class="chart-tick" x="${L - 11}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`).join("")}
      ${xTicks.map((v) => `<text class="chart-tick" x="${x(v)}" y="${height - 10}" text-anchor="middle">${v}</text>`).join("")}
      <line x1="${x(year)}" y1="${T}" x2="${x(year)}" y2="${height - B}" class="chart-year"/>
      ${[...series].reverse().map((s) => `<path class="chart-line ${s.type === "country" ? "main" : ""}" d="${path(s.values)}" stroke="${s.color}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""}/>${dots(s)}
        ${s.values[yi] != null ? `<circle cx="${x(year)}" cy="${y(s.values[yi])}" r="${s.type === "country" ? 4.5 : 3.3}" fill="${s.color}" stroke="white" stroke-width="1.5"><title>${esc(s.name)}: ${fmt(s.values[yi], id)} in ${year}</title></circle>` : ""}`).join("")}
    </svg></div>
    <div class="legend">${series.map((s) => `<span class="legend-item"><span class="legend-line ${s.dash ? "dashed" : ""}" style="--series-color:${s.color}"></span>${esc(s.name)}</span>`).join("")}</div>
    <div class="inspect-bar"><label class="inspect-year" for="inspect-year">Inspect year <select id="inspect-year">${years.map((yr, i) => `<option value="${i}" ${i === yi ? "selected" : ""}>${yr}</option>`).join("")}</select></label>
      <div class="year-readout" aria-live="polite">${series.map((s) => `<span><strong style="color:${s.color}">${esc(s.name)}: ${fmt(s.values[yi], id)}</strong></span>`).join("")}</div></div>
    <p class="chart-caption">Source: ${sourceLinks(metric.source)}. Data build ${IX.meta.built}. ${sparse ? "Survey estimates: each dot is a survey, joined by straight lines. Where two surveys share a year, the one with the larger sample." : "Annual estimates as published, both sexes."} <a href="data/?view=trends&ind=${id}&loc=${toExplorer}">Compare more places in the Data Explorer ↗</a></p>
    <details class="table-details"><summary>View exact values</summary><div class="table-scroll"><table><caption>${esc(metric.label)}, ${esc(metric.unit)}</caption>
      <thead><tr><th scope="col">Series</th>${years.map((yr) => `<th scope="col">${yr}</th>`).join("")}</tr></thead>
      <tbody>${series.map((s) => `<tr><th scope="row">${esc(s.name)}</th>${s.values.map((v) => `<td>${fmt(v, id)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details></article>`;
}

function causes(c) {
  const cr = causeRows(c);
  const ageText = META[state.indicator].causes === "u5" ? "under-five deaths" : "deaths in the first 28 days";
  if (!cr) return `<article class="panel"><div class="panel-header"><div><h3>What are children dying from?</h3></div></div><div class="cause-list"><p class="context-note">WHO's Global Health Estimates do not cover ${esc(c.name)}.</p></div></article>`;
  return `<article class="panel" aria-labelledby="causes-title"><div class="panel-header"><div><h3 id="causes-title">What are children dying from?</h3>
      <p>${COD.meta.year} · share of ${ageText}</p></div></div>
    <div class="cause-list">${cr.rows.map((r) => `<div class="cause-row"><span>${esc(r.name)}</span><strong>${num(r.value)}%</strong>
      <div class="cause-track" aria-hidden="true"><div class="cause-fill" style="width:${Math.min(100, r.value)}%"></div></div></div>`).join("")}</div>
    <div class="cause-foot"><p>${num(cr.deaths)} ${ageText} in ${esc(c.name)}, ${COD.meta.year}, by cause group. The groups do not overlap and add up to 100%; the smaller ones are folded into "All other causes".</p>
      <p>Source: ${sourceLinks("WHO Global Health Estimates 2023")}. <a href="data/?view=gap&m=${META[state.indicator].causes === "u5" ? "u20" : "neo"}&loc=${[c.id, ...state.peers].slice(0, 3).join(",")}">${META[state.indicator].causes === "u5" ? "Which causes explain the gap to the North Atlantic before age 20 (a wider age range)?" : "Which causes explain the neonatal gap to the North Atlantic?"} ↗</a></p></div></article>`;
}

function indicatorContext(c) {
  const metric = META[state.indicator];
  return `<article class="panel indicator-context" aria-labelledby="indicator-context-title"><div class="panel-header"><div><h3 id="indicator-context-title">${metric.group === "nutrition" ? "Nutrition in context" : "Drinking-water access"}</h3>
      <p>${metric.group === "nutrition" ? "Distinct indicators, overlapping children" : "Coverage is different from water safety"}</p></div></div>
    <div class="context-body"><h4>Definition</h4><p>${esc(metric.definition)}</p>
      <h4>Interpretation</h4><p>${metric.group === "nutrition"
        ? "These indicators describe undernutrition. A child may meet more than one definition, so the rates must not be added together. Wasting is a prevalence measure, not the number of episodes over a year."
        : "At least basic includes safely managed services. It is not equivalent to safely managed water, and does not by itself guarantee freedom from contamination."}</p>
      <p class="context-note">Changes in percentage-based indicators are shown in percentage points (pp). Source: ${sourceLinks(metric.source)}.</p></div></article>`;
}

let token = 0;
async function render() {
  const mine = ++token;
  const workspace = $("#workspace");
  workspace.setAttribute("aria-busy", "true");
  try {
  const c = byId(state.country);
  $("#country").value = state.country;
  $("#indicator").value = state.indicator;
  $("#explorer-title").textContent = c ? `${c.name} at a glance` : "Start with a country";
  view = null;
  $("#export").disabled = true;
  if (!c) { $("#workspace").innerHTML = emptyView(); renderPolicyCandidates(); syncURL(); return; }
  workspace.innerHTML = `<p class="loading-current" role="status">Loading ${esc(META[state.indicator].label)} for ${esc(c.name)}…</p>`;
  renderPolicyCandidates(c.id, c.name);
  const file = await indicator(state.indicator);
  if (mine !== token) return;
  const id = state.indicator, metric = META[id];
  const ranked = rankPeers(c, file);
  if (state.peers == null) { state.peers = ranked.slice(0, MAX_PEERS).map((p) => p.id); syncURL(); }
  state.peers = state.peers.filter((p) => p !== c.id);
  const { years, series } = seriesFor(c, file);
  const values = series[0].values, li = lastIndex(values);
  if (state.year == null || !Number.isInteger(state.year) || state.year < 0 || state.year >= years.length) state.year = li >= 0 ? li : years.length - 1;
  $("#year-span").textContent = `${years[0]}–${years.at(-1)}`;
  $("#year-span").nextElementSibling.textContent = metric.sparse ? "Survey years" : "Annual estimates";

  if (li < 0) {
    $("#workspace").innerHTML = `<div class="evidence-empty"><strong>No ${esc(metric.label.toLowerCase())} estimates for ${esc(c.name)}.</strong>${esc(metric.source)} does not publish this indicator for ${esc(c.name)}. Try another indicator.</div>`;
    return;
  }
  const change = changeSummary(values, years, id);
  const world = file.series.WORLD?.["3"]?.[file.meta.years.indexOf(years[li])];
  // The four key figures: label, value (as text, and as page HTML where it differs) and foot.
  const cards = [{ label: `${metric.label} · ${years[li]}`, value: fmt(values[li], id), foot: metric.unit }];
  cards.push(change
    ? { label: `Change since ${years[firstIndex(values)]}`, value: `${change.word} ${change.value}`, foot: change.foot,
        html: `<em style="color:${change.improvement ? "#146b60" : "#986a2d"}">${change.arrow}</em>${change.value}` }
    : { label: `Change since ${years[firstIndex(values)]}`, value: "–", foot: "only one estimate" });
  let related = null;
  if (isMortality(id)) {
    const top = causeRows(c)?.rows.filter((r) => r.name !== "All other causes")[0];
    cards.push(top
      ? { label: `Largest cause group · ${COD.meta.year}`, value: top.name, foot: `${num(top.value)}% of ${META[id].causes === "u5" ? "under-five" : "neonatal"} deaths`, compact: true }
      : { label: "Largest cause group", value: "–", foot: "not in WHO's estimates", compact: true });
  } else if (metric.group === "water") {
    cards.push({ label: `Without at least basic water · ${years[li]}`, value: `${num(100 - values[li])}%`, foot: "of the population" });
  } else {
    // The related undernutrition indicator, as the prototype had it: stunting beside
    // wasting or underweight, wasting beside stunting.
    const rel = id === "stunting" ? "wasting" : "stunting";
    const rf = await indicator(rel);
    if (mine !== token) return;
    const rv = rf.series[c.id]?.["3"] ?? [], ri = lastIndex(rv);
    if (ri >= 0) related = { label: META[rel].label, year: rf.meta.years[ri], value: rv[ri] };
    cards.push({ label: `${META[rel].label} · ${ri >= 0 ? rf.meta.years[ri] : "–"}`, value: ri >= 0 ? fmt(rv[ri], rel) : "–",
                 foot: `${META[rel].sparse ? "latest survey" : "modelled estimate"}; a child can be both` });
  }
  cards.push(world != null
    ? { label: `World · ${years[li]}`, value: fmt(world, id), foot: metric.unit }
    : metric.sparse
      ? { label: `Surveys since ${years[0]}`, value: String(values.filter((v) => v != null).length), foot: "national surveys in JME's database" }
      : { label: "Estimates", value: `${years[firstIndex(values)]}–${years[li]}`, foot: "every year, as published", compact: true });
  $("#workspace").innerHTML = `<section class="briefing-summary" aria-labelledby="summary-title"><h3 id="summary-title">Summary</h3><p><strong>${esc(c.name)}: ${esc(metric.label.toLowerCase())} was ${esc(fmt(values[li],id))} (${esc(metric.unit)}) in ${years[li]}.</strong> ${change ? `${esc(change.word)} ${esc(change.value)} (${esc(change.foot)}).` : "Only one estimate is available."}</p><p class="evidence-questions">Questions for the evidence: what changed in policy and services over this period? Were targets met, services delivered and financing sustained? What else could explain the trend, and what evidence points the other way?</p><p class="evidence-questions">${sourceLinks(metric.source)} · Point estimates, without uncertainty intervals. A trend or a comparison with similar countries does not show the effect of any policy.</p></section><div class="metrics">${cards.map((k) => `<div class="metric"><p class="metric-label">${esc(k.label)}</p>
      <p class="metric-value${k.compact ? " compact" : ""}">${k.html ?? esc(k.value)}</p><p class="metric-foot">${esc(k.foot)}</p></div>`).join("")}</div>
    ${peerPanel(c, ranked)}
    <div class="analysis-grid">${chart(c, years, series, file)}${isMortality(id) ? causes(c) : indicatorContext(c)}</div>`;

  view = {
    c, id, metric, years, series, cards, related, ranked, evidence: EVIDENCE,
    causes: isMortality(id) ? causeRows(c) : null,
    peers: state.peers.map((p) => ranked.find((r) => r.id === p) ?? { id: p, name: byId(p).name, score: "–", closest: [] }),
    match: MATCH.map((m) => ({ label: matchLabel(m, id), w: m.w })),
    codYear: COD.meta.year, built: IX.meta.built, url: location.href,
  };
  syncURL();
  view.url = location.href;
  $("#export").disabled = false;
  } catch (err) {
    if (mine === token) workspace.innerHTML = `<p class="scope-warning" role="alert">Could not load this selection: ${esc(err.message)}. Please try another indicator or reload.</p>`;
  } finally { if (mine === token) workspace.setAttribute("aria-busy", "false"); }
}

// ---- Dialogs -----------------------------------------------------------------------------

function openDialog(kicker, body) {
  returnFocus = document.activeElement;
  $("#dialog-kicker").textContent = kicker;
  $("#dialog-body").innerHTML = body;
  $("#detail-dialog").showModal();
  $("#detail-dialog").scrollTop = 0;
  $("#close-dialog").focus();
}
function methodContent() {
  const id = state.indicator, f = PROF.meta.features;
  return `<h2 id="dialog-title">Comparable starting points, transparent choices.</h2>
    <p>Countries are matched on where they stood in ${PROF.meta.year}, so the years since show which of them did better. Changing the indicator recalculates the ranking and selects the two closest matches.</p>
    <p class="scope-warning">The matching is provisional. Governance and state capacity, health spending, donor dependence, conflict and further nutrition measures are not in the country profiles. A country is matched only if it has a value for the chosen indicator near ${PROF.meta.year}.</p><h3>What is compared</h3><table class="method-table"><thead><tr><th>Dimension</th><th>Source</th><th>Weight</th></tr></thead><tbody>
      ${MATCH.map((m) => `<tr><td>${esc(matchLabel(m, id).replace(/^./, (s) => s.toUpperCase()))}</td><td>${sourceLinks(m.key === "base" ? META[id].source : `${f[m.key].source}${m.key === "region" ? " (Global Health 2050 regions)" : ""}`)}</td><td>${m.w}%</td></tr>`).join("")}
    </tbody></table>
    <h3>The comparison countries near ${PROF.meta.year}</h3><p>${view?.peers?.map(p=>`${esc(p.name)}: ${p.baselineYear??"no value to match on"}${p.baselineValue!=null?` (${esc(fmt(p.baselineValue,id))})`:""}; ${p.w??0}% of the weights`).join(". ")??"Choose a country to see its comparison countries."}. The country profiles are for ${PROF.meta.year}; a survey indicator's value may come from up to five years earlier or later.</p><h3>How the score is computed</h3>
    <p>Each difference between two countries is divided by the range of that dimension across all countries (GDP per capita on a log scale); a different region counts as the full range. The weighted differences are added, and the score is 100 × (1 − distance), shown to two significant figures. Where a country lacks a value, the remaining dimensions are reweighted, and a pair is scored only if it shares at least ${MIN_WEIGHT}% of the weight. For a survey indicator, the survey nearest ${PROF.meta.year} (within five years) stands in for its value then. Ties are ordered by name.</p>
    <p class="evidence-warning">The weights are a first choice, not an empirically validated specification. Scores describe how close two countries' starting points were on these few dimensions, not whether policies would transfer between them.</p>`;
}
function about() {
  const sources = [...new Set(Object.values(META).map((m) => m.source))];
  openDialog("DATA, SOURCES & INTERPRETATION", `<h2 id="dialog-title">Published estimates, shown as published.</h2>
    <p>Every number on this page is an estimate published by a United Nations agency, WHO or the World Bank, reshaped for display and rounded, never adjusted. Lines join annual estimates; where a source has no estimate for a year, the line breaks.</p>
    <h3>Sources</h3><ul>${sources.map((s) => `<li>${sourceLinks(s)}</li>`).join("")}<li>${esc(COD.meta.source)}, for the causes of death</li><li>World Bank and UN World Population Prospects, for the country profiles used in matching</li></ul>
    <p><button data-sources>All sources, with links and coverage ↗</button></p><h3>Indicators</h3><dl>${Object.values(META).map((m) => `<dt>${esc(m.label)}</dt><dd>${esc(m.definition)} Population: ${esc(m.population)}.</dd>`).join("")}</dl>
    <h3>Causes of death</h3><p>Shares of deaths in the age group in ${COD.meta.year}, both sexes, grouped into ${COD.meta.causes.length} groups that do not overlap and add up to all deaths. Undernutrition raises the risk of dying from many of these causes. Where a death is coded to a nutritional deficiency as its underlying cause, it is counted in “All other causes”. Deaths attributable to undernutrition overlap the underlying causes, so they cannot be added to these shares. The shares say nothing about which interventions would avert the most deaths.</p>
    <h3>Comparison countries and benchmarks</h3><p>Comparison countries are matched on their profile in ${PROF.meta.year} (see "How matching works"). The regional line is the country's UNICEF region, and the income-group and world lines are the World Bank income group and the world; all three are aggregates UN IGME publishes.</p>
    <h3>Go further</h3><p>The <a href="data/">Data Explorer</a> shows more indicators and places, and splits each country's gap to the North Atlantic by cause and age. <a href="trajectories/">Future Trajectories</a> projects where each country is heading by 2050.</p>`);
}

// ---- Controls ----------------------------------------------------------------------------

function selectCountry(id) {
  state.country = byId(id)?.id || ""; state.year = null; state.peers = null;
  render().then(() => announce(state.country ? `${byId(state.country).name} selected. Two closest matches loaded.` : "Country selection cleared."));
  syncURL();
}
$("#indicator").innerHTML = ["mortality", "nutrition", "water"].map((g) => {
  const ids = Object.keys(META).filter((id) => META[id].group === g);
  return ids.length ? `<optgroup label="${GROUP_LABEL[g]}">${ids.map((id) => `<option value="${id}">${esc(META[id].label)}</option>`).join("")}</optgroup>` : "";
}).join("");
$("#country").insertAdjacentHTML("beforeend", COUNTRIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(""));
$("#banner-sources").textContent = "Estimates as the UN and WHO publish them: UN IGME for mortality, the UNICEF-WHO-World Bank Joint Child Malnutrition Estimates, the WHO/UNICEF Joint Monitoring Programme for water, and WHO's Global Health Estimates for causes of death.";
$("#footer-built").textContent = `Data built ${IX.meta.built}`;

$("#country").addEventListener("change", (e) => selectCountry(e.target.value));
$("#indicator").addEventListener("change", (e) => {
  state.indicator = e.target.value; state.year = null; state.peers = null;
  render().then(() => announce(`${META[state.indicator].label} selected; matches recalculated.`));
  syncURL();
});
$("#workspace").addEventListener("change", (e) => {
  const el = e.target;
  let focus = el.id ? `#${el.id}` : "";
  if (el.name === "peer") {
    state.peers = el.checked ? [...state.peers, el.value].slice(0, MAX_PEERS) : state.peers.filter((p) => p !== el.value);
    focus = `input[name="peer"][value="${el.value}"]`;
  } else if (el.id === "peer-add") {
    if (!el.value) return;
    state.peers = [...state.peers, el.value].slice(0, MAX_PEERS);
    focus = `input[name="peer"][value="${el.value}"]`;
  } else if (el.id.startsWith("bm-")) state[el.id.slice(3)] = el.checked;
  else if (el.id === "inspect-year") state.year = Number(el.value);
  else return;
  render().then(() => {
    $(focus)?.focus();
    if (el.name === "peer" || el.id === "peer-add") announce(`${state.peers.length} of ${MAX_PEERS} comparison countries selected.`);
  });
  syncURL();
});
document.addEventListener("click", (e) => {
  const card = e.target.closest("[data-country]");
  if (card) { selectCountry(card.dataset.country); $("#country").focus(); return; }
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action === "about") about();
  if (action === "matching") openDialog("COUNTRIES LIKE MINE", methodContent());
  if (action === "reset-peers") {
    state.peers = null;
    render().then(() => { $('[data-action="reset-peers"]')?.focus(); announce("The two closest matches have been restored."); });
  }
});
$("#export").addEventListener("click", () => {
  if (!view) return;
  const url = URL.createObjectURL(briefingPdf(view));
  const a = document.createElement("a");
  a.href = url; a.download = `Compass_${view.c.id}_${view.id}_briefing.pdf`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce("Briefing PDF downloaded, with the data, the comparison countries and the sources.");
});
$("#close-dialog").addEventListener("click", () => $("#detail-dialog").close());
$("#detail-dialog").addEventListener("close", () => returnFocus?.isConnected && returnFocus.focus());
$("#detail-dialog").addEventListener("click", (e) => {
  const r = $("#detail-dialog").getBoundingClientRect();
  if (e.target === $("#detail-dialog") && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $("#detail-dialog").close();
});
window.addEventListener("popstate", () => location.reload());
render();
