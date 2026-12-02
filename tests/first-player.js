// The first player of the night keeps the 300 and rolls for free.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const S = __dirname + '/out/shotsf';
require('fs').mkdirSync(S, { recursive: true });
const PORT = 8773, URL = `http://127.0.0.1:${PORT}/index.html`;
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + i, name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const callUp = (page, name) => page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);

async function open(browser, size, stateObj, opts = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, reducedMotion: opts.still ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(v => {
    if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', v);
    localStorage.setItem('pamasko-dice:sound', 'off'); localStorage.setItem('pamasko-dice:intro-seen', '1');
    const orig = crypto.getRandomValues.bind(crypto);
    window.__forced = []; window.__banners = [];
    crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('banner')) window.__banners.push(n.textContent.replace(/\s+/g, ' ').trim()); }))).observe(document, { childList: true, subtree: true });
  }, JSON.stringify({ state: stateObj, dirty: false }));
  await page.goto(URL); await page.waitForTimeout(900);
  page.errors = errors;
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state);
  page.banners = () => page.evaluate(() => window.__banners.splice(0));
  page.shot = async name => { await page.screenshot({ path: `${S}/${name}.png` }); const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (o > 0) console.log('OVERFLOW', name, o + 'px'); };
  return page;
}
const upTo = async (page, name, forced) => {            // call them up, choose Kapalaran, set the dice, throw
  await callUp(page, name); await page.waitForTimeout(600);
  await page.click('[data-action=to-roll]'); await page.waitForTimeout(1300);
  await page.evaluate(f => { window.__forced = f; }, forced);
  await page.banners();
  await page.click('.roll-cta [data-action=roll]');
};
const passOn = async page => { await page.waitForSelector('text=Pass it on', { timeout: 40000 }); await page.waitForTimeout(500); };
const wedges = page => page.locator('.wheel-wrap .wedge').evaluateAll(els => els.map(e => [...e.querySelectorAll('text')].map(t => t.textContent).join(' ')));

