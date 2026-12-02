// Exercises the cloud-save path with a stand-in for the shared document store.
const { chromium } = require('playwright');
const callUp = async (page, name) => { await page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name); await page.waitForTimeout(250); if (await page.$('.show')) { await page.click('[data-show=skip]'); await page.waitForTimeout(300); } };   // the first call-up of a night plays a surprise: skip past it
const S = __dirname;
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;
let remote = null;            // JSON string of the shared doc
const pages = [];
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

const mock = () => {
  window.__listeners = [];
  window.__canWrite = window.__canWrite === undefined ? true : window.__canWrite;
  const snap = (json, fromCache) => { const data = json ? JSON.parse(json) : null; return { id: 'state', exists: !!data, data: () => data || undefined, metadata: { fromCache: !!fromCache, hasPendingWrites: false } }; };
  window.__deliver = json => window.__listeners.forEach(fn => fn(snap(json, false)));
  const doc = {
    get: async () => snap(await window.remoteGet(), false),
    set: async data => {
      if (!window.__canWrite) throw { code: 'invalid_argument', message: 'no' };
      if (window.__failWrites) throw { code: 'unavailable', message: 'down' };
      await window.remoteSet(JSON.stringify(data));
    },
    onSnapshot: next => { window.__listeners.push(next); window.remoteGet().then(j => next(snap(j, false))); return () => {}; },
  };
  window.claude = { use: async name => name === 'db' ? { doc: () => doc } : name === 'user' ? { can: async () => window.__canWrite } : null };
};

async function open(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 400, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.exposeFunction('remoteGet', () => remote);
  await page.exposeFunction('remoteSet', json => { remote = json; for (const p of pages) p.evaluate(j => window.__deliver && window.__deliver(j), json).catch(() => {}); });
  if (opts.canWrite === false) await page.addInitScript(() => { window.__canWrite = false; });
  if (opts.local) await page.addInitScript(v => { try { if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', v); } catch (e) {} }, opts.local);
  await page.addInitScript(() => { try { localStorage.setItem('pamasko-dice:sound', 'off'); localStorage.setItem('pamasko-dice:intro-seen', '1'); } catch (e) {} });
  await page.addInitScript(mock);
  await page.goto(URL);
  pages.push(page);
  await page.waitForTimeout(400);
  return page;
}
const pill = p => p.locator('#sync-pill').innerText();
const rev = () => remote ? JSON.parse(remote).rev : null;

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});

  const A = await open(browser);
  check('A: starts saved with an empty game', (await pill(A)) === 'Saved' && remote === null, 'pill=' + await pill(A));
  for (const n of ['Ana', 'Ben', 'Cai']) { await A.fill('#new-name', n); await A.press('#new-name', 'Enter'); }
  await A.waitForTimeout(300);
  check('A: three names reach the shared doc', rev() === 3 && JSON.parse(remote).players.length === 3, 'rev=' + rev());
  await callUp(A, "Ana"); await A.click('[data-action=to-roll]'); await A.click('[data-action=roll] .btn');
  await A.waitForTimeout(150);
  const mid = JSON.parse(remote).players.find(p => p.name === 'Ana');
  check('A: roll is saved the moment it is tapped (before the dice stop)', mid.status === 'rolled' && mid.total >= 70, JSON.stringify(mid.dice));
  for (;;) {      // the roulette may ask for another spin, or hand the dice back for another roll
    await Promise.race([A.waitForSelector('text=Pass it on', { timeout: 40000 }), A.waitForSelector('.spin-btn', { timeout: 40000 }), A.waitForSelector('.roll.is-ready', { timeout: 40000 })]);
    if (await A.$('.spin-btn')) { await A.click('.spin-btn'); await A.waitForTimeout(300); continue; }
    if (await A.$('.roll.is-ready')) { await A.waitForTimeout(400); await A.click('[data-action=roll] .btn'); await A.waitForTimeout(300); continue; }
    break;
  }
  await A.waitForTimeout(600); await A.click('text=Pass it on');
  check('A: pill reads Saved after the roll', (await pill(A)) === 'Saved');

  const B = await open(browser);
  check('B (second device): shows the same record', (await B.locator('.row').count()) === 1 && (await B.locator('.name-chip').count()) === 2);
  await callUp(B, "Ben"); await B.click('[data-action=keep]'); await B.waitForTimeout(500); await B.click('[data-action=keep]');
  await A.waitForTimeout(400);
  check('A: sees the move made on B live', (await A.locator('.row').count()) === 2 && (await A.locator('.name-chip').count()) === 1);

  await A.evaluate(() => { window.__failWrites = true; });
  await A.fill('#new-name', 'Dee'); await A.press('#new-name', 'Enter'); await A.waitForTimeout(300);
  check('A: failed save shows Offline and keeps the change on screen', (await pill(A)) === 'Offline' && (await A.locator('.name-chip').count()) === 2 && JSON.parse(remote).players.length === 3);
  await A.evaluate(() => { window.__failWrites = false; });
  await A.waitForTimeout(4600);
  check('A: retries and saves once the connection is back', (await pill(A)) === 'Saved' && JSON.parse(remote).players.length === 4, 'pill=' + await pill(A));
  await B.waitForTimeout(200);
  check('B: receives the retried change', (await B.locator('.name-chip').count()) === 2);

  const C = await open(browser, { canWrite: false });
  check('C (view-only guest): sees the record, cannot play', (await pill(C)) === 'Watching' && (await C.locator('.row').count()) === 2 && await C.locator('[data-action=pick]').isDisabled());

  const stale = JSON.stringify({ state: { v: 1, rev: 2, at: 1, players: [{ id: 'old1', name: 'Old game', status: 'waiting', faces: null, dice: null, total: null, at: 1 }], finale: null }, dirty: false });
  const D = await open(browser, { local: stale });
  check('D (device with an older copy): takes the newer saved game', (await D.locator('.name-chip').count()) === 2 && !(await D.content()).includes('Old game'));

  const cur = JSON.parse(remote);
  const ahead = JSON.parse(remote); ahead.rev = cur.rev + 3; ahead.players.push({ id: 'new1', name: 'Eli', status: 'waiting', faces: null, dice: null, total: null, at: 2 });
  const E = await open(browser, { local: JSON.stringify({ state: ahead, dirty: true }) });
  await E.waitForTimeout(300);
  check('E (device with unsent moves): sends them up', rev() === cur.rev + 3 && JSON.parse(remote).players.some(p => p.name === 'Eli'));
  await A.waitForTimeout(200);
  check('A: picks those up too', (await A.locator('.name-chip:text-is("Eli")').count()) === 1);

  // reset from A empties everyone
  await A.click('summary'); await A.click('[data-action=reset]'); await A.waitForTimeout(500); await A.click('[data-action=reset]'); await A.waitForTimeout(400);
  check('Reset: clears the shared game on every device', JSON.parse(remote).players.length === 0 && (await B.locator('.name-chip').count()) === 0 && (await B.locator('.row').count()) === 0);

  // extra looks: narrow phone + desktop
  const N = await open(browser, { width: 360 });
  for (const n of ['Lola Nena', 'Tito Boy']) { await N.fill('#new-name', n); await N.press('#new-name', 'Enter'); }
  await callUp(N, "Tito Boy"); await N.waitForTimeout(700);
  await N.screenshot({ path: S + '/out/shots/20-choice-360.png', fullPage: true });
  console.log('360 overflow px:', await N.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  const W = await open(browser, { width: 1200 });
  await W.waitForTimeout(300);
  await W.screenshot({ path: S + '/out/shots/21-home-1200.png' });

  console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
