// Runs on Vercel at every deploy (see vercel.json). index.html stays the only file to edit.
// From the CARS list in index.html it makes, in dist/:
//   - the homepage with the car cards already drawn, so they show at once and Google can follow them
//   - one page per car at /cars/<name>, with its own title, description, price data and photos
//   - sitemap.xml
// If something is wrong with the list, this stops the deploy and the live site stays as it was.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SITE = 'https://www.classicflips.com', ROOT = __dirname, OUT = path.join(ROOT, 'dist');
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const fail = m => { console.error('BUILD STOPPED: ' + m); process.exit(1); };
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Run the page's own script without a browser, to reuse its car list and card design.
const scripts = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const main = scripts.find(t => t.includes('var CARS ='));
if (!main) fail('no CARS list found in index.html');
const noop = () => {};
const doc = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop };
const ctx = { document: doc, navigator: {}, location: { hash: '' }, addEventListener: noop, setTimeout: noop, setInterval: noop, clearInterval: noop, console };
ctx.window = ctx;
vm.runInNewContext(main, ctx, { filename: 'index.html' });
const CARS = ctx.CARS;
if (!CARS.length) fail('the CARS list is empty');

const swap = (html, from, to, what) => { if (!html.includes(from)) fail('could not find ' + what); return html.replace(from, () => to); };
const cut = (html, a, b, to, what) => {
  const i = html.indexOf(a), j = html.indexOf(b, i);
  if (i < 0 || j < 0) fail('could not find ' + what);
  return html.slice(0, i) + to + html.slice(j);
};
const fill = (html, id, inner) => {
  const re = new RegExp('(<([a-z0-9]+)[^>]*\\bid="' + id + '"[^>]*>)[\\s\\S]*?(</\\2>)');
  if (!re.test(html)) fail('could not find #' + id);
  return html.replace(re, (m, a, t, c) => a + inner + c);
};
const ld = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const exists = u => /^https?:/.test(u) || fs.existsSync(path.join(ROOT, u));

const urls = new Set();
CARS.forEach(c => {
  const u = ctx.carUrl(c);
  if (urls.has(u)) fail('two cars share the address ' + u);
  if (!c.name || !(c.bid > 0)) fail('a car has no name or price: ' + c.id);
  urls.add(u);
});
const photosOf = c => {
  const list = c.photos || Object.keys(ctx.PHOTOS).filter(k => k.replace(/\d+$/, '') === c.id && k !== c.id).map(k => ctx.PHOTOS[k]);
  list.forEach(u => { if (!exists(u)) fail('missing photo ' + u + ' for ' + c.name); });
  return list;
};
const abs = u => /^https?:/.test(u) ? u : SITE + u;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const f of fs.readdirSync(ROOT)) {
  if (['dist', 'build-pages.js', 'vercel.json', 'node_modules', '.vercel', 'api'].includes(f)) continue;
  fs.cpSync(path.join(ROOT, f), path.join(OUT, f), { recursive: true });
}

// ---- Homepage ----
const gridRe = /(<div class="grid" id="carGrid"[^>]*>)\s*(<\/div>)/;
if (!gridRe.test(src)) fail('could not find the car grid');
let home = src.replace(gridRe, (m, a, b) => a + CARS.map(ctx.cardHTML).join('') + b);
home = fill(home, 'cnt', '(' + CARS.length + ')');
home = cut(home, '<div class="page" id="page-auction">', '<div class="page" id="page-dashboard">', '', 'the car page section');
home = swap(home, '</head>', ld({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: CARS.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: ctx.carFullName(c), url: SITE + ctx.carUrl(c) })) }) + '\n</head>', 'head');
fs.writeFileSync(path.join(OUT, 'index.html'), home);

