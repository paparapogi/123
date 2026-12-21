// The background music: it plays while the show is on a stage, rests in the lobby, and stops for
// the mute button and for its own switch in Host tools. Notes are counted as the page makes them.
const { chromium } = require('playwright');
const names = ['Tita Luz', 'Andrea', 'Tessa'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const check = (label, ok, detail) => console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail !== undefined && !ok ? ' :: ' + detail : ''}`);

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(game => {
    try {
      if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', game);
      localStorage.setItem('pamasko-dice:intro-seen', '1');
    } catch (e) { /* no storage on a blank page */ }
    window.__notes = 0;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const make = Ctx.prototype.createOscillator;
    Ctx.prototype.createOscillator = function () { window.__notes += 1; return make.apply(this, arguments); };
  }, JSON.stringify({ state: seed, dirty: false }));
  const notes = () => page.evaluate(() => window.__notes);
  /** How many notes the page makes over a stretch of quiet time, with nothing being tapped. */
  const heard = async ms => { const a = await notes(); await page.waitForTimeout(ms); return (await notes()) - a; };
  const callUp = async name => {
    if (!(await page.$('.host[open]'))) await page.click('.host summary');
    await page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);
    await page.waitForSelector('[data-action=to-roll]');
    await page.waitForTimeout(700);      // let the sounds of the call-up go by
  };

  await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href);
  await page.waitForTimeout(500);
  await page.click('#sound-btn'); await page.waitForTimeout(450); await page.click('#sound-btn');      // off, then on: the first tap that makes a sound
  await page.waitForTimeout(600);
  check('the lobby is quiet', (await heard(1500)) === 0);

  await page.click('.host summary');
  check('Host tools has the music switch, and it starts on', (await page.locator('[data-action=music]').innerText()) === 'Turn the music off');
  await callUp('Andrea');
  const turn = await heard(2000);
  check('the music plays while a player is deciding', turn >= 8, turn);

  await page.click('#sound-btn'); await page.waitForTimeout(500);
  const muted = await heard(1500);
  check('the mute button stops it', muted === 0, muted);
  await page.click('#sound-btn'); await page.waitForTimeout(600);
  const back = await heard(1500);
  check('and turning the sound on brings it back', back >= 6, back);

  await page.click('.back'); await page.waitForTimeout(700);
  const lobby = await heard(1500);
  check('back in the lobby it rests', lobby === 0, lobby);

  if (!(await page.$('.host[open]'))) await page.click('.host summary');
  await page.click('[data-action=music]'); await page.waitForTimeout(200);
  check('the switch now offers to turn it on, and the choice is saved', (await page.locator('[data-action=music]').innerText()) === 'Turn the music on' && (await page.evaluate(() => localStorage.getItem('pamasko-dice:music'))) === 'off');
  await callUp('Tessa');
  const off = await heard(1500);
  check('turned off in Host tools, a turn is played without it', off === 0, off);

  await page.reload(); await page.waitForTimeout(500);
  await page.click('.host summary');
  check('a refresh keeps it off', (await page.locator('[data-action=music]').innerText()) === 'Turn the music on');
  await page.click('[data-action=music]'); await page.waitForTimeout(200);
  await page.click('#sound-btn'); await page.waitForTimeout(450); await page.click('#sound-btn'); await page.waitForTimeout(600);
  await callUp('Tessa');
  const again = await heard(2000);
  check('turned on again, it plays', again >= 8, again);

  await page.click('[data-action=to-roll]'); await page.waitForTimeout(600);
  const waiting = await heard(1500);
  await page.click('[data-action=roll] .btn'); await page.waitForTimeout(300);
  const moving = await heard(1500);
  check('it lifts while the dice are moving', moving > waiting, `${waiting} then ${moving}`);

  console.log('errors:', errors.length ? errors.join('; ') : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
