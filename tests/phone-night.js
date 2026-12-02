// The phone as the player's whole controller: a full night driven from the phone, big screen untouched.
//   node phone2.js local | peer
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const S = __dirname + '/out/shots6';
require('fs').mkdirSync(S, { recursive: true });
const MODE = process.argv[2] || 'local';
const PORT = 8766, PEERPORT = 9123;
const VIA = MODE === 'peer' ? `127.0.0.1:${PEERPORT}` : 'local';
const names = ['Tita Luz', 'Aida', 'Carding'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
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

  // ---- lobby: the phone starts the name wheel, then pulls it ----
  let t = await ptext();
  check('lobby, nobody has played yet: phone offers to spin for the first player', /Spin for the first player/i.test(t) && /Who goes first/i.test(t), t.slice(0, 90));
  await ph.screenshot({ path: `${S}/01-phone-lobby-${MODE}.png` });
  await ph.click('[data-ctl=pick]'); await tab.waitForSelector('.pick', { timeout: 5000 }); await ph.waitForTimeout(500);
  check('big screen opens the name wheel, asks who goes first, and points at the phone', /Swing the phone down to spin/i.test(await tab.locator('.pick').innerText()) && /Who goes first/i.test(await tab.locator('.pick h1').innerText()));
  check('phone asks for a downward swing', (await ph.locator('.swing').count()) === 1 && /Swing down to spin/i.test(await ptext()) && /Who goes first/i.test(await ptext()));
  await ph.screenshot({ path: `${S}/02-phone-pull-${MODE}.png` });
  // just holding or shifting the phone is not a spin
  await ph.waitForTimeout(900); await motion(400, 4); await motion(400, 0.2); await ph.waitForTimeout(300);
  check('shifting the phone in the hand does not spin', (await tab.locator('.pick .wheel.ready').count()) === 1);
  await tab.evaluate(() => { window.__forced = [0]; });           // the wheel will land on Tita Luz
  await swing();
  await tab.waitForSelector('.show', { timeout: 20000 }); await ph.waitForTimeout(700);
  t = await ptext();
  check('a downward swing spins the name wheel; the first name drawn gets the surprise on the big screen', /TITA LUZ: PERA O KAPALARAN\?/i.test((await tab.locator('.show-stage').innerText()).replace(/\s+/g, ' ')));
  check('during the surprise the phone only says to watch', /Watch the big screen/i.test(t) && !/Already yours|free/i.test(t) && (await ph.locator('.ctl-pick').count()) === 0, t.slice(0, 90));
  await ph.waitForTimeout(900); await motion(320, 19); await motion(450, 0.2); await ph.waitForTimeout(400);
  check('swinging the phone during the surprise does nothing', (await tab.locator('.show').count()) === 1 && (await tstate()).players.every(p => p.status === 'waiting'));
  await tab.click('[data-show=skip]');
  await tab.waitForSelector('.choice', { timeout: 20000 }); await ph.waitForTimeout(600);
  check('after the surprise the drawn person is on the big screen', /TITA LUZ/i.test(await tab.locator('.ask-name').innerText()));

  // ---- Pera o Kapalaran on the phone ----
  t = await ptext();
  check('first player: the phone says Pera AT Kapalaran, with only the free roll to tap', (await ph.locator('[data-ctl=pera]').count()) === 0 && (await ph.locator('[data-ctl=kapalaran]').count()) === 1 && /Pera at Kapalaran/i.test(t) && /Already yours/i.test(t) && /TITA LUZ/i.test(t), t.slice(0, 110));
  check('big screen says the dice are on the phone', /dice are on the phone/i.test(await tab.locator('.choice').innerText()) && (await tab.locator('.choice.is-free').count()) === 1);
  await ph.screenshot({ path: `${S}/03-phone-choice-${MODE}.png` });
  await tab.screenshot({ path: `${S}/03b-tablet-first-${MODE}.png` });
  await ph.click('[data-ctl=kapalaran]'); await tab.waitForSelector('.roll.is-ready', { timeout: 5000 }); await ph.waitForTimeout(1200);
  check('the free roll on the phone moves the big screen to the dice', (await tab.locator('.roll.via-phone').count()) === 1 && /Shake/i.test(await ptext()) && /Free roll/i.test(await ptext()));

  // ---- dice: shake and throw; die 3 opens the roulette ----
  await tab.evaluate(() => { window.__forced = [0, 0, 4, 4]; });  // 20 + 50 + roulette -> 500
  await motion(1100, 20); const still = motion(700, 0.2);
  await tab.waitForFunction(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state.players[0].status === 'rolled', null, { timeout: 6000 });
  await still;
  await tab.waitForSelector('.spin-btn', { timeout: 15000 }); await ph.waitForTimeout(700);
  check('at the roulette the phone asks for a swing again', (await ph.locator('.swing').count()) === 1 && /The roulette/i.test(await ptext()) && /Swing the phone down/i.test(await tab.locator('.wheel-wrap').innerText()));
  await tab.screenshot({ path: `${S}/06-tablet-roulette-${MODE}.png` });
  await ph.waitForTimeout(900); await motion(400, 4); await motion(400, 0.2); await tab.waitForTimeout(300);
  check('a small movement does not spin the roulette', (await tab.locator('.spin-btn').count()) === 1);
  await swing(); await tab.waitForTimeout(700);
  check('a downward swing spins the roulette', (await tab.locator('.spin-btn').count()) === 0);
  await tab.waitForSelector('text=Pass it on', { timeout: 20000 }); await ph.waitForTimeout(900);
  t = await ptext();
  check('phone shows the result, the 300 included, with its own Pass it on', /870/.test(t) && (await ph.locator('[data-ctl=home]').count()) === 1, t.slice(0, 100));
  await ph.screenshot({ path: `${S}/07-phone-result-${MODE}.png` });
  await ph.click('[data-ctl=home]'); await tab.waitForSelector('.lobby', { timeout: 5000 }); await ph.waitForTimeout(400);
  check('Pass it on from the phone returns the big screen to the lobby', /Spin for the next player/i.test(await ptext()));

  // ---- next player takes Pera on the phone ----
  await ph.click('[data-ctl=pick]'); await tab.waitForSelector('.pick'); await ph.waitForTimeout(400);
  await tab.evaluate(() => { window.__forced = [0]; });           // first of the two left = Aida
  check('second time round it asks who is next', /Who’s next/i.test(await tab.locator('.pick h1').innerText()) && /Who’s next/i.test(await ptext()));
  await swing(); await tab.waitForSelector('.choice', { timeout: 20000 }); await ph.waitForTimeout(600);
  t = await ptext();
  check('second player: phone shows Pera and Kapalaran as two big buttons', (await ph.locator('button.ctl-pick').count()) === 2 && /Pera o Kapalaran/i.test(t) && /AIDA/i.test(t), t.slice(0, 110));
  check('big screen says the answer is on the phone', /answer is on the phone/i.test(await tab.locator('.choice').innerText()));
  await ph.click('[data-ctl=pera]'); await tab.waitForTimeout(400);
  check('first tap on Pera asks "final answer" and the big screen lights the Pera door', /Final answer/i.test(await ptext()) && (await tab.locator('.door.eyed').count()) === 1 && (await tstate()).players[1].status === 'waiting');
  await ph.screenshot({ path: `${S}/04-phone-final-answer-${MODE}.png` });
  await tab.screenshot({ path: `${S}/05-tablet-eyed-${MODE}.png` });
  await ph.waitForTimeout(4900);
  check('leaving it alone un-arms it', !/Final answer/i.test(await ptext()) && (await tab.locator('.door.eyed').count()) === 0);
  await ph.click('[data-ctl=pera]'); await ph.waitForTimeout(150); await ph.click('[data-ctl=pera]'); await ph.waitForTimeout(200);
  check('an accidental double tap does not lock in Pera', (await tstate()).players[1].status === 'waiting');
  await ph.waitForTimeout(350); await ph.click('[data-ctl=pera]'); await tab.waitForTimeout(500);
  const aida = (await tstate()).players[1];
  check('second tap locks in Pera: saved on the big screen, phone says collect the cash', aida.status === 'kept' && aida.total === 300 && /Collect it from RJ/i.test(await ptext()), JSON.stringify([aida.status, aida.total]));
  await tab.screenshot({ path: `${S}/08-tablet-pera-${MODE}.png` });
  await ph.waitForTimeout(2900);
  t = await ptext();
  check('with one person left the phone offers to call them', /Call Carding/i.test(t), t.slice(0, 80));
  await ph.click('[data-ctl=pick]'); await tab.waitForSelector('.choice', { timeout: 6000 }); await ph.waitForTimeout(500);
  await ph.click('[data-ctl=kapalaran]'); await tab.waitForSelector('.roll.is-ready'); await ph.waitForTimeout(1200);
  await tab.evaluate(() => { window.__forced = [0, 0, 0]; });     // 20 + 50 + 0 = 70, the lowest
  await ph.click('[data-ctl=throw]');
  await tab.waitForSelector('text=Pass it on', { timeout: 20000 }); await ph.waitForTimeout(700);
  await ph.click('[data-ctl=home]'); await tab.waitForSelector('.lobby'); await ph.waitForTimeout(400);
  t = await ptext();
  check('everyone has played: the phone has nothing to offer and keeps the ending secret', /Wait for the host/i.test(t) && !/lowest|mystery|bag/i.test(t), t.slice(0, 80));

  // ---- the ending is run from the big screen; the surprise choice is made on the phone ----
  await tab.evaluate(() => document.querySelector('[data-action=start-finale]').click()); await tab.waitForTimeout(500);
  await tab.evaluate(() => document.querySelector('[data-action=start-finale]').click()); await tab.waitForTimeout(700);
  t = await ptext();
  check('during the credits the phone only says to watch', /Watch the big screen/i.test(t) && !/lowest|mystery|bag/i.test(t));
  await tab.click('[data-show=skip]'); await tab.waitForSelector('[data-choice=bag]', { timeout: 8000 }); await ph.waitForTimeout(900);
  t = await ptext();
  check('after the reveal the phone asks Pera o Mystery Bag', /Pera o Mystery Bag/i.test(t) && /CARDING/i.test(t) && /Keep ₱70/i.test(t), t.slice(0, 120));
  await ph.screenshot({ path: `${S}/09-phone-offer-${MODE}.png` });
  await ph.click('[data-ctl=bag]'); await tab.waitForTimeout(400);
  check('eyeing the bag lights its button on the big screen', (await tab.locator('.offer .btn.eyed').count()) === 1 && Object.keys((await tstate()).finale.decisions).length === 0);
  await ph.waitForTimeout(450); await ph.click('[data-ctl=bag]'); await tab.waitForTimeout(700);
  const fin = (await tstate()).finale;
  check('second tap takes the Mystery Bag', fin.decisions.fam3 === 'bag', JSON.stringify(fin.decisions));

  console.log('errors:', errs.length ? errs.join('\n') : 'none'); results.push(errs.length === 0);
  console.log(results.every(Boolean) ? `ALL PASS (${MODE})` : `SOME FAILED (${MODE})`);
  await browser.close();
  procs.forEach(p => p.kill());
  process.exit(0);
})().catch(e => { console.error('FAILED', e); (global.__procs || []).forEach(p => p.kill()); process.exit(1); });
