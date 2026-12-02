// Loads the family roster the way the live page receives it, plays a practice round, then clears results.
const { chromium } = require('playwright');
const callUp = async (page, name) => { await page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name); await page.waitForTimeout(250); if (await page.$('.show')) { await page.click('[data-show=skip]'); await page.waitForTimeout(300); } };   // the first call-up of a night plays a surprise: skip past it
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy', 'Tita Gina', 'Aida', 'Tanya', 'Sandra', 'Carding'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + String(i + 1).padStart(2, '0'), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let remote = JSON.stringify(seed);
  await page.exposeFunction('remoteGet', () => remote);
  await page.exposeFunction('remoteSet', j => { remote = j; });
  await page.addInitScript(() => {
    const snap = j => { const d = j ? JSON.parse(j) : null; return { exists: !!d, data: () => d || undefined, metadata: { fromCache: false } }; };
    const doc = { get: async () => snap(await window.remoteGet()), set: async d => window.remoteSet(JSON.stringify(d)), onSnapshot: next => { window.remoteGet().then(j => next(snap(j))); return () => {}; } };
    window.claude = { use: async n => n === 'db' ? { doc: () => doc } : n === 'user' ? { can: async () => true } : null };
  });
  await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href);
  await page.waitForTimeout(600);
  const chips = await page.locator('.name-chip').allInnerTexts();
  console.log('roster shown:', chips.join(', '));
  console.log(chips.join('|') === names.join('|') ? 'PASS seeded roster appears in order' : 'FAIL roster');

  await callUp(page, "Aida"); await page.click('[data-action=to-roll]'); await page.click('[data-action=roll] .btn');
  for (;;) {      // the roulette may ask for another spin, or hand the dice back for another roll
    await Promise.race([page.waitForSelector('text=Pass it on', { timeout: 40000 }), page.waitForSelector('.spin-btn', { timeout: 40000 }), page.waitForSelector('.roll.is-ready', { timeout: 40000 })]);
    if (await page.$('.spin-btn')) { await page.click('.spin-btn'); await page.waitForTimeout(300); continue; }
    if (await page.$('.roll.is-ready')) { await page.waitForTimeout(400); await page.click('[data-action=roll] .btn'); await page.waitForTimeout(300); continue; }
    break;
  }
  await page.waitForTimeout(600); await page.click('text=Pass it on');
  await callUp(page, "Lola Naty"); await page.click('[data-action=keep]'); await page.waitForTimeout(500); await page.click('[data-action=keep]');
  await page.click('[data-action=start-finale]'); await page.waitForTimeout(500); await page.click('[data-action=start-finale]');
  await page.waitForTimeout(600); await page.click('[data-show=skip]'); await page.waitForTimeout(2500); await page.click('.finale .back');
  console.log((await page.locator('.row').count()) === 2 ? 'PASS practice round recorded' : 'FAIL practice');

  await page.click('summary'); await page.click('[data-action=clear-results]'); await page.waitForTimeout(500); await page.click('[data-action=clear-results]');
  await page.waitForTimeout(300);
  const after = JSON.parse(remote);
  const ok = (await page.locator('.row').count()) === 0 && (await page.locator('.name-chip').count()) === 11
    && after.finale === null && after.players.length === 11 && after.players.every(p => p.status === 'waiting' && p.dice === null && p.total === null);
  console.log(ok ? 'PASS clear results keeps all 11 names, wipes turns and finale' : 'FAIL clear');
  await page.screenshot({ path: __dirname + '/out/shots/30-family.png', fullPage: true });
  console.log('errors:', errors.length ? errors.join('; ') : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
