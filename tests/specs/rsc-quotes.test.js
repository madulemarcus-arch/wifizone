// A profile name with a space ("30 jours") is quoted in the .rsc, and file names carry no space or accent. Fictitious data only.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), p = await (await b.newContext({ ...devices['Pixel 5'], acceptDownloads: true })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const OKB = 'dialog button[type=submit], dialog .btn:not(.sec):not(.del)';
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const k = 'wifizone-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.noProfiles = true; localStorage.setItem('wifizone-requiresync', '0'); localStorage.setItem(k, JSON.stringify(d)); });
  await p.goto(BASE + '/index.html?go=set'); await p.waitForTimeout(800);
  await p.click('[data-a=editf]'); await p.waitForTimeout(300);
  await p.fill('#f_nom', 'Mois été'); await p.fill('#f_profil', '30 jours'); await p.fill('#f_limite', '30d'); await p.click(OKB); await p.waitForTimeout(400);
  const fid = await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).forfaits[0].id);
  ok('a profile with a space is accepted', await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).forfaits[0].profil) === '30 jours');
  await p.goto(BASE + '/index.html?go=tix'); await p.waitForTimeout(800);
  await p.selectOption('#t_f', fid); await p.fill('#t_n', '2');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('[data-a=genlot]')]);
  const lines = require('fs').readFileSync(await dl.path(), 'utf8').split('\n').filter(l => l.startsWith(':do {/ip hotspot user add'));
  ok('the profile is quoted: profile="30 jours" limit-uptime=30d', lines.length === 2 && lines.every(l => / profile="30 jours" limit-uptime=30d\} on-error=\{:put "deja present: [A-Z0-9]+"\}$/.test(l)), lines[0]);
  ok('file name without space or accent', /^lot-[A-Z]-\d{8}-01\.rsc$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
