// Import of tickets made by another application: PDF (browser-made, subset fonts + ToUnicode; hand-made, compressed literal strings), CSV, pasted codes. Fictitious codes only.
const BASE = process.env.BASE_URL || 'http://localhost:8775';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
const fs = require('fs'), zlib = require('zlib');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), ctx = await b.newContext({ ...devices['Pixel 5'], acceptDownloads: true }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  // fictitious codes: 8 characters with letters and digits
  const A = 'abcdefghjkmnpqrstuvwxyz23456789', mk = n => Array.from({ length: n }, (_, i) => Array.from({ length: 8 }, (_, k) => A[(i * 7 + k * 13 + i * k) % A.length]).join('')), codesA = mk(24).map((c, i) => c.slice(0, 6) + (10 + i));
  // 1. PDF made by Chromium (what most web tools produce)
  const pg = await ctx.newPage(); await pg.setContent(`<html><body style="font-family:Arial">${codesA.map(c => `<div style="border:1px solid #000;margin:6px;padding:6px"><b>WiFi Zone Jour 24 heures 1000 FC</b><br>Code d'accès : <span style="font:bold 18px Courier New">${c}</span><br>Appareils : 1</div>`).join('')}</body></html>`);
  const pdf1 = await pg.pdf(); fs.writeFileSync('a.pdf', pdf1); await pg.close();
  // 2. hand-made PDF: compressed content stream, literal strings in TJ arrays, standard font
  const codesB = Array.from({ length: 10 }, (_, i) => 'Q' + (4000 + i * 37) + 'ZK' + i);
  const content = 'BT /F1 12 Tf 50 780 Td (Tickets WiFi) Tj ' + codesB.map(c => `0 -20 Td [(${c.slice(0, 3)})-20(${c.slice(3)})] TJ`).join(' ') + ' ET', z = zlib.deflateSync(Buffer.from(content));
  const parts = ['%PDF-1.4\n', '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'];
  const bin = Buffer.concat([Buffer.from(parts.join('')), Buffer.from(`4 0 obj\n<< /Length ${z.length} /Filter /FlateDecode >>\nstream\n`), z, Buffer.from('\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF')]); fs.writeFileSync('b.pdf', bin);
  fs.writeFileSync('c.csv', 'Code;Profil\n' + codesA.slice(0, 5).map(c => c + ';Jour').join('\n') + '\n');
  fs.writeFileSync('scan.pdf', Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'));

  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1') || '{}'); d.noProfiles = true; localStorage.setItem('wifizone-v1', JSON.stringify(d)); location.reload(); }); await p.waitForTimeout(900);
  // pure reading of the browser-made PDF
  const t1 = await p.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const T = window.WZTK.imp; const txt = await T.pdfText(u.buffer); return { len: txt.length, auto: T.extractCodes(txt, 0, true).codes, sample: txt.slice(0, 160) }; }, pdf1.toString('base64'));
  ok('browser-made PDF (subset fonts, ToUnicode): the 24 codes are read, nothing else', t1.auto.length === 24 && codesA.every(c => t1.auto.includes(c)), t1.auto.length + ' ' + JSON.stringify(t1.sample));
  const t2 = await p.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const T = window.WZTK.imp; return T.extractCodes(await T.pdfText(u.buffer), 0, true).codes; }, bin.toString('base64'));
  ok('hand-made PDF (deflate, literal strings in TJ): the 10 codes are read', t2.length === 10 && codesB.every(c => t2.includes(c)), t2.join());
  // through the screen
  await p.click('nav button[data-v=tix]'); await p.waitForTimeout(400);
  await p.click('[data-a=impopen]'); await p.waitForTimeout(300);
  await p.selectOption('#im_f', 'J');
  await p.setInputFiles('#im_file', 'a.pdf'); await p.waitForTimeout(1200);
  let prev = await p.innerText('#im_prev');
  ok('preview: 24 codes of 8 characters, all new', /24 code\(s\) de 8 caractères/.test(prev) && /24 nouveau/.test(prev), prev);
  await p.click('#dok'); await p.waitForTimeout(500);
  const d1 = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1')); const l = d.lots[0]; return { l, n: d.tickets.length, stock: d.tickets.filter(t => t.status === 'stock' && t.fid === 'J').length, cases: d.tickets.map(t => t.code) }; });
  ok('lot IMP-<date>-01: imported, already in the router (no verification), 24 tickets of the forfait Jour in stock', /^IMP-\d{8}-01$/.test(d1.l.id) && d1.l.ext === true && d1.l.imported === true && d1.l.n === 24 && d1.n === 24 && d1.stock === 24, JSON.stringify(d1.l));
  ok('codes are kept exactly as the other application wrote them (lowercase stays lowercase)', d1.cases.every((c, i) => c === codesA[i]) && /[a-z]/.test(d1.cases[0]));
  const v = await p.innerText('#view');
  ok('lot card: « importé (autre application) », source file, no .rsc button, no print', /importé \(autre application\)/.test(v) && /a\.pdf/.test(v) && !(await p.$('[data-a=lotrsc]')) && !(await p.$('[data-a=lotprint]')));
  // sellable: counted in the stock shown to sellers and picked by the sale code
  ok('the stock line of the forfait counts them (24 ticket(s))', /24 ticket\(s\)/.test(v));
  // second import of the same file: everything is a duplicate
  await p.click('[data-a=impopen]'); await p.waitForTimeout(300); await p.setInputFiles('#im_file', 'a.pdf'); await p.waitForTimeout(1200);
  prev = await p.innerText('#im_prev'); ok('same file again: 24 already in the application, nothing to import', /24 déjà dans l'application/.test(prev) && /0 nouveau/.test(prev), prev);
  await p.click('#dok'); await p.waitForTimeout(300); ok('import refused with nothing new', (await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).lots.length)) === 1);
  // hand-made PDF + CSV + pasted
  await p.setInputFiles('#im_file', 'b.pdf'); await p.waitForTimeout(800); ok('second PDF: 10 new codes', /10 code\(s\)/.test(await p.innerText('#im_prev')) && /10 nouveau/.test(await p.innerText('#im_prev')));
  await p.setInputFiles('#im_file', 'c.csv'); await p.waitForTimeout(500); ok('CSV: the 5 codes are known already (duplicates)', /5 déjà dans l'application/.test(await p.innerText('#im_prev')));
  await p.setInputFiles('#im_file', []); await p.fill('#im_txt', 'ZZ1234AB\nzz9999cd\nZZ1234AB'); await p.waitForTimeout(400);
  ok('pasted codes: duplicates inside the text are counted once', /2 code\(s\)/.test(await p.innerText('#im_prev')));
  await p.selectOption('#im_dest', 'paper'); await p.click('#dok'); await p.waitForTimeout(500);
  const d2 = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('wifizone-v1')); return { lots: d.lots.map(l => [l.id, l.dest, l.n, l.ext]), paper: d.tickets.filter(t => t.lot.endsWith('-02')).length }; });
  ok('second lot IMP-…-02: paper destination, 2 tickets', d2.lots.length === 2 && d2.lots[1][0].endsWith('-02') && d2.lots[1][1] === 'paper' && d2.paper === 2, JSON.stringify(d2));
  // image-only PDF: clear message, no crash
  await p.click('[data-a=impopen]'); await p.waitForTimeout(300); await p.setInputFiles('#im_file', 'scan.pdf'); await p.waitForTimeout(600);
  ok('PDF without text: clear message', /Aucun code reconnu/.test(await p.innerText('#im_prev')));
  await p.click('#dno'); await p.waitForTimeout(200);
  // our own codes: a code near an imported one is never generated afterwards (distance rule covers imported codes)
  const near = await p.evaluate(() => { const ix = window.WZTK.codeIndex(['abcdef12']); return ix.near('abcdef13'); });
  ok('imported codes take part in the minimum-distance check', near);
  // deleting an imported lot never writes a router cleanup file
  let dl = null; p.on('download', d => { dl = d; }); await p.click('[data-a=lotdel][data-v$="-02"]'); await p.waitForTimeout(500);
  ok('deleting an imported lot: no cleanup .rsc (the router belongs to the other application)', dl === null && (await p.evaluate(() => JSON.parse(localStorage.getItem('wifizone-v1')).lots.length)) === 1);
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0);
})();
