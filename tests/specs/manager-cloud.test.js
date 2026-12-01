// Manager space: one workspace + phrase brings every site to any phone. Two phones talk to a fake Supabase kept in memory. Fictitious names and phrases only.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errs = [], WS = {};
  const mock = async route => {
    const fn = route.request().url().split('/rpc/')[1]; let q = {}; try { q = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    const J = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }), w = WS[q.p_ws];
    if (w && w.token !== q.p_token) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'forbidden' }) });
    if (fn === 'cispol_head') return J(w ? { exists: true, version: w.version } : { exists: false });
    if (fn === 'cispol_pull') return J({ exists: true, version: w.version, blob: w.blob });
    if (fn === 'cispol_push') { if (!w) { WS[q.p_ws] = { token: q.p_token, version: 1, blob: q.p_blob }; return J({ ok: true, version: 1 }); } if (w.version !== q.p_base) return J({ ok: false, version: w.version }); w.version++; w.blob = q.p_blob; return J({ ok: true, version: w.version }); }
    route.fulfill({ status: 404, body: '{}' });
  };
  const phone = async name => { const c = await b.newContext({ ...devices['Pixel 5'] }); await c.route('**/rest/v1/rpc/**', mock); const p = await c.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); p.on('dialog', d => d.accept()); return p; };
  const reg = p => p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-sites') || 'null')), SAVE = 'dialog #dok';
  // ---- phone A: two sites already synced, then the manager space is activated
  const A = await phone('A'); await A.goto(BASE + '/index.html'); await A.waitForTimeout(500);
  await A.evaluate(() => { localStorage.setItem('wifizone-v1', JSON.stringify({ name: 'Site Tatu', noProfiles: true })); localStorage.setItem('wifizone-v1-s2', JSON.stringify({ name: 'Site Malweka', noProfiles: true, forfaits: [] })); localStorage.setItem('wifizone-sites', JSON.stringify({ active: '', list: [{ id: '', name: 'Site Tatu' }, { id: 's2', name: 'Site Malweka' }] })); location.reload(); }); await A.waitForTimeout(900);
  await A.evaluate(() => window.__sync.connect({ url: 'https://mock.test', anon: 'x', ws: 'wifi-tatu', pass: 'phrase-tatu-123' }));
  await A.evaluate(() => { const r = JSON.parse(localStorage.getItem('wifizone-sites')); r.active = 's2'; localStorage.setItem('wifizone-sites', JSON.stringify(r)); location.reload(); }); await A.waitForTimeout(900);
  await A.evaluate(() => window.__sync.connect({ url: 'https://mock.test', anon: 'x', ws: 'wifi-malweka', pass: 'phrase-malw-456' }));
  await A.evaluate(() => { const r = JSON.parse(localStorage.getItem('wifizone-sites')); r.active = ''; localStorage.setItem('wifizone-sites', JSON.stringify(r)); location.reload(); }); await A.waitForTimeout(900);
  await A.click('nav button[data-v=set]'); await A.waitForTimeout(400);
  await A.click('[data-a=mgrset]'); await A.waitForTimeout(300); await A.fill('#m_name', 'Patron'); await A.fill('#u_pin', '4321'); await A.fill('#u_pin2', '4321'); await A.click(SAVE); await A.waitForTimeout(700);
  ok('before activation the manager card offers « Activer l\'espace manager »', /Activer l'espace manager/.test(await A.innerText('#view')));
  await A.click('[data-a=mcon]'); await A.waitForTimeout(300);
  await A.fill('#mc_ws', 'manager-test'); await A.fill('#mc_pass', 'court'); await A.click(SAVE); await A.waitForTimeout(400);
  ok('a phrase under 8 characters is refused', /au moins 8 caractères/.test(await A.innerText('#mc_msg')));
  await A.fill('#mc_pass', 'phrase-manager-789'); await A.click(SAVE); await A.waitForTimeout(1500);
  ok('manager space created on the server', !!WS['manager-test'] && WS['manager-test'].version >= 1);
  ok('the list is encrypted: no site name or workspace readable in the stored blob', !Buffer.from(WS['manager-test'].blob, 'base64').toString('latin1').includes('wifi-tatu') && !WS['manager-test'].blob.includes('Tatu'));
  ok('the card shows the manager space', /manager-test/.test(await A.innerText('#view')));
  // ---- phone B: brand new, signs in as manager
  const B = await phone('B'); await B.goto(BASE + '/index.html'); await B.waitForTimeout(900);
  ok('new phone: Bienvenue offers « Je suis le manager »', /Bienvenue/.test(await B.innerText('#lock')) && !!(await B.$('[data-k="w:mclogin"]')));
  await B.click('[data-k="w:mclogin"]'); await B.waitForTimeout(400);
  const fillB = async o => { for (const [k, v] of Object.entries(o)) await B.fill('#ml_' + k, v); };
  await fillB({ url: 'https://mock.test', anon: 'x', ws: 'manager-test', pass: 'mauvaise-phrase-0', pin: '5678', pin2: '5678' }); await B.click(SAVE); await B.waitForTimeout(800);
  ok('wrong manager phrase is refused', /incorrecte/.test(await B.innerText('#ml_msg')));
  await fillB({ ws: 'inconnu', pass: 'phrase-manager-789' }); await B.click(SAVE); await B.waitForTimeout(800);
  ok('unknown manager space is refused', /Aucun espace manager/.test(await B.innerText('#ml_msg')));
  await fillB({ ws: 'manager-test', pin2: '1111' }); await B.click(SAVE); await B.waitForTimeout(500);
  ok('two different PINs are refused', /différents/.test(await B.innerText('#ml_msg')));
  await fillB({ pin2: '5678' }); await B.click(SAVE); await B.waitForTimeout(2500);
  const r = await reg(B), cfgs = await B.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('wifizone-sync-')).map(k => JSON.parse(localStorage.getItem(k)).ws).sort());
  ok('the two sites are back on the new phone, each with its sync config', r && r.list.length === 2 && JSON.stringify(cfgs) === JSON.stringify(['wifi-malweka', 'wifi-tatu']), JSON.stringify({ r, cfgs }));
  ok('the empty first site of the new phone is gone', !r.list.some(x => x.id === ''));
  ok('the manager is signed in (👑), no Bienvenue, a manager PIN exists on this phone', /👑/.test(await B.innerText('#siteBtn')) && !(await B.isVisible('#lock.on')) && !!(await B.evaluate(() => localStorage.getItem('wifizone-manager'))));
  await B.click('#siteBtn'); await B.waitForTimeout(500);
  ok('the site menu lists both sites', /Site Tatu/.test(await B.innerText('dialog')) && /Site Malweka/.test(await B.innerText('dialog')));
  const sum = await B.evaluate(() => window.__sync.now()); ok('the opened site synchronises with its own workspace (no error)', !/erreur|Hors/i.test(String(sum)), sum);
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
