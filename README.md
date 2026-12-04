# cpigh.github.io

The Child Health 2050 website, served by GitHub Pages at https://childhealth2050.org.

- `/` — Compass: one country at a glance (mortality, nutrition, drinking water and the
  causes of child deaths).
- `/data/` — the Data Explorer: trends by country and region, and each country's gap to the
  North Atlantic by cause of death.
- `/trajectories/` — Future Trajectories: where each country is heading by 2050.

The numbers are estimates published by UN IGME, the UNICEF-WHO-World Bank Joint Child
Malnutrition Estimates, the WHO/UNICEF Joint Monitoring Programme, UN World Population
Prospects and WHO's Global Health Estimates.

Every file here is generated from a separate working repository, and each commit is one
publish. Changes made here directly are overwritten by the next one.

To view it locally, serve this folder with any static web server, for example
`python -m http.server 8000`, then open http://localhost:8000.
