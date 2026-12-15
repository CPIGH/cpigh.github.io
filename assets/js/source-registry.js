// Publishers and methods, with a link to each. sourceLinks(text) prints a source string as
// the data files give it, followed by links to every publisher it names, matched on `match`.
// From the Compass review version 1.0.0 (ADR-054).
export const SOURCES = [
 {id:"igme", title:"UN IGME 2025", url:"https://childmortality.org/", match:/IGME/},
 {id:"jme", title:"UNICEF–WHO–World Bank Joint Child Malnutrition Estimates", url:"https://data.unicef.org/topic/nutrition/malnutrition/", match:/Malnutrition|JME|stunting|wasting|underweight|overweight/i},
 {id:"jmp", title:"WHO/UNICEF JMP 2025 update", url:"https://washdata.org/data", match:/JMP|drinking|water|Joint Monitoring/i},
 {id:"ghe", title:"WHO Global Health Estimates 2023", url:"https://www.who.int/data/global-health-estimates", match:/Global Health Estimates|GHE/},
 {id:"wpp", title:"UN World Population Prospects 2024", url:"https://population.un.org/wpp/", match:/Population Prospects|WPP/},
 {id:"wdi", title:"World Bank World Development Indicators", url:"https://databank.worldbank.org/source/world-development-indicators", match:/World Development Indicators|GDP|WDI/},
 {id:"gbd", title:"GBD 2023", url:"https://ghdx.healthdata.org/gbd-2023", match:/GBD/},
 {id:"height", title:"NCD-RisC 2020 height study", url:"https://www.ncdrisc.org/height-mean-ranking.html", match:/NCD/},
 {id:"pisa", title:"OECD PISA data and releases", url:"https://www.oecd.org/en/about/programmes/pisa/pisa-data.html", match:/PISA|OECD/},
 {id:"skills", title:"Gust, Hanushek & Woessmann (2024), Journal of Development Economics 166", url:"https://doi.org/10.1016/j.jdeveco.2023.103205", match:/Gust|Hanushek|Woessmann/},
 {id:"decomp", title:"Horiuchi, Wilmoth & Pletcher (2008): decomposition method", url:"https://doi.org/10.1353/dem.0.0033", match:/Horiuchi/}
];
export const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const sourceRecords = s => SOURCES.filter(r => r.match.test(s));
export const sourceUrls = s => sourceRecords(s).map(r=>r.url).join("; ");
export const sourceLinks = s => `${esc(s)} <span class="source-links">${sourceRecords(s).map(r=>`<a href="${r.url}" target="_blank" rel="noopener noreferrer">${esc(r.id)} ↗</a>`).join(" · ")}</span>`;
