// Manager: one PIN on the phone that opens every site; a gérant only sees his own site; a new site is entirely new.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
// Fictitious PINs only: the repository is public.
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), p = await (await b.newContext({ ...devices['Pixel 5'] })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const OKB = 'dialog button[type=submit], dialog .btn:not(.sec):not(.del)', pin = async d => { for (const c of d) { await p.click('[data-k="' + c + '"]'); await p.waitForTimeout(80); } await p.waitForTimeout(700); };
  const sites = () => p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-sites') || 'null')), txt = sel => p.innerText(sel);
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(async () => { const sha = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(b => b.toString(16).padStart(2, '0')).join('');
    const k = 'wifizone-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.name = 'Site A'; d.noProfiles = false; d.users = [{ id: 'g1', name: 'Chef', role: 'gerant', salt: 'sg1', hash: await sha('sg1:1234'), ts: 1 }, { id: 'g2', name: 'Chef2', role: 'gerant', salt: 'sg2', hash: await sha('sg2:2222'), ts: 2 }, { id: 'v1', name: 'Vend', role: 'vendeur', salt: 'sv', hash: await sha('sv:3333'), ts: 3 }];
    localStorage.setItem('wifizone-requiresync', '0'); // these sites are not synchronized: this test is about the manager, not about the gate
    localStorage.setItem(k, JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(1000);
  await pin('1234'); await p.click('nav button[data-v=set]'); await p.waitForTimeout(500);
  ok('before any manager: Réglages offers « Créer le manager » and the sites list', /Créer le manager/.test(await txt('#view')) && /mes sites/i.test(await txt('#view')));
  // the manager's PIN cannot be a profile PIN of this phone
  await p.click('[data-a=mgrset]'); await p.waitForTimeout(300); await p.fill('#u_pin', '1234'); await p.fill('#u_pin2', '1234'); await p.click(OKB); await p.waitForTimeout(500);
  ok('manager PIN equal to a profile PIN is refused', /déjà celui d'un profil/.test(await txt('dialog')));
  await p.fill('#m_name', 'Patron'); await p.fill('#u_pin', '4321'); await p.fill('#u_pin2', '4321'); await p.click(OKB); await p.waitForTimeout(700);
  ok('manager created and connected (👑 in the header)', /👑/.test(await txt('#siteBtn')) && !!(await p.evaluate(() => localStorage.getItem('wifizone-manager'))));
  ok('the manager record is device-only: not among the site profiles', !(await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).users.some(u => /Patron/.test(u.name)))));
  // the manager adds a site: entirely new, opens without the Bienvenue screen
  await p.click('[data-a=siteadd]'); await p.waitForTimeout(300); await p.fill('#n_site', 'Wifi zone home'); await p.click(OKB); await p.waitForTimeout(1500);
  const r = await sites(), key = 'wifizone-v1-' + r.active, nb = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  ok('new site: nothing copied (no profile, no forfait) and the manager walks in without the Bienvenue screen', r.list.length === 2 && (nb.users || []).length === 0 && (nb.forfaits || []).length === 0 && !(await p.isVisible('#lock.on')));
  ok('manager can set up the new site: Réglages shows « Profils » and the ticket tools', await (async () => { await p.click('nav button[data-v=tix]'); await p.waitForTimeout(600); return /Générer des tickets/i.test(await txt('#view')); })());
  // a gérant of site A must not see the other sites
  await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('wifizone-sites')); r.active = ''; localStorage.setItem('wifizone-sites', JSON.stringify(r)); sessionStorage.removeItem('wifizone-mgr'); });
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(800);
  ok('manager session ended: the sign-in pad is back', await p.isVisible('#lock.on'));
  await pin('1234'); await p.click('nav button[data-v=set]'); await p.waitForTimeout(500);
  ok('gérant: no « Mes sites » list in Réglages, no 👑', !/mes sites/i.test(await txt('#view')) && !/👑/.test(await txt('#siteBtn')) && !/Wifi zone home/.test(await txt('#view')));
  await p.click('#siteBtn'); await p.waitForTimeout(400);
  ok('gérant touching the site name is asked for the manager code', /manager/i.test(await txt('#lock')));
  await pin('0000'); ok('wrong manager code is refused', /incorrect/.test(await txt('#lock')));
  await pin('4321'); await p.waitForTimeout(400);
  ok('right manager code: the list shows both sites', /Site A/.test(await txt('dialog')) && /Wifi zone home/.test(await txt('dialog')));
  await p.click('dialog [data-a=siteopen]'); await p.waitForTimeout(1500);
  ok('opened the other site as manager, still signed in (no pad)', (await sites()).active === r.active && !(await p.isVisible('#lock.on')) && /👑/.test(await txt('#siteBtn')));
  // a vendeur's phone: the manager code turns the session into the manager's (every right, not only the site list)
  await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('wifizone-sites')); r.active = ''; localStorage.setItem('wifizone-sites', JSON.stringify(r)); sessionStorage.clear(); });
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(800); await pin('3333');
  ok('vendeur: no Réglages tab', (await p.$$('nav button[data-v=set]')).length === 0);
  await p.click('#siteBtn'); await p.waitForTimeout(400); await pin('4321'); await p.waitForTimeout(400);
  ok('manager code typed on a vendeur session: signed in as the manager (Réglages available, 👑)', (await p.$$('nav button[data-v=set]')).length === 1 && /👑/.test(await txt('#siteBtn')));
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
