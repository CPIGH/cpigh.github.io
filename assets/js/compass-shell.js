// The shared Compass shell on all three pages: header and navigation (with a phone menu), a
// strip showing the current selection with a "Copy view link" button, a footer, and the
// "Sources, methods & coverage" dialog. Navigation links carry the reader's places and
// indicator from page to page (setCompassContext). From the Compass review version 1.0.0,
// reworded for the live site (ADR-054).
import { SOURCES, esc, sourceLinks } from './source-registry.js';
import { locations, indicatorIndex, decompositionIndex, summary } from './data.js';
const ROOT = new URL('../../', import.meta.url);
const mode = location.pathname.endsWith('/trajectories/') || location.pathname.endsWith('/trajectories/index.html') ? 'future' : location.pathname.endsWith('/data/') || location.pathname.endsWith('/data/index.html') ? 'data' : 'home';
// The landing page is light only (ADR-050); the other two pages keep their dark theme.
if(mode!=='home')document.documentElement.classList.add('compass-dark-ok');
let context={locs:[],indicator:'u5mr'};
const old=document.querySelector('.site-header,.site-nav');
const header=document.createElement('header'); header.className='compass-header';
header.innerHTML=`<a class="compass-brand" href="${ROOT}"><img src="${new URL('assets/img/favicon.svg',ROOT)}" alt=""><span><strong>Compass</strong><small>CHILD HEALTH 2050</small></span></a><button class="compass-menu" aria-controls="compass-nav" aria-expanded="false">Menu ☰</button><nav id="compass-nav" class="compass-nav" aria-label="Main navigation"><a data-dest="home">Country explorer</a><a data-dest="data">Data Explorer</a><a data-dest="future">Future Trajectories</a><a data-dest="evidence">Policy evidence</a><button data-sources>Sources & methods ↗</button></nav>`;
old ? old.replaceWith(header) : document.body.prepend(header);
const skip=document.createElement('a');skip.href='#compass-main';skip.className='compass-skip';skip.textContent='Skip to main content';document.body.prepend(skip);
document.querySelector('main').id='compass-main';document.querySelector('main').tabIndex=-1;
const strip=document.createElement('div');strip.className='compass-context';strip.innerHTML='<span class="context-copy"></span><button class="copy-view">Copy view link</button><span class="copy-status" role="status"></span>';header.after(strip);
header.querySelector('.compass-menu').onclick=e=>{const open=header.querySelector('nav').classList.toggle('open');e.currentTarget.setAttribute('aria-expanded',String(open))};
header.addEventListener('keydown',e=>{if(e.key==='Escape'){header.querySelector('nav').classList.remove('open');header.querySelector('.compass-menu').setAttribute('aria-expanded','false');header.querySelector('.compass-menu').focus()}});
const footer=document.createElement('footer');footer.className='compass-footer';footer.innerHTML='<span>Compass / Child Health 2050</span><span>Published estimates and projections of recent trends</span><button data-sources>Sources, methods & coverage</button>';
const oldFooter=document.querySelector('footer:not(.compass-footer)');if(oldFooter){oldFooter.hidden=true;oldFooter.after(footer)}else document.body.append(footer);
const dialog=document.createElement('dialog');dialog.className='compass-dialog';dialog.setAttribute('aria-labelledby','sources-heading');dialog.innerHTML='<button class="close-sources" aria-label="Close sources and methods">Close ✕</button><div class="source-body"></div>';document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();let sourceFocus;
dialog.addEventListener('close',()=>sourceFocus?.isConnected&&sourceFocus.focus());
async function sources(){
 sourceFocus=document.activeElement;dialog.querySelector('.source-body').innerHTML='<h2 id="sources-heading">Sources, methods & coverage</h2><p>Loading…</p>';dialog.showModal();
 try{
 const [ix,dx,ls,sm]=await Promise.all([indicatorIndex(),decompositionIndex(),locations(),summary()]);
 const all=Object.values(ls.locations),countries=all.filter(x=>x.type==='country').length;
 dialog.querySelector('.source-body').innerHTML=`<h2 id="sources-heading">Sources, methods & coverage</h2><p>Every number on this site comes from a published source, linked below.</p><h3>Trend indicators</h3><p>The site covers ${countries} countries and ${all.length-countries} regional and income-group aggregates. Which are available differs by indicator, sex and source. A missing series is shown as missing, never as zero.</p><div class="table-scroll"><table><thead><tr><th>Indicator / population</th><th>Years</th><th>Locations</th><th>Sex</th><th>Source</th></tr></thead><tbody>${Object.entries(ix.indicators).map(([k,v])=>`<tr><th scope="row">${esc(v.label)}<br><small>${esc(v.unit)} · ${v.sparse?'survey estimates':'annual estimates'}</small></th><td>${v.years.join('–')}</td><td>${v.locations}</td><td>${v.sexes.length===1?'Both only':'Male, female, both'}</td><td>${sourceLinks(v.source)}</td></tr>`).join('')}</tbody></table></div><h3>How the numbers are handled</h3><p>Trend values are as each source published them, stored to four significant figures (data build ${ix.meta.built}). The cause-of-death gap components are computed with the method of ${sourceLinks(dx.meta.method)} (build ${dx.meta.built}). Future Trajectories projects recent trends forward (build ${sm.meta.built}). The site shows point estimates; uncertainty intervals are not shown.</p><h3>Reference benchmark and differences between sources</h3><p>${sourceLinks(dx.meta.source)}. The gap analysis compares each country with ${esc(dx.meta.baseline)}: ${dx.meta.baselineCountries.map(c=>esc(ls.locations[c]?.label??c)).join(', ')}. The United States is not in the pool.</p><p>The gap analysis uses WHO's cause-specific estimates, both sexes. The trends use UN IGME's estimates or each indicator's own publisher, and WHO and UN values can differ. Each mortality measure has its own age range and denominator, and life expectancy covers all ages, so under-five deaths on the country page and the before-age-20 decomposition do not cover the same deaths.</p><h3>Future Trajectories: 2025 values and goals</h3><p>The 2025 values in Future Trajectories are modelled: mortality is carried one year on from UN IGME's 2024 estimates, and height is derived from birth cohorts in NCD-RisC's 2019 round. Each figure's notes give the years and adjustments. The goal is to close half the gap between the 2025 value and an end point by 2050. For mortality and math the end point is the best value on record among countries of more than a million people; for height it is the location's latest value plus the largest 25-year gain on record. These are projections of recent trends, not estimates of what any policy would achieve.</p><h3>Comparison countries and policy evidence</h3><p>The "Countries like ..." scores use the chosen indicator near 2000 with GDP per capita, life expectancy, fertility, urban share and region. Governance, health spending, donor dependence, conflict and further nutrition measures are not in the country profiles, so the matching is provisional. The policy records are preliminary candidates, each linked to its source. None has been through human review, and none establishes that a policy changed mortality.</p><h3>Publishers</h3><ul>${SOURCES.map(s=>`<li><a href="${s.url}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a></li>`).join('')}</ul>`;
 }catch(e){dialog.querySelector('.source-body').innerHTML='<h2 id="sources-heading">Sources, methods & coverage</h2><p>Could not load the source list. Please reload the page.</p>'}
}
document.addEventListener('click',e=>{if(e.target.closest('[data-sources]'))sources()});
strip.querySelector('.copy-view').onclick=async()=>{const s=strip.querySelector('.copy-status');try{await navigator.clipboard.writeText(location.href);s.textContent='Link to this view copied.'}catch{const inp=document.createElement('input');inp.value=location.href;inp.setAttribute('aria-label','Link to this view');strip.append(inp);inp.select();s.textContent='Copy the selected link.'}};
const MAP={u5mr:'q0_20',nmr:'nnm',e0:null,imr:null,q5_14:'q5_19',q10_19:'q5_19'};
export function setCompassContext(next){
 context={...context,...next}; const locs=context.locs??[];
 const home=new URL(ROOT),data=new URL('data/',ROOT),future=new URL('trajectories/',ROOT);
 if(locs.length){home.searchParams.set('country',locs[0]);if(locs.length>1)home.searchParams.set('peers',locs.slice(1,3).join(','))}
 const id=context.indicator||'u5mr';home.searchParams.set('indicator',id);data.searchParams.set('view','trends');data.searchParams.set('loc',locs.slice(0,3).join(','));data.searchParams.set('ind',id);
 future.searchParams.set('loc',locs.join(','));if(MAP[id])future.searchParams.set('indicator',MAP[id]);
 // Indicator scopes differ. Say so at the destination rather than implying they are the same.
 if(!MAP[id]||id==='u5mr'||id==='q5_14'||id==='q10_19')future.searchParams.set('from_indicator',id);
 const evidence=new URL(home);evidence.hash='evidence';const links={home,data,future,evidence};
 header.querySelectorAll('[data-dest]').forEach(a=>{a.href=links[a.dataset.dest];if(a.dataset.dest===mode)a.setAttribute('aria-current','page')});
 document.querySelectorAll('a.explore-card').forEach(a=>a.href=a.href.includes('trajectories')?future:data);
 const copy=strip.querySelector('.context-copy');
 if(!locs.length){copy.textContent='No country chosen yet';return}
 locations().then(ls=>{copy.textContent='Selected: '+locs.map(c=>ls.locations[c]?.label??c).join(' · ')}).catch(()=>{copy.textContent='Selected: '+locs.join(' · ')});
}
setCompassContext({});
