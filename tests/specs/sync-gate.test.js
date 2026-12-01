// A site that is not synchronized is switched off (except for the manager); linking it to its workspace switches it back on. Fictitious names only.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), ctx = await b.newContext({ ...devices['Pixel 5'] }), p = await ctx.newPage(), errs = [];
  await ctx.route('**/rest/v1/rpc/**', route => { const fn = route.request().url().split('/rpc/')[1], J = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (fn === 'cispol_head') return J({ exists: false }); if (fn === 'cispol_push') return J({ ok: true, version: 1 }); route.fulfill({ status: 404, body: '{}' }); });
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const gate = () => p.isVisible('#gate.on'), pin = async d => { for (const c of d) { await p.click('[data-k="' + c + '"]'); await p.waitForTimeout(80); } await p.waitForTimeout(700); };
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  // a phone with a manager and one site that is not synchronized
  await p.evaluate(async () => { const sha = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('wifizone-v1', JSON.stringify({ name: 'Site X', noProfiles: true }));
    localStorage.setItem('wifizone-manager', JSON.stringify({ name: 'Patron', salt: 'sm', hash: await sha('sm:4321') })); sessionStorage.clear(); location.reload(); }); await p.waitForTimeout(1000);
  ok('manager on the phone + site not synchronized: the site is switched off', await gate() && /Site désactivé/.test(await p.innerText('#gate')) && /Site X/.test(await p.innerText('#gate')));
  ok('the gate offers « Relier ce site » and « Je suis le manager »', !!(await p.$('#gate [data-a=syncsetup]')) && !!(await p.$('#gate [data-a=gatemgr]')));
  // linking the site switches it back on
  await p.click('#gate [data-a=syncsetup]'); await p.waitForTimeout(300);
  await p.fill('#y_url', 'https://mock.test'); await p.fill('#y_anon', 'x'); await p.fill('#y_ws', 'site x'); await p.fill('#y_pass', 'phrase-site-123'); await p.click('dialog #dok'); await p.waitForTimeout(1500);
  ok('after linking the site to its workspace, the gate is gone', !(await gate()));
  // unlinking switches it off again; the manager code lets the manager through
  await p.evaluate(() => window.__sync.disconnect()); await p.reload(); await p.waitForTimeout(900);
  ok('not synchronized again: switched off again', await gate());
  await p.click('#gate [data-a=gatemgr]'); await p.waitForTimeout(400); await pin('4321');
  ok('the manager walks in (👑), the gate is gone', !(await gate()) && /👑/.test(await p.innerText('#siteBtn')));
  // the manager's phone shows which sites are switched off, and the manager can turn the rule off
  await p.evaluate(() => { localStorage.setItem('wifizone-v1-s2', JSON.stringify({ name: 'Site Y', noProfiles: true, forfaits: [] })); const r = JSON.parse(localStorage.getItem('wifizone-sites') || '{"active":"","list":[{"id":"","name":""}]}'); if (!r.list.some(x => x.id === 's2')) r.list.push({ id: 's2', name: 'Site Y' }); localStorage.setItem('wifizone-sites', JSON.stringify(r)); location.reload(); }); await p.waitForTimeout(900);
  await p.click('#siteBtn'); await p.waitForTimeout(500);
  ok('the site menu marks the unsynchronized sites', /Non synchronisé/.test(await p.innerText('dialog')) && /Ouvrir pour le relier/.test(await p.innerText('dialog')));
  await p.click('dialog #dno'); await p.waitForTimeout(300);
  await p.click('nav button[data-v=set]'); await p.waitForTimeout(500);
  ok('Réglages → Manager: the rule is on', await p.isChecked('[data-a=syncreq]'));
  await p.click('[data-a=syncreq]'); await p.waitForTimeout(400);
  ok('turning the rule off is remembered on this phone', (await p.evaluate(() => localStorage.getItem('wifizone-requiresync'))) === '0' && !(await p.isChecked('[data-a=syncreq]')));
  await p.evaluate(() => sessionStorage.clear()); await p.reload(); await p.waitForTimeout(900);
  ok('rule off: a site that is not synchronized stays usable', !(await gate()));
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
