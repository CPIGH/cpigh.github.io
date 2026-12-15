// The Data Explorer: pick up to three locations, then either a trend over time or how a
// country's gap to the North Atlantic splits by cause.
//
// Lazy by design. On load the page fetches only three small index files (locations, the
// indicator catalogue, the decomposition index). An indicator's file is fetched when it is
// first shown and a country's decomposition when that country is first shown; data.js
// caches both, so switching back is instant. State lives in the URL, so any view can be
// shared as a link.

import { locations, indicatorIndex, indicator, decompositionIndex, decomposition } from "../../assets/js/data.js";
import { locationPicker } from "../../assets/js/location-picker.js";
import { optionsPanel } from "../../assets/js/figure-options.js";
import { serializeStandaloneSvg, svgToPngBlob, saveBlob } from "../../assets/js/svg-standalone.js";
import {setCompassContext} from "../../assets/js/compass-shell.js";
import {sourceLinks} from "../../assets/js/source-registry.js";
import { num } from "../../assets/js/format.js";
import { lineChart, barChart } from "./charts.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MAX = 3;                       // three series colours, validated as a set
const SEX = { 3: "Both sexes", 1: "Male", 2: "Female" };

const [LJ, IX, DX] = await Promise.all([locations(), indicatorIndex(), decompositionIndex()]);
// The project's own CIH regions are computed for Future Trajectories; no source publishes
// them, so they have nothing to show here.
const LOCS = Object.fromEntries(Object.entries(LJ.locations).filter(([c]) => !c.startsWith("CIH_")));
const name = (c) => LOCS[c]?.label ?? DX.countries[c] ?? c;
const lastYear = DX.meta.years.at(-1);

// ---- State, from and to the URL ------------------------------------------------------

const q = new URLSearchParams(location.search);
const state = {
  // The decomposition opens by default; Trends is the other tab.
  view: q.get("view") === "trends" ? "trends" : "gap",
  locs: (q.get("loc") ?? "NGA,IND").split(",").filter((c) => LOCS[c]).slice(0, MAX),
  causes: q.get("causes") === "all" ? "all" : "broad",
  ind: IX.indicators[q.get("ind")] ? q.get("ind") : "u5mr",
  sex: [1, 2, 3].includes(+q.get("sex")) ? +q.get("sex") : 3,
  measure: DX.measures.some((m) => m.id === q.get("m")) ? q.get("m") : "u20",
  year: DX.meta.years.includes(+q.get("year")) ? +q.get("year") : lastYear,
};
function syncUrl() {
  const u = new URLSearchParams({ view: state.view, loc: state.locs.join(",") });
  if (state.view === "trends") { u.set("ind", state.ind); if (state.sex !== 3) u.set("sex", state.sex); }
  else {
    u.set("m", state.measure);
    if (state.year !== lastYear) u.set("year", state.year);
    if (state.causes === "all") u.set("causes", "all");
  }
  history.replaceState(null, "", `?${u}`);
  setCompassContext({locs:state.locs,indicator:state.ind});
}

// Colour follows the location, not its position: removing one never repaints the others.
const slotOf = new Map();
function assignSlots() {
  for (const c of [...slotOf.keys()]) if (!state.locs.includes(c)) slotOf.delete(c);
  for (const c of state.locs) {
    if (slotOf.has(c)) continue;
    const used = new Set(slotOf.values());
    slotOf.set(c, [1, 2, 3].find((s) => !used.has(s)));
  }
}

// ---- Controls --------------------------------------------------------------------------

const picker = locationPicker($("#picker"), LOCS, state.locs, (next) => {
  if (next.length > MAX) {
    picker.set(state.locs);
    flash(`Up to ${MAX} locations at a time. Remove one to add another.`);
    return;
  }
  state.locs = next;
  render();
}, {max:MAX});
function flash(text) {
  const f = $("#flash");
  f.textContent = text; f.hidden = false;
  clearTimeout(flash.t); flash.t = setTimeout(() => { f.hidden = true; }, 5000);
}

