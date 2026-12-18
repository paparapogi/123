// The dice phone with the game open in two tabs of one browser: only one tab can hold the phone, and it is the one that asks last.
//   real PeerJS + WebRTC data channel through a PeerServer on this machine
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const PORT = 8778, PEERPORT = 9123;
const URL = `http://127.0.0.1:${PORT}/index.html?link=127.0.0.1:${PEERPORT}`;
const names = ['Tita Luz', 'Aida', 'Carding', 'Sandra'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const flat = s => s.replace(/\s+/g, ' ').trim();

(async () => {
  const procs = [spawn(process.execPath, [path.resolve(__dirname, '..', 'serve.mjs'), String(PORT), path.resolve(__dirname, '..')], { stdio: 'ignore' }),
    spawn(process.execPath, [path.join(__dirname, 'peerserver.js')], { stdio: 'ignore' })];
  await sleep(1500);
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
  const errs = [];
  const prep = async (page, tag) => {
    page.on('pageerror', e => errs.push(tag + ': ' + e.message));
    await page.route('**/peerjs@1.5.4/dist/peerjs.min.js', r => r.fulfill({ path: path.join(__dirname, '../node_modules/peerjs/dist/peerjs.min.js'), contentType: 'text/javascript' }));
    await page.route('**/qrcode-generator@1.4.4/qrcode.js', r => r.fulfill({ path: path.join(__dirname, '../node_modules/qrcode-generator/qrcode.js'), contentType: 'text/javascript' }));
  };
  try {
    // one browser, so both tabs share the saved names and the saved pairing code
    const ctx = await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(v => {
      try { if (!localStorage.getItem('pamasko-dice:game')) { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:intro-seen', '1'); localStorage.setItem('pamasko-dice:sound', 'off'); } } catch (e) { /* a blank page has no storage */ }
    }, JSON.stringify({ state: seed, dirty: false }));
    const panel = async p => { if (!(await p.locator('.host[open]').count())) { await p.click('.host summary'); await p.waitForTimeout(200); } return flat(await p.locator('.phone-box').innerText()); };
    const has = (p, re, ms) => p.waitForFunction(src => new RegExp(src, 'i').test((document.querySelector('.phone-box') || document.body).innerText.replace(/\s+/g, ' ')), re, { timeout: ms || 15000 }).then(() => true, () => false);

    const a = await ctx.newPage(); await prep(a, 'first tab');
    await a.goto(URL); await a.waitForTimeout(900);
    await a.click('.host summary'); await a.waitForTimeout(200);
    await a.click('[data-action=phone-on]');
    await a.waitForSelector('.qr', { timeout: 8000 });
    const url = flat(await a.locator('.qr-url').innerText());

    const ph = await (await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true })).newPage(); await prep(ph, 'phone');
    const phone = async () => flat(await ph.evaluate(() => document.body.innerText));
    const phoneSays = (re, ms) => ph.waitForFunction(src => new RegExp(src, 'i').test(document.body.innerText.replace(/\s+/g, ' ')), re, { timeout: ms || 20000 }).then(() => true, () => false);
    await ph.goto(url);
    await phoneSays('Ready when you are');
    await ph.click('[data-ctl=activate]');
    check('the phone connects to the first tab and follows it', (await phoneSays('Spin for the first player')) && (await has(a, 'Dice phone: connected')), await phone());

    // ---- the game is opened in a second tab: it takes the phone ----
    const b = await ctx.newPage(); await prep(b, 'second tab');
    await b.goto(URL); await b.waitForTimeout(600);
    await panel(b);
    check('a second tab takes the phone over', await has(b, 'Dice phone: connected', 20000), await panel(b));
    check('and the first tab says the phone is in use elsewhere', /in use in another tab or window/.test(await panel(a)) && (await a.locator('.top .pill:text-is("Dice phone")').count()) === 0, await panel(a));
    await b.click('.host summary'); await b.click('[data-action=pick]'); await b.waitForSelector('.pick');
    check('the phone follows the second tab now', await phoneSays('Swing down to spin'), await phone());
    await b.click('.pick .back'); await b.waitForTimeout(400);

    // ---- the first tab asks for it back ----
    await a.click('[data-action=phone-on]');
    check('"Use the phone here" brings it back to the first tab', await has(a, 'Dice phone: connected', 20000), await panel(a));
    check('and the second tab is the one that says so', /in use in another tab or window/.test(await panel(b)), await panel(b));
    await a.click('.host summary'); await a.click('[data-action=pick]'); await a.waitForSelector('.pick');
    check('the phone follows the first tab again', await phoneSays('Swing down to spin'), await phone());

    // ---- the tab that has the phone goes away: the other one picks it up ----
    await a.goto('about:blank');
    check('when the tab holding the phone is left, the other tab takes it back by itself', await has(b, 'Dice phone: connected', 20000), await panel(b));
    check('and the phone follows it', await phoneSays('Spin for the first player'), await phone());

    // ---- turning it off is still turning it off ----
    await b.click('[data-action=phone-off]'); await b.waitForTimeout(500);
    check('Disconnect the phone offers a fresh connection, not "in use elsewhere"', /Connect a phone/.test(flat(await b.locator('.phone-box').innerText())) && !/in use in another tab/.test(await panel(b)), await panel(b));
    check('no errors', errs.length === 0, errs.join('; '));
  } catch (e) {
    results.push(false); console.log('FAIL crashed: ' + e.message.split('\n')[0]);
  }
  console.log(results.every(Boolean) ? `ALL PASS (${results.length})` : 'SOME FAILED');
  await browser.close(); procs.forEach(p => p.kill());
})();
