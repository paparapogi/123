// The dice phone through a roulette turn that says Spin again, then Roll again.
//   node phone3.js local | peer
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const S = __dirname + '/out/shots7';
require('fs').mkdirSync(S, { recursive: true });
const MODE = process.argv[2] || 'local';
const PORT = 8767, PEERPORT = 9123;
const VIA = MODE === 'peer' ? `127.0.0.1:${PEERPORT}` : 'local';
const names = ['Tita Luz', 'Aida', 'Carding'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => (name === 'Carding' ? { id: 'fam' + (i + 1), name, status: 'kept', faces: null, dice: null, total: 300, r: 4, at: i } : { id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const procs = global.__procs = [spawn(process.execPath, [require('path').resolve(__dirname, '..', 'serve.mjs'), String(PORT), require('path').resolve(__dirname, '..')], { stdio: 'ignore' })];
  if (MODE === 'peer') procs.push(spawn(process.execPath, [path.join(__dirname, 'peerserver.js')], { stdio: 'ignore' }));
  await sleep(1800);
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
  const ctx = await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 });
  const libs = async page => {
    await page.route('**/peerjs@1.5.4/dist/peerjs.min.js', r => r.fulfill({ path: path.join(__dirname, '../node_modules/peerjs/dist/peerjs.min.js'), contentType: 'text/javascript' }));
    await page.route('**/qrcode-generator@1.4.4/qrcode.js', r => r.fulfill({ path: path.join(__dirname, '../node_modules/qrcode-generator/qrcode.js'), contentType: 'text/javascript' }));
  };
  const errs = [];
  const watch = (page, tag) => { page.on('pageerror', e => errs.push(tag + ': ' + e.message)); };

  const tab = await ctx.newPage(); watch(tab, 'tablet'); await libs(tab);
  await tab.addInitScript(v => {
    if (!localStorage.getItem('pamasko-dice:game')) { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:intro-seen', '1'); localStorage.setItem('pamasko-dice:sound', 'off'); }
    const orig = crypto.getRandomValues.bind(crypto);
    window.__forced = [];
    crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
  }, JSON.stringify({ state: seed, dirty: false }));
  await tab.goto(`http://127.0.0.1:${PORT}/index.html?link=${VIA}`);
  await tab.waitForTimeout(900);
  await tab.evaluate(() => document.querySelector('[data-action=phone-on]').click());
  await tab.waitForSelector('.qr-url', { timeout: 8000, state: 'attached' });
  const url = await tab.locator('.qr-url').textContent();

  const pctx = MODE === 'local' ? ctx : await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
  const ph = await pctx.newPage(); await ph.setViewportSize({ width: 412, height: 915 });
  watch(ph, 'phone'); await libs(ph);
  await ph.goto(url);
  await ph.waitForSelector('[data-ctl=activate]', { timeout: 25000 });
  await ph.click('[data-ctl=activate]'); await ph.waitForTimeout(400);
  const ptext = () => ph.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  const tstate = () => tab.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state);
  const motion = (ms, amp) => ph.evaluate(([ms, amp]) => new Promise(done => {
    const t0 = performance.now();
    (function tick() { const t = performance.now() - t0; if (t > ms) { done(); return; } const a = amp * Math.sin(2 * Math.PI * 5 * t / 1000);
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: a, y: a * 0.5, z: 0.2 }, accelerationIncludingGravity: { x: a, y: a * 0.5 + 9.8, z: 0.2 }, interval: 16 })); setTimeout(tick, 16); })();
  }), [ms, amp]);

  const swing = async () => {          // one big downward swing of the arm, then the hand stops
    await ph.waitForTimeout(900);
    await motion(320, 19); await motion(450, 0.2);
  };

  // ---- up to the dice ----
  await tab.evaluate(() => { window.__forced = [0]; });           // the name wheel will land on Tita Luz
  await ph.click('[data-ctl=pick]'); await tab.waitForSelector('.pick', { timeout: 5000 });
  await swing();
  await tab.waitForSelector('.choice', { timeout: 20000 }); await ph.waitForTimeout(600);
  await ph.click('[data-ctl=kapalaran]'); await tab.waitForSelector('.roll.is-ready', { timeout: 5000 }); await ph.waitForTimeout(1200);

  // dice 20/50/roulette; wedge 2 = spin again; of the six left, wedge 5 = roll again; then 25 + 55 + 50
  await tab.evaluate(() => { window.__forced = [0, 0, 4, 2, 5, 1, 1, 1]; });
  await motion(1100, 20); let still = motion(700, 0.2);
  await tab.waitForFunction(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[0].status === 'rolled', null, { timeout: 6000 });
  await still;
  check('the whole turn is saved at the first throw', await tstate().then(s => s.players[0].total === 130 && s.players[0].rolls.length === 2));
  await tab.waitForSelector('.spin-btn', { timeout: 15000 }); await ph.waitForTimeout(700);
  check('roulette: the phone asks for a swing', /The roulette/i.test(await ptext()) && /Swing down to spin/i.test(await ptext()));
  await swing();
  await tab.waitForFunction(() => [...document.querySelectorAll('.banner')].some(b => /Spin again/i.test(b.textContent)), null, { timeout: 20000 });
  await ph.waitForTimeout(500);
  let t = await ptext();
  check('spin again: while the big screen announces it the phone just says to look up', /Look at the big screen/i.test(t) && !/takes home/i.test(t), t.slice(0, 110));
  await tab.waitForSelector('.spin-btn', { timeout: 10000 }); await ph.waitForTimeout(700);
  t = await ptext();
  check('spin again: the phone asks for another swing', /The roulette/i.test(t) && /Swing down to spin/i.test(t) && (await ph.locator('.swing').count()) === 1, t.slice(0, 110));
  check('spin again: that wedge is off the big wheel', (await tab.locator('.wheel-wrap .wedge').count()) === 6);
  await ph.screenshot({ path: `${S}/01-phone-spin-again-${MODE}.png` });
  await swing();
  await tab.waitForSelector('.roll.is-ready', { timeout: 25000 }); await ph.waitForTimeout(900);
  t = await ptext();
  check('roll again: the phone has the dice back', /Roll again!/i.test(t) && /Shake/i.test(t) && (await ph.locator('.ctl-die').count()) === 3 && (await ph.locator('[data-ctl=throw]').count()) === 1, t.slice(0, 120));
  check('roll again: the big screen shows the dice are in the phone', (await tab.locator('.roll.via-phone.is-ready').count()) === 1 && /Roll again!/i.test(await tab.locator('.roll').innerText()));
  await ph.screenshot({ path: `${S}/02-phone-roll-again-${MODE}.png` });
  await tab.screenshot({ path: `${S}/03-tablet-roll-again-${MODE}.png` });
  await ph.waitForTimeout(900); await motion(300, 4); await motion(300, 0.2); await ph.waitForTimeout(300);
  check('a small movement does not throw', (await tab.locator('.roll.is-ready').count()) === 1);
  await motion(1100, 20); still = motion(700, 0.2);
  await tab.waitForFunction(() => !document.querySelector('.roll.is-ready'), null, { timeout: 6000 });
  await still;
  check('roll again: a shake and a throw send the dice', true);
  await tab.waitForSelector('text=Pass it on', { timeout: 20000 }); await ph.waitForTimeout(900);
  t = await ptext();
  check('the phone shows what the second roll paid', /takes home/i.test(t) && /₱130/.test(t) && (await ph.locator('[data-ctl=home]').count()) === 1, t.slice(0, 110));
  check('the big screen agrees', /₱130/.test(await tab.locator('.total-amt').innerText()) && /₱25 \+ ₱55 \+ ₱50/.test(await tab.locator('.result .sum').innerText()));
  await ph.click('[data-ctl=home]'); await tab.waitForSelector('.lobby', { timeout: 5000 }); await ph.waitForTimeout(400);
  check('pass it on returns to the lobby', /Call Aida/i.test(await ptext()));

  console.log('errors:', errs.length ? errs.join('; ') : 'none');
  results.push(errs.length === 0);
  console.log(results.every(Boolean) ? `ALL PASS (${MODE})` : 'SOME FAILED');
  await browser.close();
  procs.forEach(p => p.kill());
})().catch(e => { console.log('FAILED', e.message.split('\n')[0]); (global.__procs || []).forEach(p => p.kill()); process.exit(1); });