$("#side-trends").insertAdjacentHTML("afterbegin", IX.groups.map((g) =>
  `<fieldset><legend>${esc(g.label)}</legend>${g.items.map((id) =>
    `<label class="opt"><input type="radio" name="ind" value="${id}"> ${esc(IX.indicators[id].label)}</label>`).join("")}
   </fieldset>`).join(""));
$("#side-gap").insertAdjacentHTML("afterbegin",
  `<fieldset><legend>Causes of death</legend>
     <label class="opt"><input type="radio" name="causes" value="broad"> ${DX.broad.length} broad groups</label>
     <label class="opt"><input type="radio" name="causes" value="all"> All ${DX.causes.length} groups</label>
   </fieldset>
   <fieldset><legend>Measure</legend>${DX.measures.map((m) =>
    `<label class="opt"><input type="radio" name="measure" value="${m.id}"> ${esc(m.label)}</label>`).join("")}
   </fieldset>
   <fieldset><legend>Year</legend>
     <input id="year" type="range" min="${DX.meta.years[0]}" max="${lastYear}" step="1" aria-label="Year">
     <output id="year-out"></output>
   </fieldset>`);

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.name === "ind") state.ind = t.value;
  else if (t.name === "sex") state.sex = +t.value;
  else if (t.name === "measure") state.measure = t.value;
  else if (t.name === "causes") state.causes = t.value;
  else return;
  render();
});
$("#year").addEventListener("input", (e) => { state.year = +e.target.value; render(); });
for (const b of document.querySelectorAll(".dx-tabs [data-view]")) {
  b.addEventListener("click", () => { state.view = b.dataset.view; render(); });
}

function paintControls() {
  for (const b of document.querySelectorAll(".dx-tabs [data-view]")) {
    b.tabIndex = b.dataset.view === state.view ? 0 : -1;
    b.setAttribute("aria-controls","main");
    b.setAttribute("aria-selected", String(b.dataset.view === state.view));
  }
  $("#side-trends").hidden = state.view !== "trends";
  $("#side-gap").hidden = state.view !== "gap";
  for (const r of document.querySelectorAll("input[name=ind]")) r.checked = r.value === state.ind;
  const sexes = IX.indicators[state.ind].sexes;
  if (!sexes.includes(state.sex)) { state.sex = sexes.includes(3) ? 3 : sexes[0]; flash("This indicator is available for both sexes together only. The population selection has been updated."); }
  for (const r of document.querySelectorAll("input[name=sex]")) {
    r.disabled = !sexes.includes(+r.value);
    r.checked = +r.value === state.sex;
  }
  for (const r of document.querySelectorAll("input[name=measure]")) r.checked = r.value === state.measure;
  for (const r of document.querySelectorAll("input[name=causes]")) r.checked = r.value === state.causes;
  $("#year").value = state.year;
  $("#year-out").textContent = state.year;
}

// ---- Downloads and tables ----------------------------------------------------------------

function stamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}
const csvCell = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";

// The "Data and download" disclosure under a figure: its table, then SVG, PNG and CSV.
function extras(fig, svgs, tableHtml, csvRows, base) {
  const panel = optionsPanel(fig);
  panel.innerHTML = `<div class="table-scroll dx-table">${tableHtml}</div>
    <div class="fig-download"><span class="fig-download-label">Download</span>
      ${svgs.length ? `<button type="button" class="chip" data-f="svg">SVG</button>
      <button type="button" class="chip" data-f="png">PNG</button>` : ""}
      <button type="button" class="chip" data-f="csv">Data (CSV)</button><span role="status" class="download-status"></span></div>`;
  panel.querySelector(".fig-download").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    const f = b.dataset.f, status = panel.querySelector(".download-status");
    b.disabled = true;
    try {
      const file = `${base}_${stamp()}`;
      if (f === "csv") saveBlob(new Blob([toCsv(csvRows)], { type: "text/csv" }), `${file}.csv`);
      // A figure with two panels downloads each as its own file.
      else for (let i = 0; i < svgs.length; i++) {
        const n = svgs.length > 1 ? `${file}_${i + 1}` : file;
        if (f === "svg") saveBlob(new Blob([serializeStandaloneSvg(svgs[i])], { type: "image/svg+xml" }), `${n}.svg`);
        else saveBlob(await svgToPngBlob(svgs[i]), `${n}.png`);
      }
      status.textContent = "Downloaded.";
    } catch (err) {
      status.textContent = `Could not download: ${err.message}`;
    } finally { b.disabled = false; }
  });
}