// ---- One page per car ----
const footer = (src.match(/<footer[\s\S]*?<\/footer>/) || fail('could not find the footer'))[0];
const carsStart = src.indexOf('var CARS = ['), carsEnd = src.indexOf('\n];', carsStart) + 3;
let shell = src.slice(0, carsStart) + '/*CARS*/' + src.slice(carsEnd);
shell = cut(shell, '<main class="page active" id="page-home">', '<div class="page" id="page-auction">', '', 'the homepage section');
shell = cut(shell, '<div class="page" id="page-dashboard">', '<!-- ', '<!--FOOT-->\n', 'the dashboard section');
shell = swap(shell, '<div class="page" id="page-auction">', '<main class="page active" id="page-auction">', 'the car section');
shell = shell.replace(/<script type="application\/ld\+json">[^\n]*"FAQPage"[^\n]*<\/script>\n/, '');
shell = shell.replace(/<link rel="preload" as="image"[^>]*>\n/, '').replace(/<meta name="(?:keywords|twitter:title|twitter:description|twitter:image)"[^>]*>\n/g, '');
shell = shell.replace(/<meta property="og:[^>]*>\n/g, '').replace(/<link rel="alternate" hreflang[^>]*>\n/g, '');

CARS.forEach(c => {
  const name = ctx.carFullName(c), url = SITE + ctx.carUrl(c), price = ctx.fmtPrice(c.bid), photos = photosOf(c);
  const first = c.photos ? ctx.imgSize(photos[0], 1600, 1200) : photos[0];
  const title = name + ' for Sale, ' + price + ' | Classic Flips';
  let desc = (c.desc || name).replace(/\s+/g, ' ');
  if (desc.length > 155) desc = desc.slice(0, 152).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '...';
  const make = (c.sub || '').split(' \u00b7 ')[1] || '', year = ctx.carYear(c), spec = c.specs || {};
  const miles = /^([\d,]+) (mi|km)(?: \(stated by seller\))?$/.exec(spec.Mileage || '');
  const car = {
    '@context': 'https://schema.org', '@type': 'Car', name, url, description: c.desc || name,
    image: photos.slice(0, 8).map(abs), brand: { '@type': 'Brand', name: make }, vehicleModelDate: year || undefined,
    itemCondition: 'https://schema.org/UsedCondition', color: spec.Colour,
    vehicleEngine: spec.Engine ? { '@type': 'EngineSpecification', name: spec.Engine } : undefined,
    vehicleTransmission: spec.Transmission,
    mileageFromOdometer: miles ? { '@type': 'QuantitativeValue', value: +miles[1].replace(/,/g, ''), unitCode: miles[2] === 'mi' ? 'SMI' : 'KMT' } : undefined,
    offers: { '@type': 'Offer', price: c.bid, priceCurrency: 'USD', availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/UsedCondition', url }
  };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Cars for sale', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name }] };
  let h = shell.replace('/*CARS*/', () => 'var CARS = [\n  ' + JSON.stringify(c).replace(/</g, '\\u003c') + '\n];');
  h = h.replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + esc(title) + '</title>');
  h = h.replace(/<meta name="description"[^>]*>/, () => '<meta name="description" content="' + esc(desc) + '">');
  h = h.replace(/<link rel="canonical"[^>]*>/, () => '<link rel="canonical" href="' + url + '">');
  h = swap(h, '</head>', [
    ['og:title', name + ' for sale, ' + price], ['og:description', desc], ['og:url', url], ['og:type', 'website'], ['og:site_name', 'Classic Flips'], ['og:image', abs(first)], ['og:image:alt', name]
  ].map(m => '<meta property="' + m[0] + '" content="' + esc(m[1]) + '">').join('\n') +
    '\n<link rel="preload" as="image" href="' + esc(first) + '" fetchpriority="high">\n' + ld(car) + '\n' + ld(crumbs) +
    '\n<script>window.CAR_ID=' + JSON.stringify(c.id) + ';</script>\n</head>', 'head');
  h = h.replace(/(<img class="auc-bg"[^>]*src=")[^"]*/, (m, a) => a + first);
  h = h.replace(/<img class="auc-main-img"[^>]*>/, () => '<img class="auc-main-img' + (c.dealer ? ' dl' : '') + '" id="aucImg" alt="' + esc(name) + '" src="' + esc(first) + '" fetchpriority="high">');
  h = fill(h, 'aucThumbs', photos.map((u, i) => '<div class="auc-thumb' + (i ? '' : ' active') + '"><img src="' + esc(c.photos ? ctx.imgSize(u, 320, 240) : u) + '" alt="' + esc(name) + ' photo ' + (i + 1) + '" loading="lazy" width="80" height="56"></div>').join('')); 
  h = fill(h, 'aucMeta', esc(c.sub)); h = fill(h, 'aucTitle', esc(name)); h = fill(h, 'aucCountry', esc(c.country));
  h = fill(h, 'aucTags', (c.tags || []).map(t => '<span class="card-tag" style="font-size:13px;padding:5px 12px">' + esc(t) + '</span>').join(''));
  h = h.replace('class="auc-gauge" id="aucGauge"', 'class="auc-gauge' + (c.sc ? '' : ' unscored') + '" id="aucGauge"');
  h = fill(h, 'aucGaugeLabel', c.sc ? 'AI Flip Score' : 'Good to know');
  h = fill(h, 'aucScoreNum', c.sc ? String(c.sc) : ''); h = fill(h, 'aucScoreDesc', c.sc ? esc(ctx.scoreDesc(c.sc)) : '');
  h = fill(h, 'aucWhy', (c.why || []).map(t => '<li>' + esc(t) + '</li>').join(''));
  h = fill(h, 'aucDesc', esc(c.desc));
  h = fill(h, 'aucSpecs', Object.keys(spec).map(k => '<div><div style="color:var(--muted2);font-size:11px;text-transform:uppercase;letter-spacing:.06em">' + esc(k) + '</div><div style="color:var(--text)">' + esc(spec[k]) + '</div></div>').join(''));
  h = fill(h, 'aucPrice', price); h = fill(h, 'aucBids', esc(c.bids)); h = fill(h, 'aucTime', esc(c.time));
  const more = CARS.filter(o => o !== c).sort((a, b) => (b.cat === c.cat) - (a.cat === c.cat)).slice(0, 3);
  h = swap(h, '<!--FOOT-->', '<section aria-label="More cars for sale" style="max-width:1200px;margin:0 auto"><h2 style="font-family:var(--serif);font-size:26px;padding:24px 24px 0">More cars for sale</h2><div class="grid" role="list">' + more.map((o, i) => ctx.cardHTML(o, i + 1)).join('') + '</div></section>\n' + footer + '\n</main>\n', 'footer spot');
  h = h.replace(/href="#listings"([^>]*)>Skip to cars for sale/, 'href="#page-auction"$1>Skip to the car');
  const dir = path.join(OUT, ctx.carUrl(c)); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), h);
});

// ---- Sitemap and "not found" page ----
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + [SITE + '/', ...[...urls].map(u => SITE + u)].map(u => '  <url><loc>' + u + '</loc></url>').join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(OUT, '404.html'), '<!DOCTYPE html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | Classic Flips</title><body style="background:#09090B;color:#F0F4F0;font-family:sans-serif;text-align:center;padding:20vh 24px"><h1>This car is no longer listed</h1><p>It may have sold.</p><p><a style="color:#C9A84C" href="/#listings">See cars for sale</a></p></body></html>');
console.log('Built the homepage and ' + CARS.length + ' car pages.');
