// Ticket codes: forfait letter + 5 characters that cannot be mistaken for each other (no 0/O, 1/I, 2/Z, 5/S, 8/B).
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), ctx = await b.newContext({ ...devices['Pixel 5'], acceptDownloads: true }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1') || '{}'); d.noProfiles = true; localStorage.setItem('wifizone-v1', JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(900);
  await p.click('nav button[data-v=tix]'); await p.waitForTimeout(400);
  await p.selectOption('#t_f', 'J'); await p.fill('#t_n', '300');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('[data-a=genlot]')]);
  const names = [...require('fs').readFileSync(await dl.path(), 'utf8').matchAll(/add name=(\S+)/g)].map(m => m[1]);
  ok('300 codes in the .rsc', names.length === 300, names.length);
  ok('every code: letter J + 5 characters from the readable alphabet', names.every(c => /^J[ACDFKMPRTXY34679]{5}$/.test(c)), names.find(c => !/^J[ACDFKMPRTXY34679]{5}$/.test(c)));
  ok('none of 0 O 1 I L 8 B E G N W U V H 5 S 2 Z after the letter', names.every(c => !/[0O1IL8BEGNWUVH5S2Z]/.test(c.slice(1))));
  ok('all codes are different', new Set(names).size === 300);
  ok('a wide spread of characters is used (not stuck on a few)', new Set(names.map(c => c.slice(1)).join('')).size >= 16);
  // a new forfait cannot take a confusing letter; a free readable letter is accepted
  await p.click('nav button[data-v=set]'); await p.waitForTimeout(400);
  await p.click('[data-a=newf]'); await p.waitForTimeout(300);
  await p.fill('#f_nom', 'Bonus'); await p.fill('#f_prix', '500'); await p.fill('#f_letter', 'B'); await p.click('dialog #dok'); await p.waitForTimeout(300);
  ok('new forfait with letter B is refused with an explanation', /se confond avec un chiffre/.test(await p.innerText('#f_msg')));
  await p.fill('#f_letter', ''); await p.click('dialog #dok'); await p.waitForTimeout(400);
  const fl = await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).forfaits.find(x => x.nom === 'Bonus'));
  ok('without a letter, the suggested one is readable (not B, I, O, S, Z)', !!fl && /^[ACDEFGHJKLMNPQRTUVWXY]$/.test(fl.letter), fl && fl.letter);
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