// ---- Views ---------------------------------------------------------------------------------

let token = 0;                       // a slow fetch must not paint over a newer view
async function render() {
  assignSlots();
  paintControls();
  syncUrl();
  const mine = ++token;
  const main = $("#main");
  if (!state.locs.length) {
    main.innerHTML = `<p class="dx-empty">Choose a country or region above to start.</p>`;
    return;
  }
  main.innerHTML = `<p class="loading-current" role="status">Loading current selection…</p>`;
  main.setAttribute("aria-busy","true");
  const slow = setTimeout(() => { if (mine === token) main.classList.add("loading"); }, 150);
  try {
    const html = state.view === "trends" ? await trends(main) : await gap(main);
    if (mine !== token) return;
    html();
  } catch (err) {
    if (mine === token) main.innerHTML = `<p class="dx-empty">Could not load the data: ${esc(err.message)}</p>`;
  } finally {
    clearTimeout(slow);
    if (mine === token) { main.classList.remove("loading"); main.setAttribute("aria-busy","false"); }
  }
}

// Each view fetches first and returns a function that paints, so nothing is drawn from
// data that a newer selection has already replaced.
async function trends(main) {
  const meta = IX.indicators[state.ind];
  const data = await indicator(state.ind);
  const sex = meta.sexes.includes(state.sex) ? state.sex : 3;
  const years = data.meta.years;
  const series = state.locs.map((c) => ({
    code: c, name: name(c), slot: slotOf.get(c), values: data.series[c]?.[sex] ?? years.map(() => null),
  }));
  const missing = series.filter((s) => !s.values.some(Number.isFinite));
  const shown = series.filter((s) => s.values.some(Number.isFinite));

  return () => {
    main.innerHTML = `<div class="figure dx-fig">
        <h2>${esc(meta.label)}</h2>
        <p class="sub">${esc(meta.unit)} · ${SEX[sex]}${sex !== state.sex ? ` (${esc(meta.note ?? "this indicator is published for both sexes together only")})` : ""}</p>
        <div class="dx-legend">${shown.map((s) =>
          `<span><i class="sw" style="background:var(--series-${s.slot})"></i>${esc(s.name)}</span>`).join("")}</div>
        <div class="chart-host"></div>
        ${missing.length ? `<p class="dx-missing">No ${esc(meta.short.toLowerCase())} data for ${missing.map((s) => esc(s.name)).join(" or ")}.</p>` : ""}
        <p class="dx-source">Source: ${sourceLinks(meta.source)}. Data build ${IX.meta.built}.${meta.note && sex === state.sex ? ` ${esc(meta.note)}` : ""}
          Values as published, rounded to four significant figures.</p>
      </div>`;
    const fig = $(".dx-fig", main);
    const host = $(".chart-host", fig);
    if (!shown.length) { host.innerHTML = `<p class="dx-empty">Nothing to plot.</p>`; return; }
    const svg = lineChart(host, {
      years, series: shown, zero: meta.direction === "lower" || meta.unit.startsWith("%"),
      sparse: !!meta.sparse, unit: meta.unit,
      title: `${meta.label}, ${meta.unit}, ${shown.map((s) => s.name).join(", ")}`,
    });
    const table = `<table><thead><tr><th>Location</th>${years.map((y) => `<th class="num">${y}</th>`).join("")}</tr></thead>
      <tbody>${shown.map((s) => `<tr><th>${esc(s.name)}</th>${s.values.map((v) =>
        `<td class="num">${num(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const csv = [["location_code", "location", "indicator", "unit", "sex", "year", "value"]];
    for (const s of shown) s.values.forEach((v, i) => {
      if (Number.isFinite(v)) csv.push([s.code, s.name, meta.label, meta.unit, SEX[sex], years[i], v]);
    });
    extras(fig, [svg], table, csv, `${state.ind}_${shown.map((s) => s.code).join("-")}`);
  };
}

async function gap(main) {
  const ms = DX.measures.find((m) => m.id === state.measure);
  const yi = DX.meta.years.indexOf(state.year);
  const countries = state.locs.filter((c) => DX.countries[c]);
  const others = state.locs.filter((c) => !DX.countries[c]);
  const files = await Promise.all(countries.map((c) => decomposition(c)));
  const isE0 = ms.id === "e0";

  return () => {
    main.innerHTML = `<p class="scope-warning"><strong>WHO estimates, both sexes:</strong> ${esc(ms.label)}. ${ms.id==="e0"?"Life expectancy covers all ages, not only children.":"Each measure has its own ages and denominator; the before-age-20 measure covers more deaths than under-five mortality."} The reference is the North Atlantic, ${DX.meta.baselineCountries.length} countries pooled, without the United States. ${sourceLinks(DX.meta.source)}. UN IGME's trends may differ.</p>` + files.map((f) => {
      const m = f.measures[ms.id];
      const own = m.country[yi], base = m.base[yi], g = isE0 ? base - own : own - base;
      const said = isE0
        ? `${num(own)} years, against ${num(base)} in the North Atlantic: ${num(Math.abs(g))} years ${g >= 0 ? "behind" : "ahead"}.`
        : `${num(own)} ${esc(ms.unit)}, against ${num(base)} in the North Atlantic: ${g >= 0 ? `a gap of ${num(g)}` : `${num(-g)} lower`}.`;
      return `<div class="figure dx-fig" data-iso="${f.iso3}">
        <h2>${esc(f.name)}: ${esc(ms.label)}, ${state.year}</h2>
        <p class="sub">${said} Each bar is one cause's part of the difference; together they add up to it.</p>
        <div class="dx-gap-grid ${ms.ages.length > 1 ? "two" : ""}">
          <div><h3 class="dx-panel-title">By cause of death</h3><div class="chart-host causes"></div></div>
          ${ms.ages.length > 1 ? `<div><h3 class="dx-panel-title">By age at death</h3><div class="chart-host ages"></div></div>` : ""}
        </div>
      </div>`;
    }).join("") +
    (others.length ? `<p class="dx-missing">${others.map((c) => esc(name(c))).join(" and ")}: the decomposition is for single countries, so regions and income groups have none.</p>` : "") +
    (!countries.length ? `<p class="dx-empty">Choose a country above to see its decomposition.</p>` : "") +
    `<details class="dx-method"><summary>How this is calculated</summary>
       <p>Each country is compared with the North Atlantic: 21 countries in Western Europe and North America
       whose deaths and populations are pooled (${DX.meta.baselineCountries.join(", ")}). The difference in each
       measure is split into the parts that come from each cause of death and age group, with the method of
       ${esc(DX.meta.method)}. A positive part means the country's death rate from that cause, at those ages,
       is higher than the North Atlantic's; a negative part means it is lower. ${esc(DX.meta.note)}</p>
       <p>Deaths by cause and age are from ${esc(DX.meta.source)}. Neonatal mortality is deaths in the first 28 days
       per birth. Both sexes together. The ${DX.broad.length} broad groups combine the ${DX.causes.length} detailed ones:
       ${DX.broad.map((b) => `${esc(b.name.toLowerCase())} (${b.causes.length > 1 ? b.causes.map((c) => esc(c.toLowerCase())).join(", ") : "on its own"})`).join("; ")}.
       "All other causes" is mostly noncommunicable diseases, with nutritional deficiencies and the infections not
       listed. The rates and life expectancy here are computed from WHO's estimates and can
       differ from the UN's under Trends over time, sometimes by several years of life expectancy: the two
       organisations estimate deaths separately.</p></details>`;

    // Each broad group has a colour (explorer.css, --cause-1..4, and grey for "All other
    // causes"), the same in both views, so a group looks alike whether it is one bar or many.
    const OTHER = "All other causes";
    const colorOf = (gi) => (DX.broad[gi].name === OTHER ? "var(--cause-other)" : `var(--cause-${gi + 1})`);
    const sumOf = (m, ks) => m.c.reduce((s, age) => s + ks.reduce((t, k) => t + (age[k][yi] ?? 0), 0), 0);
    // Largest first, but "All other causes" always last, as a residual.
    const order = (a, b) => (a.name === OTHER) - (b.name === OTHER) || b.value - a.value;
    // The rows: the broad groups as bars, or under "All 19 groups" a heading per broad group
    // (with its total) and its causes as bars. Each bar row keeps its causes' positions in
    // the files' component arrays (ks), for the table.
    const rowsFor = (m) => {
      const broad = DX.broad.map((b, gi) => {
        const ks = b.causes.map((c) => DX.causes.indexOf(c));
        return { name: b.name, ks, color: colorOf(gi), value: sumOf(m, ks) };
      }).sort(order);
      if (state.causes !== "all") return broad;
      return broad.flatMap((grp) => [
        { ...grp, heading: true },
        ...grp.ks.map((k) => ({ name: DX.causes[k], ks: [k], color: grp.color, value: sumOf(m, [k]) }))
          .sort(order),
      ]);
    };
    // Bars by cause and by age, for every country first, so countries shown together share
    // one scale and a longer bar always means a bigger part.
    const parts = files.map((f) => {
      const m = f.measures[ms.id];
      return {
        f, m,
        g: isE0 ? m.base[yi] - m.country[yi] : m.country[yi] - m.base[yi],
        byCause: rowsFor(m),
        byAge: ms.ages.map((a, j) => ({ name: a, value: m.c[j].reduce((s, v) => s + (v[yi] ?? 0), 0) })),
      };
    });
    const span = (rows) => [Math.min(0, ...rows.map((r) => r.value)), Math.max(0, ...rows.map((r) => r.value))];
    const causeDomain = span(parts.flatMap((p) => p.byCause.filter((r) => !r.heading)));
    const ageDomain = span(parts.flatMap((p) => p.byAge));

    parts.forEach(({ f, m, g, byCause, byAge }) => {
      const fig = main.querySelector(`.dx-fig[data-iso="${f.iso3}"]`);
      const unit = isE0 ? "years of life expectancy" : ms.unit;
      const svgs = [barChart($(".causes", fig), {
        rows: byCause, color: "var(--accent)", unit, total: g, domain: causeDomain,
        title: `${f.name}, ${ms.label}, ${state.year}, by cause`,
      })];
      if (ms.ages.length > 1) {
        svgs.push(barChart($(".ages", fig), {
          rows: byAge, color: "var(--accent)", unit, total: g, domain: ageDomain,
          title: `${f.name}, ${ms.label}, ${state.year}, by age`,
        }));
      }
      const head = ms.ages.length > 1 ? ms.ages.map((a) => `<th class="num">${esc(a)}</th>`).join("") : "";
      const table = `<table><thead><tr><th>Cause</th>${head}<th class="num">Total</th></tr></thead><tbody>${
        byCause.map((r) => {
          const cells = ms.ages.length > 1 ? m.c.map((age) => `<td class="num">${num(r.ks.reduce((t, k) => t + (age[k][yi] ?? 0), 0))}</td>`).join("") : "";
          return `<tr${r.heading ? ' class="dx-table-group"' : ""}><th>${esc(r.name)}</th>${cells}<td class="num">${num(r.value)}</td></tr>`;
        }).join("")}</tbody></table>`;
      // The download always has the detailed causes, with each one's broad group beside it.
      const groupOf = (cause) => DX.broad.find((b) => b.causes.includes(cause))?.name ?? "";
      const csv = [["iso3", "country", "measure", "unit", "year", "age", "broad_group", "cause", "contribution"]];
      ms.ages.forEach((a, j) => DX.causes.forEach((cause, k) =>
        csv.push([f.iso3, f.name, ms.label, unit, state.year, a, groupOf(cause), cause, m.c[j][k][yi]])));
      extras(fig, svgs, table, csv, `gap_${ms.id}_${f.iso3}_${state.year}`);
    });
  };
}

document.querySelector(".dx-tabs").addEventListener("keydown", e=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){e.preventDefault();state.view=state.view==="gap"?"trends":"gap";render();document.querySelector(`.dx-tabs [data-view="${state.view}"]`).focus()}});
render();
// Charts are drawn to the width they find, so a resize redraws them.
let resizeT;
addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(render, 200); });