(async () => {
  const srv = spawn(process.execPath, [require('path').resolve(__dirname, '..', 'serve.mjs'), String(PORT), require('path').resolve(__dirname, '..')], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 900));
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
  const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ');
  try {
    const page = await open(browser, { width: 1480, height: 830 }, seed);

    // ---- before anyone has played ----
    let t = await text(page, '.lobby');
    check('lobby gives nothing away before the first turn', !/keeps the ₱300|rolls for free|bonus/i.test(t) && /Spin for the first player/i.test(t));
    await page.shot('01-lobby');
    await page.evaluate(() => { window.__forced = [1]; });       // the name wheel will land on Andrea
    await page.click('[data-action=pick]'); await page.waitForSelector('.pick', { timeout: 5000 }); await page.waitForTimeout(500);
    t = await text(page, '.pick');
    check('the name wheel gives nothing away either', /Who goes first/i.test(t) && !/keeps the ₱300|rolls for free|bonus/i.test(t));
    await page.shot('02-name-wheel');
    await page.click('button[data-action=pick-spin]');
    // ---- the surprise: the usual question, then the show interrupts itself ----
    await page.waitForSelector('.show', { timeout: 20000 }); await page.waitForTimeout(700);
    const beats = [];
    for (let k = 0; k < 6 && await page.$('.show'); k++) {
      beats.push({ text: (await page.locator('.show-stage').innerText()).replace(/\s+/g, ' '), dark: await page.evaluate(() => document.querySelector('.show').classList.contains('dark')) });
      await page.shot('02b-surprise-' + (k + 1));
      if (k === 0) check('while the surprise plays, nothing is saved and no answer can be given', (await page.locator('.choice').count()) === 0 && (await page.saved()).players.every(p => p.status === 'waiting'));
      await page.click('[data-show=next]'); await page.waitForTimeout(900);
    }
    check('it opens with the usual question', beats.length === 4 && /ANDREA: PERA O KAPALARAN\?/i.test(beats[0].text) && !/both|free|keeps/i.test(beats[0].text), beats.map(b => b.text.slice(0, 60)).join(' | '));
    check('then: but wait', /But wait/i.test(beats[1].text) && beats[1].dark);
    check('then the news: the first player gets both', /A surprise from RJ/i.test(beats[2].text) && /first player gets both/i.test(beats[2].text));
    check('and the punchline: Pera AT Kapalaran', /PERA AT KAPALARAN!/i.test(beats[3].text) && /Andrea keeps the ₱300 and rolls for free/i.test(beats[3].text) && !beats[3].dark);
    await page.waitForSelector('.choice', { timeout: 20000 }); await page.waitForTimeout(1300);
    check('the surprise ends on the first player\'s own screen', !(await page.$('.show')) && (await page.locator('.choice.is-free').count()) === 1);

    // ---- no question for the first player ----
    t = await text(page, '.choice');
    check('first player: Pera AT Kapalaran, not a question', (await page.locator('.choice.is-free').count()) === 1 && /Andrea/i.test(t) && /Pera\s*at\s*Kapalaran!/i.test(t) && !/Kapalaran\?/i.test(t), t.slice(0, 120));
    check('first player: nothing to give up, one button', (await page.locator('[data-action=keep]').count()) === 0 && /Already yours/i.test(t) && /Roll for free/i.test(await page.locator('[data-action=to-roll]').innerText()));
    await page.shot('03-pera-at-kapalaran');
    await page.banners();
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1500);
    let b = await page.banners();
    t = await text(page, '.roll');
    check('the dice stage shows the 300 as already theirs', /already yours/i.test(t) && /₱300/.test(await page.locator('.total-amt').innerText()) && (await page.locator('.total-amt.stake').count()) === 0 && /A free roll\. The ₱300 stays yours/.test(t), t.slice(0, 80));
    check('a banner calls the free roll', b.some(x => /Free roll!/i.test(x) && /Andrea keeps the ₱300 too/.test(x)), b.join(' | '));
    await page.shot('04-free-roll-ready');
    await page.evaluate(() => { window.__forced = [1, 4, 1]; });   // 25 + 90 + 50
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForTimeout(250);
    check('the count starts from the 300', /₱300/.test(await page.locator('.total-amt').innerText()));
    await passOn(page);
    t = await text(page, '.roll');
    check('first player takes home the 300 plus the roll', /₱465/.test(await page.locator('.total-amt').innerText()) && /₱300 kept \+ ₱25 \+ ₱90 \+ ₱50/.test(t) && /RJ pays Andrea ₱465/.test(t), t.slice(0, 200));
    let st = await page.saved();
    const al = st.players.find(p => p.name === 'Andrea');
    check('saved with the bonus', al.status === 'rolled' && al.bonus === 300 && al.total === 465 && al.dice.join() === '25,90,50');
    await page.shot('05-first-result');
    await page.click('text=Pass it on'); await page.waitForTimeout(600);
    t = await text(page, '.record .row');
    check('the record shows the kept 300 beside the dice', /Andrea/.test(t) && /Kept ₱300/.test(t) && /₱465/.test(t), t);
    t = await text(page, '.lobby');
    check('after the first turn the bonus is no longer offered', !/First player keeps/i.test(t) && /Spin for the next player/i.test(t));
    check('host tools spell out what to pay', /First up: kept ₱300, rolled ₱165\. Pay ₱465/.test(await page.locator('.manage').textContent()));
    await page.shot('06-record');

    // ---- everyone after that is asked the usual question ----
    await callUp(page, 'Tessa'); await page.waitForTimeout(700);
    t = await text(page, '.choice');
    check('second player: Pera o Kapalaran, with both buttons', (await page.locator('.choice.is-free').count()) === 0 && /Kapalaran\?/i.test(t) && (await page.locator('[data-action=keep]').count()) === 1);
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1300);
    check('second player gives up the 300 to roll', /giving up/i.test(await text(page, '.roll')) && (await page.locator('.total-amt.stake').count()) === 1);
    await page.evaluate(() => { window.__forced = [0, 0, 2]; });
    await page.click('.roll-cta [data-action=roll]');
    await passOn(page);
    st = await page.saved();
    check('second player gets the roll only', /₱140/.test(await page.locator('.total-amt').innerText()) && st.players.find(p => p.name === 'Tessa').total === 140 && !('bonus' in st.players.find(p => p.name === 'Tessa')));
    await page.click('text=Pass it on'); await page.waitForTimeout(400);
    check('no errors', page.errors.length === 0, page.errors.join('; '));
    await page.context().close();

    // ---- the bonus sits outside a multiplier ----
    const p2 = await open(browser, { width: 1480, height: 830 }, seed);
    await callUp(p2, 'Tita Luz'); await p2.waitForTimeout(700);       // called up by hand: still the first player
    check('called up by hand, the first player gets the same surprise', (await p2.locator('.show').count()) === 1 && (await p2.locator('.choice').count()) === 0);
    await p2.click('[data-show=skip]'); await p2.waitForTimeout(900);
    check('skipping the surprise still lands on Pera AT Kapalaran', (await p2.locator('.choice.is-free').count()) === 1 && !(await p2.$('.show')));
    await p2.click('[data-action=to-roll]'); await p2.waitForTimeout(1400);
    await p2.evaluate(() => { window.__forced = [5, 5, 3]; });         // (50 + 100) x 3
    await p2.banners();
    await p2.click('.roll-cta [data-action=roll]');
    await passOn(p2);
    t = await text(p2, '.roll'); b = await p2.banners();
    check('x3 triples the dice, not the 300: 300 + 450', /₱750/.test(await p2.locator('.total-amt').innerText()) && /₱300 kept \+ \(₱50 \+ ₱100\) × 3/.test(t), t.slice(0, 200));
    check('the banner talks about the dice only', b.some(x => /×3!/.test(x) && /₱150 becomes ₱450/.test(x)), b.join(' | '));
    await p2.shot('07-first-x3');
    await p2.click('text=Pass it on'); await p2.waitForTimeout(400);
    // taking the first turn back makes the next person up the first player again
    await p2.click('.host summary'); await p2.waitForTimeout(200);
    const redo = p2.locator('.manage li', { hasText: 'Tita Luz' }).locator('[data-action=redo]');
    await redo.click(); await p2.waitForTimeout(600);
    await redo.click(); await p2.waitForTimeout(600);
    st = await p2.saved();
    const tl = st.players.find(p => p.name === 'Tita Luz');
    check('redoing the first turn clears its bonus', tl.status === 'waiting' && !('bonus' in tl) && !('rolls' in tl), JSON.stringify(tl));
    check('once the surprise is out, the lobby may say it', /First player keeps the ₱300 and rolls for free/i.test(await text(p2, '.lobby')));
    await callUp(p2, 'Tessa'); await p2.waitForTimeout(600);
    check('with nobody on the record, whoever is up next is the first player, without the surprise replaying', (await p2.locator('.choice.is-free').count()) === 1 && !(await p2.$('.show')));
    // a practice round, cleared: the real night gets its surprise back
    await p2.click('[data-action=to-roll]'); await p2.waitForTimeout(1300);
    await p2.evaluate(() => { window.__forced = [0, 0, 0]; });
    await p2.click('.roll-cta [data-action=roll]');
    await passOn(p2);
    check('that first player takes home 300 + 70', /₱370/.test(await p2.locator('.total-amt').innerText()));
    await p2.click('text=Pass it on'); await p2.waitForTimeout(500);
    const clr = p2.locator('.host [data-action=clear-results]').first();
    await clr.click(); await p2.waitForTimeout(600); await clr.click(); await p2.waitForTimeout(700);
    check('results are cleared', (await p2.saved()).players.every(p => p.status === 'waiting' && !('bonus' in p)));
    check('after clearing results the lobby is quiet about it again', !/keeps the ₱300|rolls for free/i.test(await text(p2, '.lobby')));
    await callUp(p2, 'Andrea'); await p2.waitForTimeout(700);
    check('and the surprise plays again for the new first player', (await p2.locator('.show').count()) === 1 && /ANDREA: PERA O KAPALARAN\?/i.test(await text(p2, '.show-stage')));
    await p2.click('[data-show=skip]'); await p2.waitForTimeout(600);
    check('no errors (2)', p2.errors.length === 0, p2.errors.join('; '));
    await p2.context().close();

    // ---- first player hits the roulette jackpot ----
    const p3 = await open(browser, { width: 412, height: 915 }, seed);
    await callUp(p3, 'Lola Naty'); await p3.waitForTimeout(900);
    await p3.shot('08a-phone-size-surprise');
    for (let k = 0; k < 3; k++) { await p3.click('[data-show=next]'); await p3.waitForTimeout(900); }
    await p3.shot('08b-phone-size-punchline');
    await p3.click('[data-show=next]'); await p3.waitForTimeout(900);
    await p3.shot('08-phone-size-choice');
    await p3.click('[data-action=to-roll]'); await p3.waitForTimeout(1400);
    await p3.evaluate(() => { window.__forced = [0, 0, 4, 3]; });      // roulette -> the bag
    await p3.click('.roll-cta [data-action=roll]');
    await p3.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 }); await p3.waitForTimeout(300);
    check('at the wheel the count holds the 300 and the two dice', /₱370/.test(await p3.locator('.total-amt').innerText()));
    await p3.click('.wheel-wrap .spin-btn');
    await passOn(p3);
    t = await text(p3, '.roll');
    check('first player with the jackpot: 300 + 70 and the bag', /₱370/.test(await p3.locator('.total-amt').innerText()) && /\+ the Mystery Bag/i.test(t) && /₱300 kept \+ ₱20 \+ ₱50 \+ the Jackpot from the roulette/.test(t), t.slice(0, 220));
    await p3.shot('09-phone-size-result');
    check('no errors (3)', p3.errors.length === 0, p3.errors.join('; '));
    await p3.context().close();
  } catch (e) {
    results.push(false); console.log('FAIL crashed: ' + e.message.split('\n')[0]);
  }
  console.log(results.every(Boolean) ? `ALL PASS (${results.length})` : 'SOME FAILED');
  await browser.close(); srv.kill();
})();
