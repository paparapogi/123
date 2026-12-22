// The built-in list: a device new to the game starts with it, a deleted list can bring it back
// with one tap, and a names link takes its place. The names themselves are not written here: the
// check only compares what the page shows with itself.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;
const check = (label, ok, detail) => console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail !== undefined && !ok ? ' :: ' + detail : ''}`);
const saved = page => page.evaluate(() => { const j = localStorage.getItem('pamasko-dice:game'); return j ? JSON.parse(j).state : null; });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const device = async () => {       // a new browser context is a device that has never seen the game
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.on('pageerror', e => errors.push(e.message));
    return page;
  };
  const chips = page => page.locator('.name-chip').allInnerTexts();

  const page = await device();
  await page.goto(URL); await page.waitForTimeout(600);
  const first = await chips(page);
  let st = await saved(page);
  check('a device new to the game starts with the built-in list, nobody played', first.length > 1 && new Set(first).size === first.length && !!st && st.players.length === first.length && st.players.every(p => p.status === 'waiting'), first.length);
  check('it opens on the first-player wheel, ready to start', (await page.locator('[data-action=pick]').count()) + (await page.locator('.open-show [data-action=intro]').count()) > 0);

  await page.reload(); await page.waitForTimeout(500);
  check('a refresh adds nobody twice', (await chips(page)).join('|') === first.join('|'));

  // Remove one name: the list is now this device's own, and a refresh leaves it that way.
  await page.click('.host summary');
  await page.evaluate(() => document.querySelector('.manage [data-action=remove]').click()); await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('.manage [data-action=remove]').click()); await page.waitForTimeout(400);
  await page.reload(); await page.waitForTimeout(500);
  check('a name the host removed stays removed', (await chips(page)).join('|') === first.slice(1).join('|'), (await chips(page)).length);

  // Delete everything: the list stays empty, and one tap brings the built-in list back.
  await page.click('.host summary');
  await page.click('[data-action=reset]'); await page.waitForTimeout(600); await page.click('[data-action=reset]'); await page.waitForTimeout(400);
  await page.reload(); await page.waitForTimeout(500);
  const label = (await page.$('[data-action=family]')) ? await page.locator('[data-action=family]').innerText() : '';
  check('a deleted list stays empty, with a button that offers the built-in names', (await chips(page)).length === 0 && label === `Add the family (${first.length} names)`, label);
  await page.click('[data-action=family]'); await page.waitForTimeout(400);
  check('one tap puts the whole built-in list back, in order', (await chips(page)).join('|') === first.join('|') && !(await page.$('[data-action=family]')));

  // A names link on a device new to the game brings its own list instead.
  const other = await device();
  await other.goto(URL + '#names=' + encodeURIComponent('Tita Luz,Andrea,Tessa')); await other.waitForTimeout(600);
  check('a names link on a new device gives exactly the names in the link', (await chips(other)).join('|') === 'Tita Luz|Andrea|Tessa');

  console.log('errors:', errors.length ? errors.join('; ') : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
