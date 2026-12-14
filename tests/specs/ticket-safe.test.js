// Safe tickets: alphabet without look-alikes, length, uniqueness, minimum distance, lot statuses, .rsc / verification files, print lock, code search, old lots.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), ctx = await b.newContext({ ...devices['Pixel 5'], acceptDownloads: true }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1') || '{}'); d.noProfiles = true; localStorage.setItem('wifizone-v1', JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(900);
  await p.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints++; window.__sheet = document.getElementById('planche').innerHTML; }; });

  // ---- pure logic: alphabet, length, uniqueness, minimum distance
  const u = await p.evaluate(() => {
    const T = window.WZTK, out = {}; out.alpha = T.ALPHA;
    const old = ['JKT7RX', 'JA3M9P', 'JAAA11']; const codes = T.makeCodes('J', 2000, old);
    out.n = codes.length; out.uniq = new Set(codes).size; out.len = codes.every(c => c.length === 6); out.prefix = codes.every(c => c[0] === 'J');
    out.tails = [...new Set(codes.map(c => c.slice(1)).join(''))].sort().join('');
    const all = [...old, ...codes]; let minD = 9; // minimum Hamming distance between any two codes (brute force on 400 of them + the old ones)
    const sample = [...old, ...codes.slice(0, 400)]; for (let i = 0; i < sample.length; i++) for (let j = i + 1; j < sample.length; j++) { let d = 0; for (let k = 0; k < 6; k++) if (sample[i][k] !== sample[j][k]) d++; if (d < minD) minD = d; }
    out.minD = minD; out.hitOld = codes.some(c => old.includes(c));
    // a code one character away from an old one is refused: with a one-letter pool this must still never be produced
    const ix = T.codeIndex(['JKT7RX']); out.near1 = ix.near('JKT7RY') && ix.near('JKT7RX') && ix.near('AKT7RX') && !ix.near('JKT7AA');
    // crypto source, not Math.random
    const src = T.makeCodes.toString(); out.crypto = /crypto\.getRandomValues/.test(src) && !/Math\.random/.test(src);
    return out; });
  ok('alphabet is exactly ACDFKMPRTXY34679', u.alpha === 'ACDFKMPRTXY34679', u.alpha);
  ok('2000 codes generated, 6 characters, forfait letter first', u.n === 2000 && u.len && u.prefix);
  ok('the 5 characters come only from the safe alphabet (no 0 O 1 I L 8 B E G N W U V H 5 S 2 Z)', [...u.tails].every(c => 'ACDFKMPRTXY34679'.includes(c)) && !/[01OILBEGNWUVH58SZ2]/.test(u.tails), u.tails);
  ok('the whole alphabet gets used', u.tails.length === 16, u.tails);
  ok('all codes are different and never equal to an old code', u.uniq === 2000 && !u.hitOld);
  ok('minimum distance: any two codes differ by at least 2 characters (old codes included)', u.minD >= 2, u.minD);
  ok('index: a code one character away from a known code is detected, a far one is not', u.near1);
  ok('generation uses crypto.getRandomValues, never Math.random', u.crypto);

  // ---- old data: a code from an old lot blocks its neighbours, in any lot
  await p.evaluate(() => { const k = 'wifizone-v1', d = JSON.parse(localStorage.getItem(k)); d.lots = [{ id: 'L1', ts: 1, fid: 'J', n: 1, dest: 'app' }]; d.tickets = [{ id: 'JKT7RX', code: 'JKT7RX', ts: 1, fid: 'J', lot: 'L1', status: 'sold', saleId: 'S1', soldAt: 2 }, { id: 'JGE8N5', code: 'JGE8N5', ts: 2, fid: 'J', lot: 'L1', status: 'stock' }]; localStorage.setItem(k, JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(900);
  await p.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints++; window.__sheet = document.getElementById('planche').innerHTML; }; });
  await p.click('nav button[data-v=tix]'); await p.waitForTimeout(400);

  // ---- lot of 300: file names, .rsc format, verification file
  await p.selectOption('#t_f', 'J'); await p.fill('#t_n', '300');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('[data-a=genlot]')]);
  const name = dl.suggestedFilename(), rsc = fs.readFileSync(await dl.path(), 'utf8');
  const day = new Date(), ymd = '' + day.getFullYear() + String(day.getMonth() + 1).padStart(2, '0') + String(day.getDate()).padStart(2, '0'), lotId = 'J-' + ymd + '-01';
  ok('file name: lot-J-<date>-01.rsc, no space, accent or parenthesis', name === `lot-${lotId}.rsc` && /^[A-Za-z0-9._-]+$/.test(name), name);
  ok('the .rsc is pure ASCII', /^[\x0a\x20-\x7e]*$/.test(rsc));
  const lines = rsc.split('\n').filter(l => l.startsWith(':do {'));
  ok('one line per ticket (300), exact format, code = name = password, no comment', lines.length === 300 && lines.every(l => /^:do \{\/ip hotspot user add name=(J[ACDFKMPRTXY34679]{5}) password=\1 profile=Jour-24H\} on-error=\{:put "deja present: \1"\}$/.test(l)) && !/comment/.test(rsc), lines[0]);
  const codes = lines.map(l => /name=(\S+)/.exec(l)[1]);
  ok('no code equal to, or one character from, the old lot codes', codes.every(c => !['JKT7RX', 'JGE8N5'].some(o => { let d = 0; for (let i = 0; i < 6; i++) if (o[i] !== c[i]) d++; return d <= 1; })));
  ok('the .rsc ends with the lot check (counts the tickets present)', /:foreach c in=\$codes[^\n]*MANQUANT[^\n]*\n:put \("Lot J-\d{8}-01 : "\.\$ok\."\/"\.\[:len \$codes\]\." presents"\)\n$/.test(rsc));
  // the page: lot is « généré », print button locked with its reason, no sale yet
  await p.waitForTimeout(300);
  let v = await p.innerText('#view');
  ok('lot card shows the id and the status « généré »', v.includes(lotId) && /généré/.test(v));
  // paper lot: print locked until verified
  await p.selectOption('#t_dest', 'paper'); await p.selectOption('#t_f', 'V'); await p.fill('#t_n', '5');
  const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('[data-a=genlot]')]); const rsc2 = fs.readFileSync(await dl2.path(), 'utf8');
  const lot2 = 'V-' + ymd + '-01'; await p.waitForTimeout(300);
  const pb = await p.$(`[data-a=lotprint][data-v="${lot2}"]`);
  ok('print button of an unverified lot is disabled and explains why', !!pb && await pb.isDisabled() && /Impression bloquée/.test(await p.innerText('#view')));
  await p.evaluate(id => { document.querySelector(`[data-a=lotprint][data-v="${id}"]`).disabled = false; document.querySelector(`[data-a=lotprint][data-v="${id}"]`).click(); }, lot2); await p.waitForTimeout(400);
  ok('even forced, nothing is printed before verification', await p.evaluate(() => window.__prints) === 0);
  // verification: wrong results are refused, N/N is accepted
  await p.click(`[data-a=lotverif][data-v="${lot2}"]`); await p.waitForTimeout(300);
  const [vl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.click('#vf_dl')]); const vtxt = fs.readFileSync(await vl.path(), 'utf8');
  ok('verification file: verif-lot-<id>.rsc with the codes list and the count line', vl.suggestedFilename() === `verif-lot-${lot2}.rsc` && /^:local codes \{"V[A-Z0-9]{5}"(;"V[A-Z0-9]{5}"){4}\}\n:local ok 0\n:foreach c in=\$codes do=\{:if \(\[:len \[\/ip hotspot user find where name=\$c\]\]>0\) do=\{:set ok \(\$ok\+1\)\} else=\{:put \("MANQUANT: "\.\$c\)\}\}\n:put \("Lot /.test(vtxt), vl.suggestedFilename());
  const c5 = [...vtxt.matchAll(/"(V[A-Z0-9]{5})"/g)].map(m => m[1]);
  const tryPaste = async t => { await p.fill('#vf_txt', t); await p.click('#dok'); await p.waitForTimeout(300); return (await p.evaluate(() => document.querySelector('dialog').open)) ? await p.innerText('#vf_msg') : 'ACCEPTED'; };
  ok('4/5 is refused and names the missing code', /4\/5/.test(await tryPaste(`MANQUANT: ${c5[0]}\nLot ${lot2} : 4/5 presents`)) && /\b4\/5\b/.test(await p.innerText('#vf_msg')) && (await p.innerText('#vf_msg')).includes(c5[0]));
  ok('a result of another lot is refused', /pas du lot/.test(await tryPaste(`Lot V-19990101-01 : 5/5 presents`)));
  ok('garbage is refused', /non reconnu/.test(await tryPaste('ok')));
  ok('wrong total (6/6 for a lot of 5) is refused', /le lot en a 5/.test(await tryPaste(`Lot ${lot2} : 6/6 presents`)));
  ok('5/5 verifies the lot', await tryPaste(`Lot ${lot2} : 5/5 presents`) === 'ACCEPTED');
  await p.waitForTimeout(300); v = await p.innerText('#view');
  ok('status becomes « importé (vérifié) »', /importé \(vérifié\)/.test(v));
  const pb2 = await p.$(`[data-a=lotprint][data-v="${lot2}"]`);
  ok('print is now allowed', !(await pb2.isDisabled()));
  await p.click(`[data-a=lotprint][data-v="${lot2}"]`); await p.waitForTimeout(600);
  const sheet = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__sheet; return { prints: window.__prints, n: d.querySelectorAll('.tk').length, txt: d.textContent, code: d.querySelector('.tk-code').textContent, qrs: [...d.querySelectorAll('svg.tk-qr')].length }; });
  ok('printed once, 5 tickets with a QR each', sheet.prints === 1 && sheet.n === 5 && sheet.qrs === 5);
  ok('ticket: code in two groups of 3, forfait, duration, price, 1 ticket = 1 appareil, address, both WhatsApp numbers, lot', /^V[A-Z0-9]{2} [A-Z0-9]{3}$/.test(sheet.code) && /Visiteur · .*500/.test(sheet.txt) && /Durée : 6 heures/.test(sheet.txt) && /1 ticket = 1 appareil/.test(sheet.txt) && /wifi\.cispol/.test(sheet.txt) && /\+243 896 008 038/.test(sheet.txt) && /\+243 972 949 977/.test(sheet.txt) && new RegExp('Lot ' + lot2).test(sheet.txt), sheet.txt);
  ok('status becomes « imprimé »', /imprimé/.test(await p.innerText('#view')));
  const css = await p.evaluate(() => [...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => r.cssText).join('\n'));
  ok('code printed in Courier New bold, 20 pt', /\.tk-code[^}]*Courier New/.test(css) && /\.tk-code[^}]*20pt/.test(css) && /\.tk-code[^}]*(700|bold)/.test(css));
  const qrUrl = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1')); return d.loginHost; });
  ok('login address defaults to wifi.cispol', qrUrl === 'wifi.cispol', qrUrl);

  // ---- the first lot becomes sellable only after verification
  const sellable = async () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1')); const ok = l => d.lots.find(x => x.id === l).imported !== false && !d.lots.find(x => x.id === l).noSell; return d.tickets.filter(t => t.status === 'stock' && ok(t.lot)).length; });
  ok('stock: only the old « stock » ticket and the verified lot are sellable (1 + 5)', await sellable() === 6, await sellable());
  await p.click(`[data-a=lotverif][data-v="${lotId}"]`); await p.waitForTimeout(300);
  ok('full 300/300 verifies the first lot', await tryPaste(`Lot ${lotId} : 300/300 presents`) === 'ACCEPTED');
  ok('now 306 sellable', await sellable() === 306);

  // ---- old lots: marked « ne plus vendre », nothing deleted
  await p.waitForTimeout(300);
  ok('banner offers to stop selling the old lot', /ancien\(s\) lot\(s\) contiennent des caractères qui se confondent/.test(await p.innerText('#view')));
  const before = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1')); return [d.tickets.length, d.lots.length]; });
  await p.click('[data-a=oldall]'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1')); return { n: [d.tickets.length, d.lots.length], noSell: d.lots.filter(l => l.noSell).map(l => l.id), stock: d.tickets.filter(t => t.status === 'stock' && !(d.lots.find(l => l.id === t.lot).noSell) && d.lots.find(l => l.id === t.lot).imported !== false).length }; });
  ok('old lot marked « ne plus vendre », nothing deleted', after.noSell.join() === 'L1' && after.n[0] === before[0] && after.n[1] === before[1]);
  ok('its ticket is no longer in the sellable stock', after.stock === 305, after.stock);
  ok('the lot shows « ancien lot – ne plus vendre » and can be put back on sale', /ancien lot – ne plus vendre/.test(await p.innerText('#view')) && !!(await p.$('[data-a=lotnosell][data-v=L1]')));

  // ---- « Retrouver un code »
  const find = async q => { await p.fill('#fc_q', q); await p.waitForTimeout(250); return p.innerText('#fc_res'); };
  let r = await find('jkt 7rx');
  ok('search: exact ticket (typed in lowercase with a space) with lot, forfait and status', /Ce ticket existe/.test(r) && /JKT 7RX/.test(r) && /Jour/.test(r) && /lot L1/.test(r) && /Vendu/.test(r), r);
  r = await find('JKT7RY'); ok('search: one character different', /Codes proches/.test(r) && /JKT 7RX/.test(r) && /un seul caractère différent/.test(r), r);
  r = await find('JKT7R'); ok('search: one character missing', /JKT 7RX/.test(r) && /il manque un caractère/.test(r), r);
  r = await find('JKT7RXA'); ok('search: one character too many', /JKT 7RX/.test(r) && /en trop/.test(r), r);
  r = await find('JGG8W5'); ok('search: G/E and W/N confusions find JGE8N5', /JGE 8N5/.test(r) && /ressemblent/.test(r), r);
  r = await find('QQQQQQ'); ok('search: nothing matches → clear message', /Ce code n'a jamais été généré par CISPOLstore/.test(r), r);
  // pure function checks on all families
  const fam = await p.evaluate(() => { const T = window.WZTK, L = c => [{ code: c, lot: 'x' }], hit = (q, c) => { const r = T.findCode(q, L(c)); return !!r.exact || r.close.length > 0; }; return [['E', 'G'], ['N', 'W'], ['U', 'V'], ['U', 'H'], ['V', '4'], ['8', 'B'], ['0', 'O'], ['1', 'I'], ['5', 'S'], ['2', 'Z']].map(([a, b]) => hit('J' + a + 'AAAA'.slice(0, 4) + 'X', 'J' + b + 'AAAA'.slice(0, 4) + 'X')); });
  ok('search: every look-alike family is recognised (E↔G N↔W U↔V↔H↔4 8↔B 0↔O 1↔I 5↔S 2↔Z)', fam.every(Boolean), fam.join());

  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
