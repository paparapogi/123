const { chromium } = require('playwright');
const callUp = async (page, name) => { await page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name); await page.waitForTimeout(250); if (await page.$('.show')) { await page.click('[data-show=skip]'); await page.waitForTimeout(300); } };   // the first call-up of a night plays a surprise: skip past it
(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const page = await (await browser.newContext({ viewport: { width: 1480, height: 830 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('pamasko-dice:sound', 'off'); if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', JSON.stringify({ state: { v: 1, rev: 1, at: 1, players: [], finale: null }, dirty: false })); });      // an emptied list, not a device new to the game (that one starts with the built-in names)
  await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href); await page.waitForTimeout(700);
  await page.fill('#new-name', 'Tita Luz, Andrea, Tessa, Lola Naty, Tito Manny, Tito Nonoy, Tita Gina, Aida, Tanya, Sandra, Carding');
  await page.press('#new-name', 'Enter'); await page.waitForTimeout(300);
  const chips = await page.locator('.name-chip').allInnerTexts();
  console.log(chips.length === 11 && chips[0] === 'Tita Luz' && chips[10] === 'Carding' ? 'PASS eleven names added in one go, in order' : 'FAIL ' + chips.join('|'));
  await page.fill('#new-name', 'Aida, Kuya Jun, sandra'); await page.press('#new-name', 'Enter'); await page.waitForTimeout(300);
  const note = await page.locator('.error').innerText();
  console.log((await page.locator('.name-chip').count()) === 12 && /Skipped Aida and sandra/.test(note) ? 'PASS duplicates are skipped and reported' : 'FAIL ' + note);
  await page.fill('#new-name', 'Carding'); await page.press('#new-name', 'Enter'); await page.waitForTimeout(200);
  console.log(/Carding is already on the list/.test(await page.locator('.error').innerText()) ? 'PASS a lone duplicate is refused' : 'FAIL');
  const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players.map(p => p.id));
  console.log(new Set(ids).size === ids.length ? 'PASS every player has a distinct id' : 'FAIL ids');
  await callUp(page, "Aida"); await page.click('[data-action=to-roll]'); await page.waitForTimeout(1300);
  await page.screenshot({ path: __dirname + '/out/shots5/08-ready-landscape.png' });
  const back = await page.locator('.roll > .back').boundingBox();
  console.log(back.x < 120 && back.width < 260 ? 'PASS back link sits at the left' : 'FAIL back ' + JSON.stringify(back));
  console.log('errors:', errs.length ? errs.join('; ') : 'none');
  await browser.close();
})();
