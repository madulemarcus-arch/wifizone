// Several sites on one phone: add a site, each keeps its own data, switch back and forth, delete.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), p = await (await b.newContext({ ...devices['Pixel 5'] })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const OKB = 'dialog button[type=submit], dialog .btn:not(.sec):not(.del)', sites = () => p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-sites') || 'null')), db = k => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const k = 'wifizone-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.noProfiles = true; d.name = 'Site A'; d.rate = 1111; localStorage.setItem(k, JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(900);
  await p.goto(BASE + '/index.html?go=set'); await p.waitForTimeout(800);
  ok('Mes sites lists the current site', /mes sites/i.test(await p.innerText('#view')) && /Site A/.test(await p.innerText('#view')));
  await p.click('[data-a=siteadd]'); await p.waitForTimeout(300); await p.click(OKB); await p.waitForTimeout(300);
  ok('a name is required', await p.isVisible('#n_site'));
  await p.fill('#n_site', 'Wifi zone home'); await p.click(OKB); await p.waitForTimeout(1200);
  const r = await sites(); ok('registry: 2 sites, the new one active', r && r.list.length === 2 && r.list[0].name === 'Site A' && r.active === r.list[1].id && r.list[1].name === 'Wifi zone home', JSON.stringify(r));
  const key = 'wifizone-v1-' + r.active, nb = await db(key);
  ok('new site has its own data (name, rate copied, no sales)', nb && nb.name === 'Wifi zone home' && nb.rate === 1111 && !(nb.sales || []).length);
  await p.goto(BASE + '/index.html?go=set'); await p.waitForTimeout(800);
  ok('the new site is the one open', /Wifi zone home/.test(await p.innerText('.hero, #view')));
  await p.evaluate(k => { const d = JSON.parse(localStorage.getItem(k)); d.rate = 2400; localStorage.setItem(k, JSON.stringify(d)); }, key);
  ok('site A data untouched', (await db('wifizone-v1')).rate === 1111 && (await db('wifizone-v1')).name === 'Site A');
  await p.click('[data-a=siteopen]'); await p.waitForTimeout(1200); await p.goto(BASE + '/index.html?go=set'); await p.waitForTimeout(800);
  ok('back on Site A', (await sites()).active === '' && /Site A/.test(await p.innerText('#view')));
  await p.click('[data-a=sitedel]'); await p.waitForTimeout(500);
  const r2 = await sites(); ok('site deleted with its data', r2.list.length === 1 && (await db(key)) === null);
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
