// Fetch and cache the site's data files.
//
// Everything is lazy and fetched once: a page asks for a file when it first needs it, and
// every later call gets the same promise back. The small index files load first; the
// per-indicator and per-country files only when a reader picks that indicator or country.
// See data-processing/README.md for what each file holds and which script writes it.

const BASE = new URL("../data/", import.meta.url);
const cache = new Map();

function get(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(new URL(name, BASE)).then((r) => {
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(name);
}

// Future Trajectories (built by 01_build_site_data.R).
export const locations = () => get("locations.json");
export const summary = () => get("summary.json");
export const series = (outcome) => get(`series/${outcome}.json`);

// The landing page and the Data Explorer: values as the sources published them
// (built by 02_build_explorer_data.R).
export const indicatorIndex = () => get("indicators/index.json");
export const indicator = (id) => get(`indicators/${id}.json`);
export const decompositionIndex = () => get("decomposition/index.json");
export const decomposition = (iso3) => get(`decomposition/${iso3}.json`);
export const causesOfDeath = () => get("causes-of-death.json");
export const peerProfiles = () => get("peer-profiles.json");
