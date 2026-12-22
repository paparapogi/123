// A link can carry the list of names to another device: Host tools shows it, and a device that
// opens it gets the names once, unless a show is already under way there.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny'];
const check = (label, ok, detail) => console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail !== undefined && !ok ? ' :: ' + detail : ''}`);
const saved = page => page.evaluate(() => { const j = localStorage.getItem('pamasko-dice:game'); return j ? JSON.parse(j).state : null; });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const device = async () => {       // a browser of its own, with an emptied list (a device new to the game starts with the built-in names: see family.js)
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { try { if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', JSON.stringify({ state: { v: 1, rev: 1, at: 1, players: [], finale: null }, dirty: false })); } catch (e) { /* no storage on a blank page */ } });
    await page.route(/cdn\.jsdelivr\.net/, r => r.abort());      // the QR drawing comes from the internet; the address is the part under test
    return page;
  };

  // The first device: type the names, then ask Host tools for the link.
  const big = await device();
  await big.goto(URL); await big.waitForTimeout(500);
  await big.fill('#new-name', names.join(', ')); await big.click('#add-form [type=submit]'); await big.waitForTimeout(300);
  await big.click('.host summary');
  check('Host tools offers a link for another device, closed at first', (await big.locator('[data-action=names-link]').innerText()) === 'Show the link' && !(await big.$('#names-url')));
  await big.click('[data-action=names-link]'); await big.waitForTimeout(300);
  const link = await big.locator('#names-url').innerText();
  check('the link is this game\'s address with the names after a #', link.startsWith(URL + '#names=') && decodeURIComponent(link.split('#names=')[1]) === names.join(','), link);
  check('nothing of the names is in the part a web server would see', !/[?]/.test(link));

  // A second device opens the link.
  const tablet = await device();
  await tablet.goto(link); await tablet.waitForTimeout(600);
  let st = await saved(tablet);
  check('the second device starts with the same names, in order', (await tablet.locator('.name-chip').allInnerTexts()).join('|') === names.join('|') && st.players.every(p => p.status === 'waiting'));
  check('it says where they came from, and the address is cleaned', /5 names came with the link/.test(await tablet.locator('body').innerText()) && !(await tablet.evaluate(() => location.hash)));
  await tablet.reload(); await tablet.waitForTimeout(500);
  check('a refresh keeps the names and adds nothing twice', (await tablet.locator('.name-chip').count()) === names.length);

  // Opening a link in a tab that already shows the game only adds the missing names.
  await tablet.goto(URL + '#names=' + encodeURIComponent('Andrea, Carding ,  Tita   Luz')); await tablet.waitForTimeout(600);
  st = await saved(tablet);
  check('a link adds only the names that are missing, tidied up', st.players.length === names.length + 1 && st.players[names.length].name === 'Carding', st.players.map(p => p.name).join('|'));

  // Once a turn has been played, a link changes nothing.
  await tablet.evaluate(() => { const o = JSON.parse(localStorage.getItem('pamasko-dice:game')); Object.assign(o.state.players[0], { status: 'kept', total: 300, r: 4 }); o.state.rev += 1; localStorage.setItem('pamasko-dice:game', JSON.stringify(o)); });
  await tablet.goto('about:blank');
  await tablet.goto(URL + '#names=' + encodeURIComponent('Somebody New')); await tablet.waitForTimeout(600);
  st = await saved(tablet);
  check('with the show under way, a link leaves the list alone', st.players.length === names.length + 1 && st.players.some(p => p.status !== 'waiting') && !st.players.some(p => p.name === 'Somebody New'));

  // The dice phone's own address is not a names link.
  const junk = await device();
  await junk.goto(URL + '#names='); await junk.waitForTimeout(500);
  check('an empty link adds nobody', (await junk.locator('.name-chip').count()) === 0);

  console.log('errors:', errors.length ? errors.join('; ') : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
