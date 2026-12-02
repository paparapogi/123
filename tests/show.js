// Rivera Royale: full show on a big landscape tablet, then key screens on a phone and a portrait tablet.
const { chromium } = require('playwright');
const callUp = async (page, name) => { await page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name); await page.waitForTimeout(250); if (await page.$('.show')) { await page.click('[data-show=skip]'); await page.waitForTimeout(300); } };   // the first call-up of a night plays a surprise: skip past it
const S = __dirname + '/out/shots3';
require('fs').mkdirSync(S, { recursive: true });
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy', 'Tita Gina', 'Aida', 'Tanya', 'Sandra', 'Carding'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + String(i + 1).padStart(2, '0'), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

async function open(browser, size, stateObj, opts = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, hasTouch: !!opts.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(([v, sound, seen]) => {
    if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', v);
    if (sound) localStorage.setItem('pamasko-dice:sound', sound);
    if (seen) localStorage.setItem('pamasko-dice:intro-seen', '1');
    const orig = crypto.getRandomValues.bind(crypto);
    window.__forced = [];
    crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
  }, [JSON.stringify({ state: stateObj, dirty: false }), opts.sound || 'off', opts.seen ? '1' : '']);
  await page.goto(URL);
  await page.waitForTimeout(1300);
  page.errors = errors;
  page.overflow = async tag => { const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (o > 0) console.log('OVERFLOW', tag, o + 'px'); return o; };
  page.shot = async (name, full) => { await page.screenshot({ path: `${S}/${name}.png`, fullPage: !!full }); await page.overflow(name); };
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state);
  return page;
}
const passOn = async page => { await page.waitForSelector('text=Pass it on', { timeout: 30000 }); await page.waitForTimeout(450); };

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const L = { width: 1480, height: 830 };

  // ---------- big landscape tablet: the whole show ----------
  const page = await open(browser, L, seed);
  const fonts = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).filter((v, i, a) => a.indexOf(v) === i); });
  console.log('fonts:', fonts.join(', '));
  await page.shot('L01-lobby');
  check('lobby offers Start the show', await page.locator('[data-action=intro]').first().isVisible());

  await page.click('.open-show [data-action=intro]'); await page.waitForTimeout(900);
  await page.shot('L02-intro-1');
  const beatShots = { 1: 'L03-intro-title', 2: 'L04-intro-rj', 3: 'L05-intro-built', 5: 'L06-intro-question', 6: 'L07-intro-dice', 8: 'L08-intro-times', 9: 'L08-intro-roulette', 10: 'L09-intro-rules' };
  for (let k = 1; k < 12; k++) {
    await page.click('[data-show=next]'); await page.waitForTimeout(1000);
    if (beatShots[k]) await page.shot(beatShots[k]);
  }
  await page.click('[data-show=next]'); await page.waitForTimeout(500);
  check('intro ends back in the lobby and is remembered', !(await page.$('.show')) && await page.evaluate(() => localStorage.getItem('pamasko-dice:intro-seen') === '1') && !(await page.$('.open-show')));

  // Tita Luz: Pera o Kapalaran -> Kapalaran -> the 1,000 side
  await callUp(page, "Tita Luz"); await page.waitForTimeout(1300);
  await page.shot('L10-pera-o-kapalaran');
  await page.click('[data-action=to-roll]'); await page.waitForTimeout(1500);
  await page.shot('L11-ready');
  await page.evaluate(() => { window.__forced = [1, 4, 5]; });
  const box = await page.locator('.tray').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up();
  await page.waitForTimeout(3750); await page.shot('L12-on-its-edge');
  await passOn(page); await page.shot('L13-thousand');
  let st = await page.saved();
  check('first player, 1,000 side: 300 kept + 25 + 90 + 1,000 = 1,415', st.players[0].total === 1415 && st.players[0].bonus === 300 && st.players[0].r === 4 && !st.players[0].wheel, JSON.stringify(st.players[0].dice));
  await page.click('text=Pass it on');

  // Aida: die 3 opens the roulette, wheel gives the jackpot bag
  await callUp(page, "Aida"); await page.click('[data-action=to-roll]'); await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__forced = [2, 3, 4, 3]; });
  await page.click('.tray');
  await page.waitForTimeout(250);
  st = await page.saved();
  const aida = st.players.find(p => p.name === 'Aida');
  check('roulette prize is fixed and saved at the throw', aida.status === 'rolled' && aida.wheel && aida.wheel.won === 'bag' && aida.wheel.slots.length === 7 && aida.total === 30 + 80, JSON.stringify([aida.dice, aida.total, aida.wheel]));
  await page.waitForTimeout(4700); await page.shot('L14-roulette-banner');
  await page.waitForSelector('.spin-btn'); await page.waitForTimeout(600);
  await page.shot('L15-wheel-ready');
  await page.click('.spin-btn'); await page.waitForTimeout(2500);
  await page.shot('L16-wheel-spinning');
  await passOn(page); await page.waitForTimeout(2300); await page.shot('L17-wheel-jackpot');
  check('jackpot result shows the bag', (await page.locator('.total-plus').count()) === 1 && (await page.locator('.wedge.won').count()) === 1);
  await page.click('text=Pass it on');

  // Sandra: roulette again -> the bag is gone from the wheel; forced 500
  await callUp(page, "Sandra"); await page.click('[data-action=to-roll]'); await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__forced = [0, 0, 4, 3]; });
  await page.click('.tray');
  await page.waitForSelector('.spin-btn', { timeout: 15000 }); await page.waitForTimeout(400);
  await page.shot('L18-wheel-six-left');
  await page.click('.wheel');
  await passOn(page); await page.waitForTimeout(1200);
  st = await page.saved();
  const sandra = st.players.find(p => p.name === 'Sandra');
  check('second spin: jackpot is off the wheel, 500 won', sandra.wheel.slots.length === 6 && !sandra.wheel.slots.includes('bag') && sandra.wheel.won === 500 && sandra.total === 20 + 50 + 500, JSON.stringify([sandra.wheel.slots, sandra.total]));
  await page.shot('L19-wheel-500');
  await page.click('text=Pass it on');

  // Lola Naty: Pera
  await callUp(page, "Lola Naty"); await page.waitForTimeout(600);
  await page.click('[data-action=keep]'); await page.waitForTimeout(500);
  await page.shot('L20-pera-confirm');
  await page.click('[data-action=keep]'); await page.waitForTimeout(700);
  await page.shot('L21-pera-banner');
  await page.waitForTimeout(2200);

  // Carding: lowest possible, 20 + 50 + 0
  await callUp(page, "Carding"); await page.click('[data-action=to-roll]'); await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__forced = [0, 0, 0]; });
  await page.click('.tray'); await passOn(page); await page.click('text=Pass it on');

  // from here the name wheel decides who goes next
  const spinNext = async () => {
    await page.click('[data-action=pick]');
    if (await page.$('.pick')) { await page.waitForTimeout(400); await page.click('.pick button[data-action=pick-spin]'); }
    await page.waitForSelector('[data-action=to-roll]', { timeout: 20000 });
  };
  await page.shot('L21b-lobby-spin-next');
  await page.click('[data-action=pick]'); await page.waitForTimeout(900);
  await page.shot('L21c-name-wheel');
  await page.click('.pick button[data-action=pick-spin]'); await page.waitForTimeout(2500);
  await page.shot('L21d-name-wheel-spinning');
  await page.waitForSelector('[data-action=to-roll]', { timeout: 20000 });
  await page.click('[data-action=to-roll]'); await page.waitForTimeout(1200); await page.click('.tray');
  for (;;) {
    await Promise.race([page.waitForSelector('text=Pass it on', { timeout: 40000 }), page.waitForSelector('.spin-btn', { timeout: 40000 }), page.waitForSelector('.roll.is-ready', { timeout: 40000 })]);
    if (await page.$('.spin-btn')) { await page.click('.spin-btn'); await page.waitForTimeout(300); continue; }
    if (await page.$('.roll.is-ready')) { await page.waitForTimeout(400); await page.click('.tray'); await page.waitForTimeout(300); continue; }      // the roulette said Roll again
    await page.waitForTimeout(300); await page.click('text=Pass it on'); await page.waitForTimeout(300);
    if (!(await page.locator('[data-action=pick]').count())) break;
    await spinNext();
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1200); await page.click('.tray');
  }
  await page.waitForTimeout(500);
  await page.shot('L22-record', true);
  st = await page.saved();
  console.log('results:', st.players.map(p => `${p.name} ${p.status === 'kept' ? 'pera' : p.dice.join('+') + '=' + p.total + (p.wheel ? ' [wheel ' + p.wheel.won + ']' : '')}`).join(' | '));
  const rolled = st.players.filter(p => p.status === 'rolled');
  check('every total adds up and is in range', rolled.every(p => { const b = p.dice[0] + p.dice[1], v = p.wheel ? p.wheel.won : p.dice[2]; const pay = (typeof v === 'number' ? b + v : /^x\d$/.test(v) ? b * +v.slice(1) : b) + (p.bonus || 0); return p.total === pay && p.total >= 70 && p.total <= 1150 + (p.bonus || 0); }) && rolled.filter(p => p.bonus).length === 1);
  const wins = st.players.filter(p => p.wheel).map(p => p.wheel.won);
  check('no roulette prize was won twice', new Set(wins).size === wins.length, wins.join(','));

  // finale: lowest roller who doesn't already hold a bag
  await page.click('[data-action=start-finale]'); await page.waitForTimeout(500); await page.click('[data-action=start-finale]');
  await page.waitForTimeout(700); await page.click('[data-show=skip]');
  await page.waitForTimeout(900); await page.shot('L23-finale-banner');
  let guard = 0;
  while (await page.$('[data-action=roll-off]') && guard++ < 20) { await page.click('[data-action=roll-off]'); await page.waitForTimeout(2600); }
  await page.waitForTimeout(2200); await page.shot('L24-finale-offer', true);
  st = await page.saved();
  const low = rolled.filter(p => !(p.wheel && p.wheel.won === 'bag')).sort((a, b) => a.total - b.total)[0];
  const pickedP = st.players.find(p => p.id === st.finale.picked[0]);
  check('finale offers the bag to the lowest roller (not the jackpot winner)', st.finale.picked.length === 1 && pickedP.total === low.total, `${pickedP.name} ${pickedP.total}`);
  await page.click('[data-choice=bag]'); await page.waitForTimeout(500); await page.click('[data-choice=bag]'); await page.waitForTimeout(2600);
  await page.shot('L25-finale-done', true);
  check('no second-bag offer when the jackpot was won', !(await page.$('[data-action=offer-next]')));
  await page.click('text=Back to the record'); await page.waitForTimeout(400);
  await page.click('summary'); await page.waitForTimeout(300);
  await page.shot('L26-host-tools', true);
  console.log('landscape errors:', page.errors.length ? page.errors.join('\n') : 'none');
  results.push(page.errors.length === 0);
  const finalState = await page.saved();

  // ---------- jackpot never won: the host can offer the second bag ----------
  const noJack = JSON.parse(JSON.stringify(seed));
  noJack.players.forEach((p, i) => { if (i < 4) Object.assign(p, { status: 'rolled', faces: [0, 0, 1], dice: [20, 50, 20], total: 90 + i * 10, r: 4, at: 100 + i }); });
  noJack.players[0].dice = [20, 50, 20]; noJack.players[0].total = 90;
  noJack.players[1].faces = [1, 0, 1]; noJack.players[1].dice = [25, 50, 20]; noJack.players[1].total = 95;
  noJack.players[2].faces = [2, 0, 1]; noJack.players[2].dice = [30, 50, 20]; noJack.players[2].total = 100;
  noJack.players[3].faces = [3, 0, 1]; noJack.players[3].dice = [35, 50, 20]; noJack.players[3].total = 105;
  const page2 = await open(browser, L, noJack, { seen: true });
  await page2.click('[data-action=start-finale]'); await page2.waitForTimeout(500); await page2.click('[data-action=start-finale]'); await page2.waitForTimeout(600);
  await page2.click('[data-show=skip]'); await page2.waitForTimeout(2600);
  await page2.click('[data-choice=cash]'); await page2.waitForTimeout(500); await page2.click('[data-choice=cash]'); await page2.waitForTimeout(600);
  check('unclaimed jackpot: host can offer it to the next lowest', !!(await page2.$('[data-action=offer-next]')));
  await page2.click('[data-action=offer-next]'); await page2.waitForTimeout(5000);
  const st2 = await page2.saved();
  check('second offer goes to the next lowest roller', st2.finale.picked.length === 2 && st2.players.find(p => p.id === st2.finale.picked[1]).total === 95, JSON.stringify(st2.finale.picked));
  results.push(page2.errors.length === 0); if (page2.errors.length) console.log(page2.errors.join('\n'));

  // ---------- phone and portrait tablet: key screens ----------
  for (const [tag, size] of [['P', { width: 412, height: 915 }], ['T', { width: 924, height: 1400 }]]) {
    const pg = await open(browser, size, seed, { seen: false });
    await pg.shot(`${tag}01-lobby`, true);
    await pg.click('.open-show [data-action=intro]'); await pg.waitForTimeout(900);
    await pg.click('[data-show=next]'); await pg.waitForTimeout(900); await pg.shot(`${tag}02-intro-title`);
    for (let k = 0; k < 4; k++) { await pg.click('[data-show=next]'); await pg.waitForTimeout(300); }
    await pg.waitForTimeout(700); await pg.shot(`${tag}03-intro-question`);
    await pg.click('[data-show=skip]'); await pg.waitForTimeout(400);
    await callUp(pg, "Tito Manny"); await pg.waitForTimeout(1300);
    await pg.shot(`${tag}04-pera-o-kapalaran`, true);
    await pg.click('.sides-info summary'); await pg.waitForTimeout(300); await pg.overflow(tag + ' legend');
    await pg.click('[data-action=to-roll]'); await pg.waitForTimeout(1500);
    await pg.shot(`${tag}05-ready`);
    await pg.evaluate(() => { window.__forced = [5, 5, 4, 4]; });
    await pg.click('.tray');
    await pg.waitForSelector('.spin-btn', { timeout: 15000 }); await pg.waitForTimeout(500);
    await pg.shot(`${tag}06-wheel`);
    await pg.click('.spin-btn'); await passOn(pg); await pg.waitForTimeout(1500);
    await pg.shot(`${tag}07-wheel-result`, true);
    await pg.click('text=Pass it on'); await pg.waitForTimeout(400);
    console.log(tag, 'errors:', pg.errors.length ? pg.errors.join('\n') : 'none');
    results.push(pg.errors.length === 0);
  }
  // final record on the phone
  const ph = await open(browser, { width: 412, height: 915 }, finalState, { seen: true });
  await ph.shot('P08-record', true);

  console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
