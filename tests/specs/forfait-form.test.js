// Forfait window: every refusal is written inside the window (a toast alone is easy to miss), « 1 jour » is understood,
// and a toast shown while a window is open stays visible above it.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), p = await (await b.newContext({ ...devices['Pixel 5'] })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const SAVE = 'dialog #dok', msg = () => p.innerText('#f_msg'), db = () => p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1') || '{}'); d.noProfiles = true; localStorage.setItem('wifizone-v1', JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(900);
  await p.click('nav button[data-v=set]'); await p.waitForTimeout(400);
  const fill = async o => { for (const [k, v] of Object.entries(o)) await p.fill('#f_' + k, v); };
  await p.click('[data-a=newf]'); await p.waitForTimeout(300);
  await fill({ nom: '', prix: '' }); await p.click(SAVE); await p.waitForTimeout(300);
  ok('missing name and price: told inside the window', /obligatoires/.test(await msg()));
  await fill({ nom: 'Jour', duree: '1 jour', prix: '1250', letter: 'J', profil: 'jour1', limite: '1 jour' }); await p.click(SAVE); await p.waitForTimeout(300);
  ok('letter already taken: the message names the forfait and suggests another letter', /déjà prise par le forfait « Jour »/.test(await msg()) && /par exemple [A-Z]\)/.test(await msg()));
  await fill({ letter: 'D', limite: 'bientot' }); await p.click(SAVE); await p.waitForTimeout(300);
  ok('limit not understood: told inside the window, nothing saved', /non comprise/.test(await msg()) && (await p.$$('[data-a=editf]')).length === 4);
  await fill({ limite: '1 jour' }); await p.click(SAVE); await p.waitForTimeout(500);
  const fl = (await db()).forfaits.find(x => x.profil === 'jour1');
  ok('« 1 jour » is understood and saved as 1d', !!fl && fl.limite === '1d' && fl.letter === 'D', JSON.stringify(fl));
  await p.click('[data-a=newf]'); await p.waitForTimeout(300); await fill({ nom: 'Mois PC', duree: '30 jours', prix: '31200', letter: 'P', profil: 'mois-pc', limite: '30 jours' }); await p.click(SAVE); await p.waitForTimeout(500);
  ok('« 30 jours » becomes 30d', (await db()).forfaits.some(x => x.profil === 'mois-pc' && x.limite === '30d'));
  // a toast shown over an open window is visible (top layer)
  await p.click('[data-a=siteadd]').catch(() => {}); // no manager: the site window opens
  await p.waitForTimeout(300); await p.click('dialog #dok'); await p.waitForTimeout(300);
  const vis = await p.evaluate(() => { const t = document.getElementById('toast'); return { text: t.textContent, open: t.matches(':popover-open'), op: getComputedStyle(t).opacity }; });
  ok('toast shown while a window is open is in the top layer and visible', /nom au site/.test(vis.text) && vis.open && vis.op === '1', JSON.stringify(vis));
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
