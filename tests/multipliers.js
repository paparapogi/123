// The new sides: x2 and x3 on die 3, and a roulette of the bag, 1,000, 500, x4, x5, spin again, roll again.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const S = __dirname + '/out/shotsx';
require('fs').mkdirSync(S, { recursive: true });
const PORT = 8772, URL = `http://127.0.0.1:${PORT}/index.html`;
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => (name === 'Tito Nonoy' ? { id: 'fam' + i, name, status: 'kept', faces: null, dice: null, total: 300, r: 4, at: i } : { id: 'fam' + i, name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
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
  try {
    const page = await open(browser, { width: 1480, height: 830 }, seed);

    // ---- the legend ----
    await callUp(page, 'Tita Luz'); await page.waitForTimeout(700);
    await page.click('.sides-info summary'); await page.waitForTimeout(300);
    const chipsOf = (pg, k) => pg.locator('.legend li').nth(k).locator('.how .chip').allTextContents().then(a => a.map(x => x.trim()).join(','));
    check('legend: die 3 is 0, 50, x2, x3, Roulette, 1,000', (await chipsOf(page, 2)) === '₱0,₱50,×2,×3,Roulette,₱1,000', await chipsOf(page, 2));
    check('legend: the roulette holds 1,000, x4, Spin again, Jackpot, 500, x5, Roll again', (await chipsOf(page, 3)) === '₱1,000,×4,Spin again,Jackpot,₱500,×5,Roll again', await chipsOf(page, 3));
    check('legend explains the multipliers', /multiply what the first two dice add up to/.test(await page.locator('.sides-info').innerText()));
    await page.shot('01-choice-legend');
    await page.click('[data-action=home]'); await page.waitForTimeout(400);

    // ---- x2 on the last die ----
    await upTo(page, 'Tita Luz', [0, 0, 2]);
    await passOn(page);
    let t = (await page.locator('.roll').innerText()).replace(/\s+/g, ' ');
    let b = await page.banners();
    check('x2: 20 + 50 doubled is 140', /₱140/.test(await page.locator('.total-amt').innerText()) && /\(₱20 \+ ₱50\) × 2/.test(t) && /Doubled by the last die/.test(t) && /RJ pays Tita Luz ₱140/.test(t), t.slice(0, 160));
    check('x2: the screen flashes it', b.some(x => /×2!/.test(x) && /₱70 becomes ₱140/.test(x)), b.join(' | '));
    check('x2: the die shows the side it landed on', (await page.locator('.die').nth(2).locator('.readout').innerText()).trim() === '×2');
    await page.shot('02-x2-result');
    await page.click('text=Pass it on'); await page.waitForTimeout(500);
    check('x2: the record shows the multiplier chip', /×2/.test(await page.locator('.record .row', { hasText: 'Tita Luz' }).innerText()));

    // ---- x3 ----
    await upTo(page, 'Andrea', [5, 5, 3]);
    await page.waitForTimeout(2300); await page.shot('03-x3-rolling');
    await passOn(page);
    t = (await page.locator('.roll').innerText()).replace(/\s+/g, ' ');
    check('x3: 50 + 100 tripled is 450', /₱450/.test(await page.locator('.total-amt').innerText()) && /\(₱50 \+ ₱100\) × 3/.test(t) && /Tripled by the last die/.test(t), t.slice(0, 160));
    await page.click('text=Pass it on'); await page.waitForTimeout(400);

    // ---- roulette: spin again, then roll again, then x5 ----
    // dice 20/50/roulette; wheel wedge 2 = spin again; of the six left, wedge 5 = roll again; dice 50/100/roulette; of the five left, wedge 4 = x5
    await upTo(page, 'Tessa', [0, 0, 4, 2, 5, 5, 5, 4, 4]);
    await page.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 }); await page.waitForTimeout(300);
    let w = await wedges(page);
    check('the wheel opens with all seven wedges', w.join(',') === '₱1,000,×4,SPIN AGAIN,JACKPOT,₱500,×5,ROLL AGAIN', w.join(','));
    check('everything was drawn and saved at the throw', await page.saved().then(s => { const p = s.players.find(x => x.name === 'Tessa'); return p.status === 'rolled' && p.total === 750 && p.rolls.length === 2 && p.rolls[0].spins.map(x => x.won).join() === 'again,reroll' && p.rolls[1].spins[0].won === 'x5' && p.wheel.won === 'x5' && p.dice.join() === '50,100,spin'; }));
    await page.shot('04-wheel-seven');
    await page.banners();
    await page.click('.wheel-wrap .spin-btn');
    await page.waitForFunction(() => window.__banners.some(x => /Spin again!/.test(x)), null, { timeout: 20000 });
    await page.waitForTimeout(500); await page.shot('05-spin-again');
    check('spin again: the turn is not over', !(await page.$('text=Pass it on')));
    await page.waitForSelector('.wheel-wrap .spin-btn', { timeout: 10000 }); await page.waitForTimeout(300);
    w = await wedges(page);
    check('spin again: the wheel comes back without that wedge', w.join(',') === '₱1,000,×4,JACKPOT,₱500,×5,ROLL AGAIN', w.join(','));
    await page.shot('06-wheel-six');
    await page.click('.wheel-wrap .spin-btn');
    await page.waitForFunction(() => window.__banners.some(x => /Roll again!/.test(x)), null, { timeout: 20000 });
    await page.waitForSelector('.roll.is-ready', { timeout: 10000 }); await page.waitForTimeout(700);
    t = (await page.locator('.roll').innerText()).replace(/\s+/g, ' ');
    check('roll again: the dice come back, with no way to back out', /Roll again!/i.test(t) && /the roulette says/i.test(t) && /This roll is the one that counts/.test(t) && !(await page.$('.roll .back')) && (await page.locator('.roll .die').count()) === 3, t.slice(0, 200));
    await page.shot('07-roll-again');
    await page.banners();
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 }); await page.waitForTimeout(300);
    w = await wedges(page);
    check('second roll hits the roulette again: five wedges left', w.join(',') === '₱1,000,×4,JACKPOT,₱500,×5', w.join(','));
    check('second roll starts counting from its own dice', /50/.test(await page.locator('.wheel-dice').innerText()) && /₱150/.test(await page.locator('.total-amt').innerText()), await page.locator('.total-amt').innerText());
    await page.click('.wheel-wrap .spin-btn');
    await passOn(page);
    t = (await page.locator('.roll').innerText()).replace(/\s+/g, ' ');
    b = await page.banners();
    check('x5 from the roulette: 150 becomes 750', /₱750/.test(await page.locator('.total-amt').innerText()) && /\(₱50 \+ ₱100\) × 5 from the roulette/.test(t) && /The roulette says ×5/i.test(t) && /RJ pays Tessa ₱750/.test(t), t.slice(0, 200));
    check('x5: the screen flashes it', b.some(x => /×5!/.test(x) && /₱150 becomes ₱750/.test(x)), b.join(' | '));
    await page.shot('08-x5-result');
    await page.click('text=Pass it on'); await page.waitForTimeout(500);
    check('the record ranks 750 first', /Tessa/.test(await page.locator('.record .row').first().innerText()) && /×5/.test(await page.locator('.record .row').first().innerText()));

    // ---- what is left on the wheel ----
    await callUp(page, 'Lola Naty'); await page.waitForTimeout(600);
    check('three wedges are off the wheel for everyone', (await chipsOf(page, 3)) === '₱1,000,×4,Jackpot,₱500', await chipsOf(page, 3));
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1300);
    // ---- the jackpot is still the bag ----
    await page.evaluate(() => { window.__forced = [0, 0, 4, 2]; });
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 }); await page.waitForTimeout(300);
    await page.click('.wheel-wrap .spin-btn');
    await passOn(page);
    t = (await page.locator('.roll').innerText()).replace(/\s+/g, ' ');
    check('jackpot: the first two dice in cash plus the Mystery Bag', /₱70/.test(await page.locator('.total-amt').innerText()) && /\+ the Mystery Bag/i.test(t) && /₱20 \+ ₱50 \+ the Jackpot from the roulette/.test(t), t.slice(0, 200));
    await page.click('text=Pass it on'); await page.waitForTimeout(400);

    // ---- a plain cash side still adds ----
    await upTo(page, 'Tito Manny', [1, 1, 1]);
    await passOn(page);
    t = (await page.locator('.roll').innerText()).replace(/\s+/g, ' ');
    check('the 50 side adds: 25 + 55 + 50 = 130', /₱130/.test(await page.locator('.total-amt').innerText()) && /₱25 \+ ₱55 \+ ₱50/.test(t));
    await page.click('text=Pass it on'); await page.waitForTimeout(400);
    await page.shot('09-record');
    check('no errors on the big screen', page.errors.length === 0, page.errors.join('; '));
    await page.context().close();

    // ---- leaving in the middle of a "roll again" (a refresh) keeps the saved result ----
    const p2 = await open(browser, { width: 1480, height: 830 }, seed, { still: true });
    await upTo(p2, 'Tita Luz', [0, 0, 4, 6, 1, 1, 0]);     // roulette -> roll again -> 25 + 55 + 0
    await p2.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 });
    await p2.click('.wheel-wrap .spin-btn');
    await p2.waitForSelector('.roll.is-ready', { timeout: 15000 }); await p2.waitForTimeout(300);
    await p2.reload(); await p2.waitForTimeout(900);
    const row = (await p2.locator('.record .row', { hasText: 'Tita Luz' }).innerText()).replace(/\s+/g, ' ');
    check('a refresh while the dice wait shows the saved result, and the turn is not offered again', /Tita Luz/.test(row) && /₱80/.test(row) && !(await p2.locator('.name-chip', { hasText: 'Tita Luz' }).count()), row);
    await callUp(p2, 'Andrea'); await p2.waitForTimeout(500);
    await p2.click('.sides-info summary'); await p2.waitForTimeout(200);
    const left2 = await p2.locator('.legend li').nth(3).locator('.how .chip').allTextContents();
    check('and that wedge stays off the wheel', left2.length === 6 && !left2.some(x => /Roll again/i.test(x)), left2.join(','));
    check('no errors after the refresh', p2.errors.length === 0, p2.errors.join('; '));
    await p2.context().close();

    // ---- the intro explains the new sides ----
    const p3 = await open(browser, { width: 1480, height: 830 }, seed);
    await p3.click('.host summary'); await p3.waitForTimeout(300);
    await p3.click('.host [data-action=intro]'); await p3.waitForTimeout(900);
    const beats = [];
    for (let k = 0; k < 14; k++) {
      const stage = await p3.$('.show-stage'); if (!stage) break;
      const txt = (await stage.innerText()).replace(/\s+/g, ' ');
      beats.push(txt);
      if (/Times two/i.test(txt)) await p3.shot('10-intro-times');
      if (/The roulette/i.test(txt)) await p3.shot('11-intro-roulette');
      await p3.click('[data-show=next]'); await p3.waitForTimeout(900);
    }
    check('intro has a beat for x2 and x3, before the roulette', beats.findIndex(x => /Times two\. Times three\./i.test(x)) > 0 && beats.findIndex(x => /Times two/i.test(x)) < beats.findIndex(x => /The roulette/i.test(x)), beats.length + ' beats');
    check('no errors in the intro', p3.errors.length === 0, p3.errors.join('; '));
    await p3.context().close();

    // ---- a phone-sized screen ----
    const p4 = await open(browser, { width: 412, height: 915 }, seed);
    await upTo(p4, 'Tita Luz', [0, 0, 4, 6, 5, 5, 2]);     // roulette -> roll again -> (50 + 100) x 2
    await p4.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 }); await p4.waitForTimeout(300);
    await p4.shot('12-phone-wheel');
    await p4.click('.wheel-wrap .spin-btn');
    await p4.waitForSelector('.roll.is-ready', { timeout: 20000 }); await p4.waitForTimeout(700);
    await p4.shot('13-phone-roll-again');
    await p4.click('.roll-cta [data-action=roll]');
    await passOn(p4);
    await p4.shot('14-phone-x2');
    check('small screen: roll again then x2 pays 300', /₱300/.test(await p4.locator('.total-amt').innerText()));
    check('no errors on the small screen', p4.errors.length === 0, p4.errors.join('; '));
    await p4.context().close();
  } catch (e) {
    results.push(false); console.log('FAIL crashed: ' + e.message.split('\n')[0]);
  }
  console.log(results.every(Boolean) ? `ALL PASS (${results.length})` : 'SOME FAILED');
  await browser.close(); srv.kill();
})();
