// Pomoćna skripta: predlaže kategorije odgovora prema broju pregleda i broju poveznica na hr.wikipedia.org.
// Treba internet (Node 18+). Upotreba:
//   1) u hubu (Pitanja) klikni "Izvezi pitanja" -> pitanja.json
//   2) node wiki-tiers.js pitanja.json [--mix 0.5]
//   3) u hubu "Uvezi pitanja" -> pitanja-wiki.json
// --mix: 0 = samo trenutne kategorije, 1 = samo Wikipedija, zadano 0.5 (da gradivo srednje škole i dalje utječe).
// Odgovori s člankom poredaju se po pregledima i poveznicama pa dobiju kategoriju prema rangu (uz približno istu raspodjelu kao sada);
// odgovori bez članka na hr.wikipedia.org zadržavaju sadašnju kategoriju. Skripta nije testirana s pravim internetom, pregledaj wiki-promjene.txt prije uvoza.
const fs = require('fs');
const IN = process.argv[2], mixI = process.argv.indexOf('--mix'), MIX = mixI > 0 ? Math.max(0, Math.min(1, Number(process.argv[mixI + 1]))) : 0.5;
if (!IN) { console.log('Upotreba: node wiki-tiers.js pitanja.json [--mix 0.5]'); process.exit(1); }
const CACHE = 'wiki-cache.json'; let cache = {}; try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch {}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = { 'user-agent': 'dokle-matematika-tiers/1.0 (skolski projekt)' };
async function jget(u) { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: UA }); if (r.status === 404) return null; if (r.ok) return await r.json(); } catch {} await sleep(500 * (k + 1)); } return null; }
async function score(term) {
  if (term in cache) return cache[term];
  const q = await jget('https://hr.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=linkshere&lhlimit=500&lhnamespace=0&titles=' + encodeURIComponent(term));
  const pg = q && q.query && Object.values(q.query.pages)[0]; let out = null;
  if (pg && !('missing' in pg)) {
    const links = (pg.linkshere || []).length, end = new Date(), st = new Date(end - 365 * 864e5), f = d => d.toISOString().slice(0, 10).replace(/-/g, '') + '00';
    const pv = await jget('https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/hr.wikipedia/all-access/user/' + encodeURIComponent(pg.title.replace(/ /g, '_')) + '/monthly/' + f(st) + '/' + f(end));
    const views = pv && pv.items ? pv.items.reduce((a, x) => a + x.views, 0) : 0;
    out = { title: pg.title, views, links, s: Math.log10(1 + views) + 0.5 * Math.log10(1 + links) };
  }
  cache[term] = out; return out;
}
(async () => {
  const qs = JSON.parse(fs.readFileSync(IN, 'utf8')), rep = [];
  for (const q of qs) {
    if (q.type !== 'open') continue;
    const items = []; q.cats.forEach((g, t) => g.forEach(a => items.push({ a, t })));
    console.log(q.q, '(' + items.length + ' odgovora)');
    for (let i = 0; i < items.length; i += 5) { await Promise.all(items.slice(i, i + 5).map(async it => { it.w = await score(it.a); })); fs.writeFileSync(CACHE, JSON.stringify(cache)); }
    const sizes = q.cats.map(g => g.length), withW = items.filter(x => x.w).sort((a, b) => b.w.s - a.w.s);
    const cnt = Array(7).fill(0); withW.forEach(x => cnt[x.t]++);
    let acc = 0; const lim = cnt.map(c => (acc += c));
    withW.forEach((x, k) => { const tw = lim.findIndex(l => k < l); x.n = Math.max(0, Math.min(6, Math.round((1 - MIX) * x.t + MIX * tw))); });
    items.forEach(x => { if (x.n == null) x.n = x.t; });
    const nc = Array.from({ length: 7 }, () => []);
    items.forEach(x => nc[x.n].push(x.a));
    items.filter(x => x.n !== x.t).forEach(x => rep.push(q.q + '\t' + x.a + '\t' + (x.t + 1) + ' -> ' + (x.n + 1) + '\t' + (x.w ? x.w.views + ' pregleda, ' + x.w.links + ' poveznica' : '')));
    q.cats = nc;
  }
  fs.writeFileSync('pitanja-wiki.json', JSON.stringify(qs, null, 1)); fs.writeFileSync('wiki-promjene.txt', rep.join('\n'));
  console.log('Gotovo: pitanja-wiki.json (uvezi u hubu) i wiki-promjene.txt (popis promjena: ' + rep.length + ').');
})();
