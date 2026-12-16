// The gérant picks, in the import window, the site that receives the tickets: the app switches to it and each site keeps its own stock. Fictitious codes only.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), p = await (await b.newContext({ ...devices['Pixel 5'] })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1') || '{}'); d.noProfiles = true; d.name = 'Site A'; localStorage.setItem('wifizone-v1', JSON.stringify(d));
    localStorage.setItem('wifizone-sites', JSON.stringify({ active: '', list: [{ id: '', name: 'Site A' }, { id: 'b', name: 'Site B' }] }));
    localStorage.setItem('wifizone-v1-b', JSON.stringify({ ...d, name: 'Site B', noProfiles: true, tickets: [], lots: [] })); location.reload(); }); await p.waitForTimeout(1000);
  await p.click('nav button[data-v=tix]'); await p.waitForTimeout(400); await p.click('[data-a=impopen]'); await p.waitForTimeout(300);
  ok('the window offers both sites, the open one selected', (await p.$$('#im_site option')).length === 2 && await p.inputValue('#im_site') === '');
  await p.selectOption('#im_site', 'b'); await p.waitForTimeout(1800);
  ok('after the switch the app shows Tickets of Site B and the window is open again', /Site B/.test(await p.innerText('#siteBtn')) && await p.isVisible('#im_txt') && await p.inputValue('#im_site') === 'b');
  await p.fill('#im_txt', 'KP4821ZA\nMT9034QB\nRX5512LD'); await p.selectOption('#im_f', 'J'); await p.waitForTimeout(300); await p.click('#dok'); await p.waitForTimeout(500);
  const A = await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1'))), B = await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1-b')));
  ok('the 3 tickets went to Site B only', B.tickets.length === 3 && B.lots.length === 1 && (A.tickets || []).length === 0 && (A.lots || []).length === 0);
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
