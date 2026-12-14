// Optional « limite d'uptime » per forfait: written as limit-uptime=… in the .rsc, absent when empty, invalid text refused.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), ctx = await b.newContext({ ...devices['Pixel 5'], acceptDownloads: true }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const k = 'wifizone-v1', db = JSON.parse(localStorage.getItem(k) || '{}'); db.noProfiles = true; localStorage.setItem(k, JSON.stringify(db)); location.reload(); }); await p.waitForTimeout(900);
  await p.goto(BASE + '/index.html?go=set'); await p.waitForTimeout(800);
  // edit the first forfait: profile jour1 + limit 1d
  await p.click('[data-a=editf]'); await p.waitForTimeout(300);
  await p.fill('#f_profil', 'jour1'); await p.fill('#f_limite', '1x'); await p.click('dialog button[type=submit], dialog .btn:not(.sec):not(.del)'); await p.waitForTimeout(300);
  ok('invalid limit is refused', await p.isVisible('#f_limite'));
  await p.fill('#f_limite', ' 1D '); await p.click('dialog button[type=submit], dialog .btn:not(.sec):not(.del)'); await p.waitForTimeout(400);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).forfaits[0]);
  ok('limit saved normalised (1d) with the profile', saved.limite === '1d' && saved.profil === 'jour1', JSON.stringify(saved));
  // generate a lot and read the .rsc
  await p.goto(BASE + '/index.html?go=tix'); await p.waitForTimeout(800);
  await p.selectOption('#t_f', saved.id); await p.fill('#t_n', '2');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('[data-a=genlot]')]);
  const txt = require('fs').readFileSync(await dl.path(), 'utf8'), lines = txt.split('\n').filter(l => l.startsWith(':do {/ip hotspot user add'));
  ok('.rsc has 2 lines with profile=jour1 limit-uptime=1d', lines.length === 2 && lines.every(l => / profile=jour1 limit-uptime=1d\} on-error=/.test(l)), lines[0]);
  // a forfait with no limit: no limit-uptime
  await p.goto(BASE + '/index.html?go=set'); await p.waitForTimeout(800);
  await p.click('[data-a=editf]'); await p.waitForTimeout(300); await p.fill('#f_limite', ''); await p.click('dialog button[type=submit], dialog .btn:not(.sec):not(.del)'); await p.waitForTimeout(400);
  await p.goto(BASE + '/index.html?go=tix'); await p.waitForTimeout(800); await p.selectOption('#t_f', saved.id); await p.fill('#t_n', '1');
  const [d2] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('[data-a=genlot]')]);
  ok('empty limit: no limit-uptime in the .rsc', !/limit-uptime/.test(require('fs').readFileSync(await d2.path(), 'utf8')));
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
