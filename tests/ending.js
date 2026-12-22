// The ending: nothing about the lowest roller shows before the credits; then the post-credits surprise.
const { chromium } = require('playwright');
const S = __dirname + '/out/shots4';
require('fs').mkdirSync(S, { recursive: true });
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy', 'Tita Gina', 'Aida', 'Tanya', 'Sandra', 'Carding'];
const base = () => ({ v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + String(i + 1).padStart(2, '0'), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) });
const roll = (p, faces, dice, at) => Object.assign(p, { status: 'rolled', faces, dice, total: dice[0] + dice[1] + dice[2], r: 4, at });
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const SECRET = /lowest|mystery|consolation|one more thing|post-credits|worst luck/i;

async function open(browser, size, stateObj, mockVoice) {
  const page = await (await browser.newContext({ viewport: size, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(([v, mock]) => {
    if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', v);
    localStorage.setItem('pamasko-dice:intro-seen', '1');
    if (!mock) { localStorage.setItem('pamasko-dice:sound', 'off'); return; }
    window.__calls = [];
    let lineCb = null, run = 0;
    const tts = {
      onState() { return () => {}; }, onLine(fn) { lineCb = fn; return () => {}; },
      stop() { run++; return Promise.resolve(); },
      speak(what) {
        window.__calls.push(what);
        const mine = ++run, arr = Array.isArray(what) ? what : [{ text: what }];
        return new Promise((res, rej) => { let i = 0; (function next() { if (run !== mine) { rej({ code: 'stopped' }); return; } if (i >= arr.length) { res({ playedMs: 1 }); return; } if (lineCb) lineCb({ line: i, id: arr[i].id }); i++; setTimeout(next, 350); })(); });
      },
    };
    window.claude = { use: async n => (n === 'tts' ? tts : null) };
  }, [JSON.stringify({ state: stateObj, dirty: false }), !!mockVoice]);
  await page.goto(URL);
  await page.waitForTimeout(1200);
  page.errors = errors;
  page.shot = (name, full) => page.screenshot({ path: `${S}/${name}.png`, fullPage: !!full });
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state);
  page.text = () => page.evaluate(() => document.body.innerText);
  return page;
}

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const L = { width: 1480, height: 830 };

  // A finished night: nobody hit the roulette jackpot, Carding is the clear lowest.
  const night = base();
  roll(night.players[0], [1, 4, 5], [25, 90, 1000], 101);
  roll(night.players[1], [2, 2, 2], [30, 70, 50], 102);
  roll(night.players[2], [1, 2, 0], [25, 70, 0], 103);
  Object.assign(night.players[3], { status: 'kept', total: 300, r: 4, at: 104 });
  roll(night.players[4], [4, 3, 2], [40, 80, 50], 105);
  roll(night.players[5], [1, 5, 3], [25, 100, 100], 106);
  roll(night.players[6], [3, 2, 0], [35, 70, 0], 107);
  roll(night.players[7], [2, 3, 1], [30, 80, 20], 108);
  roll(night.players[8], [1, 3, 3], [25, 80, 100], 109);
  roll(night.players[9], [5, 5, 3], [50, 100, 100], 110);
  roll(night.players[10], [0, 0, 0], [20, 50, 0], 111);

  // ---------- before the ending: nothing gives the surprise away ----------
  const page = await open(browser, L, night);
  let txt = await page.text();
  check('lobby says nothing about a lowest-roller prize', !SECRET.test(txt), (txt.match(SECRET) || [''])[0]);
  await page.click('summary'); await page.waitForTimeout(200);
  txt = await page.text();
  check('host tools say nothing about it either', !/lowest/i.test(txt), (txt.match(/lowest[^\n]*/i) || [''])[0]);
  await page.shot('01-lobby-before-ending', true);
  await page.click('[data-action=intro]'); await page.waitForTimeout(500);
  let introText = '';
  for (let k = 0; k < 11; k++) { introText += '\n' + await page.evaluate(() => document.querySelector('.show') ? document.querySelector('.show').innerText : ''); if (await page.$('[data-show=next]')) { await page.click('[data-show=next]'); await page.waitForTimeout(250); } }
  check('the intro never mentions it', !/lowest|surprise|don.t cry/i.test(introText) && /roulette/i.test(introText));
  if (await page.$('.show')) await page.click('[data-show=skip]');
  await page.waitForTimeout(300);

  // ---------- the ending ----------
  await page.click('[data-action=start-finale]'); await page.waitForTimeout(500); await page.click('[data-action=start-finale]');
  await page.waitForTimeout(900);
  await page.shot('02-winner-is');
  let st = await page.saved();
  check('ending is saved as not yet revealed', st.finale && st.finale.stage === 'credits' && st.finale.picked.length === 1);
  await page.click('[data-show=next]'); await page.waitForTimeout(1500); await page.shot('03-big-winner');
  check('big winner is the top earner', /Tita Luz/i.test(await page.locator('.show-big').innerText()) && /1,115/.test(await page.locator('.show').innerText()) && await page.evaluate(() => { const w = document.querySelector('.show-big .w'); const r = w.getBoundingClientRect(); return getComputedStyle(w).backgroundImage.includes('gradient') && r.width > 40; }));
  await page.click('[data-show=next]'); await page.waitForTimeout(900); await page.shot('04-gave-away');
  const given = 1115 + 150 + 95 + 300 + 170 + 225 + 105 + 130 + 205 + 250 + 70;
  check('total given away adds up', (await page.locator('.show-big').innerText()).replace(/\s/g, '') === '₱' + given.toLocaleString('en-US'), await page.locator('.show-big').innerText());
  await page.click('[data-show=next]'); await page.waitForTimeout(900); await page.shot('05-good-night');
  await page.click('[data-show=next]'); await page.waitForTimeout(5200); await page.shot('06-credits');
  await page.waitForTimeout(4500); await page.shot('07-credits-later');
  const creditsText = await page.locator('.credits').innerText();
  check('credits star the whole family and stay silent about the surprise', names.every(n => creditsText.toUpperCase().includes(n.toUpperCase())) && !SECRET.test(creditsText));
  await page.waitForSelector('.show.dark', { timeout: 12000 });
  await page.waitForTimeout(1200); await page.shot('08-blackout');
  await page.waitForSelector('.show-stage.flicker', { timeout: 6000 });
  await page.waitForTimeout(1700); await page.shot('09-but-wait');
  await page.click('[data-show=next]'); await page.waitForTimeout(1300); await page.shot('10-one-more');
  await page.click('[data-show=next]'); await page.waitForTimeout(1100); await page.shot('11-worst-luck');
  await page.click('[data-show=next]'); await page.waitForTimeout(1100); await page.shot('12-belongs-to');
  await page.click('[data-show=next]'); await page.waitForTimeout(1500); await page.shot('13-the-name');
  check('the reveal names the lowest roller', /Carding/i.test(await page.locator('.show-big').innerText()) && /70/.test(await page.locator('.show-kicker').innerText()));
  await page.click('[data-show=next]'); await page.waitForTimeout(1300);
  await page.shot('14-offer-banner');
  check('the banner shows the name in gold', await page.evaluate(() => { const w = document.querySelector('.banner .banner-big .w'); return !!w && /carding/i.test(w.textContent) && getComputedStyle(w).backgroundImage.includes('gradient'); }));
  await page.waitForTimeout(1500); await page.shot('15-offer');
  st = await page.saved();
  check('after the scene the surprise is marked revealed and the offer is on screen', st.finale.stage === 'revealed' && (await page.locator('[data-choice=bag]').count()) === 1 && /One more thing/i.test(await page.locator('.finale h1').innerText()));
  await page.click('[data-choice=bag]'); await page.waitForTimeout(500); await page.click('[data-choice=bag]'); await page.waitForTimeout(2200);
  check('unclaimed roulette jackpot can be offered next', !!(await page.$('[data-action=offer-next]')));
  await page.click('[data-action=offer-next]'); await page.waitForTimeout(900); await page.shot('16-and-one-more');
  await page.waitForTimeout(4300);
  st = await page.saved();
  check('second bag goes to the next lowest roller', st.finale.picked.length === 2 && st.players.find(p => p.id === st.finale.picked[1]).name === 'Tessa', JSON.stringify(st.finale.picked));
  await page.click('[data-choice=cash]'); await page.waitForTimeout(500); await page.click('[data-choice=cash]'); await page.waitForTimeout(700);
  check('she kept the money, so that bag is still on the table for the next lowest', !!(await page.$('[data-action=offer-next]')) && /Tessa kept the money/i.test(await page.locator('.finale').innerText()));
  await page.click('[data-action=offer-next]'); await page.waitForTimeout(900); await page.shot('16b-still-on-the-table');
  await page.waitForTimeout(4300);
  st = await page.saved();
  check('the bag she passed up goes to the next lowest after her', st.finale.picked.length === 3 && st.players.find(p => p.id === st.finale.picked[2]).name === 'Tita Gina' && (await page.locator('[data-choice=bag]').count()) === 1, JSON.stringify(st.finale.picked));
  await page.click('[data-choice=bag]'); await page.waitForTimeout(500); await page.click('[data-choice=bag]'); await page.waitForTimeout(2200);
  st = await page.saved();
  check('with both bags taken, nothing more is offered', !(await page.$('[data-action=offer-next]')) && !(await page.$('[data-choice=bag]')) && Object.values(st.finale.decisions).filter(d => d === 'bag').length === 2);
  await page.shot('17-all-done', true);
  await page.click('text=Back to the record'); await page.waitForTimeout(300); await page.shot('18-lobby-after', true);
  console.log('errors:', page.errors.length ? page.errors.join('\n') : 'none'); results.push(page.errors.length === 0);

  // ---------- refresh before the reveal: still nothing given away ----------
  const mid = JSON.parse(JSON.stringify(night));
  mid.finale = { stage: 'credits', slots: 1, picked: ['fam11'], pending: null, rounds: [], decisions: {} };
  const page2 = await open(browser, L, mid);
  txt = await page2.text();
  check('after a refresh mid-ending the lobby still keeps the secret', !SECRET.test(txt) && /Roll the credits/.test(txt), (txt.match(SECRET) || [''])[0]);
  await page2.click('[data-action=finale]'); await page2.waitForTimeout(600);
  check('and Roll the credits replays the ending', !!(await page2.$('.show')));
  await page2.click('[data-show=skip]'); await page2.waitForTimeout(600);
  check('skipping the ending still reveals the offer', (await page2.saved()).finale.stage === 'revealed' && (await page2.locator('[data-choice=bag]').count()) === 1);

  // ---------- a tie for lowest ----------
  const tie = JSON.parse(JSON.stringify(night));
  roll(tie.players[2], [0, 0, 0], [20, 50, 0], 103);   // Tessa also on 70
  const page3 = await open(browser, L, tie);
  await page3.click('[data-action=start-finale]'); await page3.waitForTimeout(500); await page3.click('[data-action=start-finale]'); await page3.waitForTimeout(500);
  for (let k = 0; k < 4; k++) { await page3.click('[data-show=next]'); await page3.waitForTimeout(200); }
  await page3.waitForSelector('.show.dark', { timeout: 25000 });
  for (let k = 0; k < 5; k++) { await page3.click('[data-show=next]'); await page3.waitForTimeout(300); }
  await page3.waitForTimeout(900); await page3.shot('19-tie');
  check('a tie for lowest is announced as a tie', /tie/i.test(await page3.locator('.show-big').innerText()) && /Tessa and Carding/.test(await page3.locator('.show-cap').innerText()));
  await page3.click('[data-show=next]'); await page3.waitForTimeout(700);
  check('and goes to a roll-off', !!(await page3.$('[data-action=roll-off]')));
  let guard = 0;
  while (await page3.$('[data-action=roll-off]') && guard++ < 20) { await page3.click('[data-action=roll-off]'); await page3.waitForTimeout(2700); }
  await page3.waitForTimeout(1800);
  const st3 = await page3.saved();
  check('roll-off picks one of the tied two', st3.finale.picked.length === 1 && ['fam03', 'fam11'].includes(st3.finale.picked[0]) && (await page3.locator('[data-choice=bag]').count()) === 1);
  results.push(page3.errors.length === 0); if (page3.errors.length) console.log(page3.errors.join('\n'));

  // ---------- everyone took Pera: no surprise, and no mention of one ----------
  const allPera = base();
  allPera.players.forEach((p, i) => Object.assign(p, { status: 'kept', total: 300, r: 4, at: 100 + i }));
  const page4 = await open(browser, L, allPera);
  await page4.click('[data-action=start-finale]'); await page4.waitForTimeout(500); await page4.click('[data-action=start-finale]'); await page4.waitForTimeout(500);
  const dots = await page4.locator('.show-dots i').count();
  await page4.click('[data-show=skip]'); await page4.waitForTimeout(500);
  txt = await page4.text();
  check('with no rollers the ending is just the credits', dots === 5 && !SECRET.test(txt), 'beats: ' + dots + ' ' + (txt.match(SECRET) || [''])[0]);

  // ---------- with a voice: two readings around the silent credits and blackout ----------
  const page5 = await open(browser, L, night, true);
  await page5.click('[data-action=start-finale]'); await page5.waitForTimeout(500); await page5.click('[data-action=start-finale]');
  await page5.waitForSelector('.credits', { timeout: 8000 });
  let calls = await page5.evaluate(() => window.__calls);
  check('voice reads the wrap-up as one reading, then goes quiet for the credits', calls.length === 1 && calls[0].length === 4 && /big winner/.test(calls[0][0].text) && !calls[0].some(l => SECRET.test(l.text)));
  await page5.waitForSelector('.show.dark', { timeout: 25000 });
  await page5.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 20000 });
  await page5.waitForTimeout(1500);
  calls = await page5.evaluate(() => window.__calls);
  check('after the blackout the voice returns with the twist, then asks the question', calls.length >= 3 && Array.isArray(calls[1]) && calls[1].length === 5 && /But wait/.test(calls[1][0].text) && /Carding/.test(calls[1][4].text) && calls[2].length === 1 && /Mystery Bag/.test(calls[2][0].text), JSON.stringify(calls[2]));
  console.log('--- the twist, as spoken ---'); calls[1].forEach(l => console.log('  ' + l.text)); console.log('  ' + calls[2][0].text);
  results.push(page5.errors.length === 0); if (page5.errors.length) console.log(page5.errors.join('\n'));

  // phone look at two key moments
  const ph = await open(browser, { width: 412, height: 915 }, mid);
  await ph.click('[data-action=finale]'); await ph.waitForTimeout(500);
  for (let k = 0; k < 4; k++) { await ph.click('[data-show=next]'); await ph.waitForTimeout(200); }
  await ph.waitForTimeout(6000); await ph.shot('P1-credits');
  await ph.waitForSelector('.show.dark', { timeout: 25000 });
  await ph.click('[data-show=next]'); await ph.waitForTimeout(300); await ph.click('[data-show=next]'); await ph.waitForTimeout(1300); await ph.shot('P2-one-more');
  console.log('phone overflow px:', await ph.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));

  console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
