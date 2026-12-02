// The name wheel: who goes next is drawn, not chosen.
const { chromium } = require('playwright');
const S = __dirname + '/out/shots5';
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy', 'Tita Gina', 'Aida', 'Tanya', 'Sandra', 'Carding'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + String(i + 1).padStart(2, '0'), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const open = async (size, st) => {
    const page = await (await browser.newContext({ viewport: size, deviceScaleFactor: 1 })).newPage();
    page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
    await page.addInitScript(v => {
      if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', v);
      localStorage.setItem('pamasko-dice:sound', 'off'); localStorage.setItem('pamasko-dice:intro-seen', '1');
      const orig = crypto.getRandomValues.bind(crypto); window.__forced = [];
      crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
    }, JSON.stringify({ state: st, dirty: false }));
    await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href); await page.waitForTimeout(900);
    return page;
  };
  const page = await open({ width: 1480, height: 830 }, seed);
  check('lobby: one Spin button, names are listed but cannot be tapped', (await page.locator('[data-action=pick]').innerText()).toLowerCase().includes('spin for the first player') && /who goes first/i.test(await page.locator('.lobby h2').first().innerText()) && (await page.locator('.name-chip').count()) === 11 && (await page.locator('button.name-chip, .name-chip[data-action]').count()) === 0);
  await page.screenshot({ path: `${S}/10-lobby-spin.png` });
  await page.click('[data-action=pick]'); await page.waitForTimeout(900);
  console.log(/who goes first/i.test(await page.locator('.pick h1').innerText()) ? 'PASS the first spin asks who goes first' : 'FAIL first-spin heading');
  const labels = await page.locator('.pick .wedge text').allTextContents();
  check('wheel carries all eleven waiting names', labels.length === 11 && names.every(n => labels.some(l => l.toUpperCase() === n.toUpperCase())), labels.join(', '));
  await page.screenshot({ path: `${S}/11-name-wheel.png` });
  await page.evaluate(() => { window.__forced = [7]; });       // index 7 of the waiting list = Aida
  await page.click('.pick .wheel');                            // tapping the wheel spins it
  await page.waitForTimeout(3000); await page.screenshot({ path: `${S}/12-name-wheel-spinning.png` });
  await page.waitForSelector('.pick .wheel.done', { timeout: 15000 });
  const land = await page.evaluate(() => {
    const rot = parseFloat(document.querySelector('.pick .wheel-rot').style.transform.match(/rotate\(([-\d.]+)deg\)/)[1]);
    const n = document.querySelectorAll('.pick .wedge').length, a = 360 / n, under = Math.floor(((((-rot) % 360) + 360) % 360) / a);
    return { under, won: [...document.querySelectorAll('.pick .wedge')].findIndex(w => w.classList.contains('won')), name: document.querySelectorAll('.pick .wedge text')[under].textContent };
  });
  await page.screenshot({ path: `${S}/13-name-wheel-landed.png` });
  check('the pointer rests on the drawn name', land.under === 7 && land.won === 7 && /aida/i.test(land.name), JSON.stringify(land));
  await page.waitForSelector('.show', { timeout: 8000 }); await page.waitForTimeout(500);
  check('the first name drawn gets the surprise, starting from the usual question', /AIDA: PERA O KAPALARAN\?/i.test((await page.locator('.show-stage').innerText()).replace(/\s+/g, ' ')));
  await page.screenshot({ path: `${S}/13b-surprise.png` });
  await page.click('[data-show=skip]');
  await page.waitForSelector('.choice', { timeout: 8000 }); await page.waitForTimeout(900);
  check('that person is called up: Pera o Kapalaran?', /AIDA/i.test(await page.locator('.ask-name').innerText()));
  await page.screenshot({ path: `${S}/14-called-up.png` });
  check('the first one drawn keeps the 300 and rolls for free', (await page.locator('.choice.is-free').count()) === 1 && (await page.locator('[data-action=keep]').count()) === 0);
  await page.click('[data-action=to-roll]'); await page.waitForTimeout(1300);
  await page.evaluate(() => { window.__forced = [0, 0, 0]; });
  await page.click('.roll-cta [data-action=roll]');
  await page.waitForSelector('text=Pass it on', { timeout: 30000 }); await page.waitForTimeout(500);
  await page.click('text=Pass it on'); await page.waitForTimeout(500);
  await page.click('[data-action=pick]'); await page.waitForTimeout(700);
  console.log(/who.s next/i.test(await page.locator('.pick h1').innerText()) ? 'PASS later spins ask who is next' : 'FAIL later heading');
  const left = await page.locator('.pick .wedge text').allTextContents();
  check('someone who has played is off the wheel', left.length === 10 && !left.some(l => /aida/i.test(l)));
  await page.click('.pick .back'); await page.waitForTimeout(300);
  check('backing out of the wheel changes nothing', (await page.locator('.name-chip').count()) === 10);
  // calling someone by hand is still possible from host tools
  await page.click('summary'); await page.waitForTimeout(200);
  check('host tools can still call someone up by hand', (await page.locator('.manage [data-action=turn]').count()) === 10);
  await page.click('.manage li:has(b:text-is("Carding")) [data-action=turn]'); await page.waitForTimeout(700);
  check('calling by hand opens their turn', /CARDING/i.test(await page.locator('.ask-name').innerText()));
  results.push(page.errors.length === 0); if (page.errors.length) console.log(page.errors.join('\n'));

  // the last person needs no wheel
  const one = JSON.parse(JSON.stringify(seed));
  one.players.forEach((p, i) => { if (i < 10) Object.assign(p, { status: 'kept', total: 300, r: 4, at: 100 + i }); });
  const p2 = await open({ width: 412, height: 915 }, one);
  check('last one left: the button names them', /Last up: Carding/i.test(await p2.locator('[data-action=pick]').innerText()));
  await p2.click('[data-action=pick]'); await p2.waitForTimeout(700);
  check('and goes straight to their turn', /CARDING/i.test(await p2.locator('.ask-name').innerText()));

  // phone-size wheel with long names
  const long = JSON.parse(JSON.stringify(seed));
  long.players[1].name = 'Maria Cristina Dela Cruz'; long.players[2].name = 'Bo';
  const p3 = await open({ width: 412, height: 915 }, long);
  await p3.click('[data-action=pick]'); await p3.waitForTimeout(900);
  await p3.screenshot({ path: `${S}/15-name-wheel-phone.png` });
  console.log('phone overflow px:', await p3.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  const fits = await p3.evaluate(() => { const svg = document.querySelector('.pick .wheel-svg'); const k = svg.getBoundingClientRect().width / 228; return [...document.querySelectorAll('.pick .wedge text')].every(t => t.getComputedTextLength() <= 68); });
  check('every name fits inside its wedge', fits);

  console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
