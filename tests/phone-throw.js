// The dice phone: a big-screen page and a phone page talking to each other.
//   node phone.js local   -> same-browser link (tests the game logic on both sides)
//   node phone.js peer    -> real PeerJS + WebRTC data channel through a PeerServer on this machine
const { chromium } = require('playwright');
const callUp = (page, name) => page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);
const { spawn } = require('child_process');
const path = require('path');
const S = __dirname + '/out/shots5';
require('fs').mkdirSync(S, { recursive: true });
const MODE = process.argv[2] || 'local';
const PORT = 8765, PEERPORT = 9123;
const VIA = MODE === 'peer' ? `127.0.0.1:${PEERPORT}` : 'local';
const names = ['Tita Luz', 'Aida', 'Carding', 'Sandra'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const procs = global.__procs = [spawn(process.execPath, [require('path').resolve(__dirname, '..', 'serve.mjs'), String(PORT), require('path').resolve(__dirname, '..')], { stdio: 'ignore' })];
  if (MODE === 'peer') procs.push(spawn(process.execPath, [path.join(__dirname, 'peerserver.js')], { stdio: 'ignore' }));
  await sleep(1500);
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
  const ctx = await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 });
  const libs = async page => {
    await page.route('**/peerjs@1.5.4/dist/peerjs.min.js', r => r.fulfill({ path: path.join(__dirname, '../node_modules/peerjs/dist/peerjs.min.js'), contentType: 'text/javascript' }));
    await page.route('**/qrcode-generator@1.4.4/qrcode.js', r => r.fulfill({ path: path.join(__dirname, '../node_modules/qrcode-generator/qrcode.js'), contentType: 'text/javascript' }));
  };
  const errs = [];
  const watch = (page, tag) => { page.on('pageerror', e => errs.push(tag + ': ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errs.push(tag + ' console: ' + m.text()); }); };

  // ---------- the big screen ----------
  const tab = await ctx.newPage(); watch(tab, 'tablet'); await libs(tab);
  await tab.addInitScript(v => {
    if (!localStorage.getItem('pamasko-dice:game')) { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:intro-seen', '1'); localStorage.setItem('pamasko-dice:sound', 'off'); }
    const orig = crypto.getRandomValues.bind(crypto);
    window.__forced = [];
    crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
  }, JSON.stringify({ state: seed, dirty: false }));
  await tab.goto(`http://127.0.0.1:${PORT}/index.html?link=${VIA}`);
  await tab.waitForTimeout(900);
  await tab.click('summary'); await tab.waitForTimeout(200);
  check('host tools offer the dice phone on the game’s own address', (await tab.locator('[data-action=phone-on]').count()) === 1);
  await tab.click('[data-action=phone-on]');
  await tab.waitForSelector('.qr', { timeout: 8000 });
  const url = await tab.locator('.qr-url').innerText();
  const code = (url.match(/pair=(\d{5})/) || [])[1];
  const qrCells = await tab.evaluate(() => (document.querySelector('.qr path').getAttribute('d').match(/M/g) || []).length);
  check('pairing panel shows a QR code and the address with a 5-digit code', !!code && qrCells > 150 && /waiting for the phone/.test(await tab.locator('.phone-box').innerText()), `${url} (${qrCells} dark cells)`);
  await tab.screenshot({ path: `${S}/01-pairing-${MODE}.png`, fullPage: true });

  // decode check: the QR really carries that address (compare against the library directly)
  const sameQr = await tab.evaluate(u => { const q = window.qrcode(0, 'M'); q.addData(u); q.make(); let n = 0; for (let r = 0; r < q.getModuleCount(); r++) for (let c = 0; c < q.getModuleCount(); c++) if (q.isDark(r, c)) n++; return n; }, url);
  check('QR matches the address shown', sameQr === qrCells);

  // ---------- the phone ----------
  const pctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true });
  const ph = MODE === 'local' ? await ctx.newPage() : await pctx.newPage();     // the same-browser link needs one browser profile
  if (MODE === 'local') await ph.setViewportSize({ width: 412, height: 915 });
  watch(ph, 'phone'); await libs(ph);
  await ph.addInitScript(() => { window.__buzz = []; navigator.vibrate = p => { window.__buzz.push(p); return true; }; });
  await ph.goto(url);
  await ph.waitForFunction(() => /Ready when you are/i.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  let ptxt = await ph.evaluate(() => document.body.innerText);
  check('phone connects to the big screen', /Connected/.test(ptxt) && /Ready when you are/i.test(ptxt), ptxt.replace(/\s+/g, ' ').slice(0, 90));
  await tab.waitForTimeout(400);
  check('big screen shows the phone is connected', /connected\./.test(await tab.locator('.phone-box').innerText()) && (await tab.locator('.top .pill.ok:text-is("Dice phone")').count()) === 1);
  await ph.screenshot({ path: `${S}/02-phone-ready-${MODE}.png` });
  await ph.click('[data-ctl=activate]'); await ph.waitForTimeout(300);
  check('before anyone is up the phone offers to spin for the first player', /Spin for the first player/i.test(await ph.evaluate(() => document.body.innerText)));

  // someone is called up
  await tab.click('summary');
  await callUp(tab, "Tita Luz"); await ph.waitForTimeout(600);
  check('during the first player\'s surprise the phone only says to watch', (await tab.locator('.show').count()) === 1 && /Watch the big screen/i.test(await ph.evaluate(() => document.body.innerText)) && !/Kapalaran|Already yours|free/i.test(await ph.evaluate(() => document.body.innerText)));
  await tab.click('[data-show=skip]'); await ph.waitForTimeout(600);
  check('phone follows: the choice', /TITA LUZ/i.test(await ph.evaluate(() => document.body.innerText)) && /Pera at Kapalaran/i.test(await ph.evaluate(() => document.body.innerText)));
  await tab.click('[data-action=to-roll]'); await tab.waitForTimeout(1300);
  check('big screen: the tray is empty, the dice are in the phone', (await tab.locator('.roll.via-phone .in-phone').count()) === 1 && await tab.evaluate(() => getComputedStyle(document.querySelector('.tray .die')).opacity === '0'));
  await tab.screenshot({ path: `${S}/03-tablet-waiting-${MODE}.png` });
  ptxt = await ph.evaluate(() => document.body.innerText);
  check('phone: shake then throw', /Shake/i.test(ptxt) && (await ph.locator('.ctl-die').count()) === 3 && (await ph.locator('[data-ctl=throw]').count()) === 1, ptxt.replace(/\s+/g, ' ').slice(0, 80));

  // shaking: a real hand, simulated through the motion sensor
  const motion = (page, ms, amp) => page.evaluate(([ms, amp]) => new Promise(done => {
    const t0 = performance.now();
    (function tick() {
      const t = performance.now() - t0;
      if (t > ms) { done(); return; }
      const a = amp * Math.sin(2 * Math.PI * 5 * t / 1000);
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: a, y: a * 0.5, z: 0.2 }, accelerationIncludingGravity: { x: a, y: a * 0.5 + 9.8, z: 0.2 }, interval: 16 }));
      setTimeout(tick, 16);
    })();
  }), [ms, amp]);
  const swing = async () => { await ph.waitForTimeout(900); await motion(ph, 320, 19); await motion(ph, 450, 0.2); };
  await tab.evaluate(() => { window.__forced = [1, 4, 5]; });        // 25 + 90 + 1,000
  // a nudge is not a throw
  await motion(ph, 250, 9); await motion(ph, 500, 0.2);
  check('picking the phone up does not throw the dice', (await tab.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[0].status)) === 'waiting');
  const shaking = motion(ph, 1300, 20);
  await ph.waitForTimeout(700);
  const mid = { tabletShaking: await tab.locator('.roll.phone-shaking').count(), meter: await ph.evaluate(() => parseFloat(document.querySelector('.ctl-meter i').style.width) || 0) };
  await ph.screenshot({ path: `${S}/04-phone-shaking-${MODE}.png` });
  await tab.screenshot({ path: `${S}/05-tablet-shaking-${MODE}.png` });
  check('while shaking: the phone’s meter fills and the big screen reacts live', mid.tabletShaking === 1 && mid.meter > 40, JSON.stringify(mid));
  await shaking;
  const stopAt = Date.now();
  const still = motion(ph, 800, 0.2);                               // the hand stops: that is the throw
  await tab.waitForFunction(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[0].status === 'rolled', null, { timeout: 5000 }).catch(() => {});
  console.log('     throw registered', Date.now() - stopAt, 'ms after the hand stopped');
  await tab.waitForTimeout(120);
  const st = await tab.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[0]);
  check('stopping after a shake throws: the roll is made and saved on the big screen', st.status === 'rolled' && st.total === 1415 && st.bonus === 300, JSON.stringify([st.dice, st.total]));
  await tab.screenshot({ path: `${S}/06-tablet-fly-in-${MODE}.png` });
  check('dice fly in on the big screen', await tab.evaluate(() => [...document.querySelectorAll('.tray .die')].every(d => /flyin/.test(d.style.animation)) && !document.querySelector('.in-phone')));
  await still; await ph.waitForTimeout(200);
  check('phone says to look at the big screen', /Look at the big screen/i.test(await ph.evaluate(() => document.body.innerText)));
  await tab.waitForSelector('text=Pass it on', { timeout: 20000 }); await ph.waitForTimeout(800);
  ptxt = await ph.evaluate(() => document.body.innerText);
  const buzzes = await ph.evaluate(() => window.__buzz.length);
  check('phone shows the result and buzzed as the dice landed', /1,415/.test(ptxt) && buzzes >= 4, `buzzes: ${buzzes}`);
  await ph.screenshot({ path: `${S}/07-phone-result-${MODE}.png` });
  await tab.click('text=Pass it on');

  // the roulette can be spun from the phone, and the Throw button works without shaking
  await callUp(tab, "Aida"); await tab.click('[data-action=to-roll]'); await tab.waitForTimeout(1300);
  await tab.evaluate(() => { window.__forced = [0, 0, 4, 4]; });      // die 3 = roulette, wheel prize index 5 = 500
  await ph.waitForTimeout(300);
  await ph.click('[data-ctl=throw]');
  await tab.waitForSelector('.spin-btn', { timeout: 15000 }); await ph.waitForTimeout(700);
  check('Throw button works; at the roulette the phone asks for a swing', /Swing down to spin/i.test(await ph.evaluate(() => document.body.innerText)));
  await swing();
  await tab.waitForTimeout(600);
  check('swinging the phone down spins the wheel', (await tab.locator('.spin-btn').count()) === 0);
  await tab.waitForSelector('text=Pass it on', { timeout: 20000 }); await ph.waitForTimeout(900);
  const aida = await tab.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[1]);
  check('roulette result reaches the phone', aida.wheel && aida.wheel.won === 500 && /570/.test(await ph.evaluate(() => document.body.innerText)), JSON.stringify([aida.total, aida.wheel && aida.wheel.won]));
  await tab.click('text=Pass it on');

  // the name wheel can be spun from the phone
  await tab.click('[data-action=pick]'); await ph.waitForTimeout(700);
  check('phone follows the name wheel', /Swing down to spin/i.test(await ph.evaluate(() => document.body.innerText)) && (await tab.locator('.pick .wedge').count()) === 2);
  await swing();
  await tab.waitForSelector('.choice', { timeout: 20000 });
  const who = await tab.locator('.ask-name').innerText();
  check('a swing spins the name wheel and calls someone up', /CARDING|SANDRA/i.test(who), who);
  await tab.click('.choice .back'); await tab.waitForTimeout(300);

  // tapping the big screen still works with a phone connected
  await callUp(tab, "Carding"); await tab.click('[data-action=to-roll]'); await tab.waitForTimeout(1300);
  await tab.click('.roll-cta .btn');
  await tab.waitForSelector('text=Pass it on, .spin-btn', { timeout: 20000 }).catch(() => {});
  await tab.waitForTimeout(500);
  check('rolling from the big screen still works', (await tab.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[2].status)) === 'rolled');

  // the phone reloads mid-game and finds its way back; the big screen keeps its code after a refresh
  await ph.reload(); await ph.waitForFunction(() => /Connected/.test(document.body.innerText), null, { timeout: 25000 }).catch(() => {});
  check('phone reconnects after a reload', /Connected/.test(await ph.evaluate(() => document.body.innerText)));
  await tab.reload(); await tab.waitForTimeout(MODE === 'peer' ? 6000 : 1500);
  await ph.waitForFunction(() => /Connected/.test(document.body.innerText), null, { timeout: 25000 }).catch(() => {});
  await tab.waitForTimeout(800);
  check('after the big screen refreshes, the same phone link comes back by itself', /Connected/.test(await ph.evaluate(() => document.body.innerText)) && (await tab.locator('.top .pill.ok:text-is("Dice phone")').count()) === 1);

  // disconnecting puts the dice back on the big screen
  await tab.click('summary'); await tab.click('[data-action=phone-off]'); await tab.waitForTimeout(500);
  await tab.click('summary');
  if (await tab.$('text=Pass it on')) await tab.click('text=Pass it on');
  await callUp(tab, "Sandra"); await tab.click('[data-action=to-roll]'); await tab.waitForTimeout(1200);
  check('disconnected: the dice are back in the tray', (await tab.locator('.roll.via-phone').count()) === 0 && await tab.evaluate(() => getComputedStyle(document.querySelector('.tray .die')).opacity === '1'));

  console.log('errors:', errs.length ? errs.join('\n') : 'none'); results.push(errs.length === 0);
  console.log(results.every(Boolean) ? `ALL PASS (${MODE})` : `SOME FAILED (${MODE})`);
  await browser.close();
  procs.forEach(p => p.kill());
  process.exit(0);
})().catch(e => { console.error('FAILED', e); (global.__procs || []).forEach(p => p.kill()); process.exit(1); });
