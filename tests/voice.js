// Checks the announcer against a stand-in for the page's voice service.
const { chromium } = require('playwright');
const callUp = (page, name) => page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);
const names = ['Tita Luz', 'Andrea', 'Lola Naty', 'Tito Manny', 'Aida'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const page = await (await browser.newContext({ viewport: { width: 1480, height: 830 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(v => {
    localStorage.setItem('pamasko-dice:game', v);
    const orig = crypto.getRandomValues.bind(crypto);
    window.__forced = [];
    crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
    window.__calls = []; window.__stops = 0; window.__mode = 'ok';
    let lineCb = null, stateCb = null, run = 0;
    const tts = {
      onState(fn) { stateCb = fn; return () => {}; },
      onLine(fn) { lineCb = fn; return () => {}; },
      stop() { run++; window.__stops++; if (stateCb) stateCb({ state: 'idle', reason: 'stopped' }); return Promise.resolve(); },
      speak(what, opts) {
        window.__calls.push({ what, opts });
        if (window.__mode === 'rate') return Promise.reject({ code: 'rate_limited', retryAfterMs: 2500 });
        if (window.__mode === 'off') return Promise.reject({ code: 'not_granted' });
        const mine = ++run;
        const linesArr = Array.isArray(what) ? what : [{ text: what }];
        return new Promise((res, rej) => {
          let i = 0;
          if (stateCb) stateCb({ state: 'speaking' });
          (function next() {
            if (run !== mine) { rej({ code: 'stopped', reason: 'replaced' }); return; }
            if (i >= linesArr.length) { if (stateCb) stateCb({ state: 'idle', reason: 'completed' }); res({ playedMs: 1 }); return; }
            if (lineCb) lineCb({ line: i, id: linesArr[i].id });
            i++; setTimeout(next, 260);
          })();
        });
      },
    };
    window.claude = { use: async n => (n === 'tts' ? tts : null) };
  }, JSON.stringify({ state: seed, dirty: false }));
  await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href);
  await page.waitForTimeout(900);

  // the intro is driven by the voice, line by line
  await page.click('.open-show [data-action=intro]');
  await page.waitForTimeout(80);
  const firstCap = await page.locator('.show-cap').innerText();
  await page.waitForTimeout(1900);
  const dotsMid = await page.locator('.show-dots i.on').count();
  await page.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 15000 });
  const call = await page.evaluate(() => window.__calls[0]);
  check('intro is one reading of 12 lines, each tagged, in English', Array.isArray(call.what) && call.what.length === 12 && call.what.every((l, i) => l.id === 'b' + i && l.language === 'en') && call.opts.voice === 'buttery');
  check('beats follow the voice', dotsMid >= 4 && dotsMid < 12, 'dots lit mid-way: ' + dotsMid);
  check('spoken text says "Manga", the caption shows "Mga"', /Manga Tito/.test(call.what[0].text) && /Mga Tito/.test(firstCap) && /Lola Naty/.test(call.what[0].text));
  check('nothing unpronounceable is sent to the voice', call.what.every(l => !/[₱’“”]/.test(l.text)), call.what[4].text);
  check('intro has the pogi line and no mention of Claude, AI or Rafael', call.what.some(l => /pinaka-poging pinsan at pamangkin ninyo/.test(l.text)) && !call.what.some(l => /Claude|\bAI\b|Rafael|\[tl\]/.test(l.text)) && call.what.some(l => /\bRJ\b/.test(l.text)));
  console.log('--- the script ---'); call.what.forEach((l, i) => console.log(String(i + 1).padStart(2), l.text));
  const total = call.what.reduce((n, l) => n + l.text.length, 0);
  console.log('script length:', total, 'characters,', call.what.map(l => l.text).join(' ').split(/\s+/).length, 'words');
  check('intro closes itself when the voice finishes', !(await page.$('.show')));

  // calling someone up
  await page.evaluate(() => { window.__calls = []; });
  await callUp(page, "Tito Manny"); await page.waitForTimeout(90);
  const talking = await page.evaluate(() => document.getElementById('sound-btn').classList.contains('speaking'));
  await page.waitForTimeout(350);
  let said = await page.evaluate(() => window.__calls.map(c => (Array.isArray(c.what) ? c.what.map(l => l.text).join(' ') : c.what)));
  const surprise = await page.evaluate(() => window.__calls[0] && Array.isArray(window.__calls[0].what) ? window.__calls[0].what.map(l => l.text) : []);
  check('the first call-up is read as a four-line surprise: the question, but wait, the news, the punchline', surprise.length === 4 && /o kapalaran\?/.test(surprise[0]) && /But wait/.test(surprise[1]) && /gets both/.test(surprise[2]) && /AT kapalaran!/.test(surprise[3]) && (await page.locator('.show').count()) === 1, surprise.join(' | '));
  check('calling the first player announces Pera AT Kapalaran', said.length === 1 && /Tito Manny/.test(said[0]) && /Pera\.\.\. AT kapalaran!/.test(said[0]) && /three hundred/.test(said[0]), said[0]);
  check('speaker button shows the voice is talking', talking);
  await page.click('[data-action=to-roll]'); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__forced = [0, 0, 5]; });
  await page.click('.tray');
  await page.waitForSelector('text=Pass it on', { timeout: 20000 }); await page.waitForTimeout(1200);
  said = await page.evaluate(() => window.__calls.map(c => (Array.isArray(c.what) ? c.what.map(l => l.text).join(' ') : c.what)));
  check('the free roll and the result are announced, with the 300 added on', said.some(t => /free roll/i.test(t)) && said.some(t => /1,070 pesos/.test(t) && /Plus the 300 you already had\. That's 1,370 pesos in all!/.test(t)), said.slice(1).join(' | '));
  await page.click('text=Pass it on');

  // rate limited: stays quiet, keeps playing, then recovers
  await page.evaluate(() => { window.__calls = []; });
  await callUp(page, "Aida"); await page.waitForTimeout(450);
  said = await page.evaluate(() => window.__calls.map(c => (Array.isArray(c.what) ? c.what.map(l => l.text).join(' ') : c.what)));
  check('calling anyone after that asks Pera o Kapalaran out loud', said.length === 1 && /Aida/.test(said[0]) && /Pera\.\.\. o kapalaran\?/.test(said[0]), said[0]);
  await page.click('[data-action=home]'); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__mode = 'rate'; window.__calls = []; });
  await callUp(page, "Aida"); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__mode = 'ok'; });
  await page.click('[data-action=to-roll]'); await page.waitForTimeout(200);
  let n1 = await page.evaluate(() => window.__calls.length);
  check('after a rate limit the announcer waits instead of retrying', n1 === 1, 'calls: ' + n1);
  await page.waitForTimeout(2600);
  await page.click('.tray'); await page.waitForTimeout(300);
  for (;;) {      // the roulette may ask for another spin, or hand the dice back for another roll
    await Promise.race([page.waitForSelector('text=Pass it on', { timeout: 40000 }), page.waitForSelector('.spin-btn', { timeout: 40000 }), page.waitForSelector('.roll.is-ready', { timeout: 40000 })]);
    if (await page.$('.spin-btn')) { await page.click('.spin-btn'); await page.waitForTimeout(300); continue; }
    if (await page.$('.roll.is-ready')) { await page.waitForTimeout(400); await page.click('.tray'); await page.waitForTimeout(300); continue; }
    break;
  }
  await page.waitForTimeout(1500);
  let n2 = await page.evaluate(() => window.__calls.length);
  check('and speaks again once the wait is over', n2 > n1, 'calls: ' + n2);
  await page.click('text=Pass it on');

  // muting stops the voice; switched off by the viewer: silent for good, with an explanation
  await callUp(page, "Andrea"); await page.waitForTimeout(150);
  const stopsBefore = await page.evaluate(() => window.__stops);
  await page.click('#sound-btn'); await page.waitForTimeout(100);
  check('muting stops the voice mid-sentence', (await page.evaluate(() => window.__stops)) > stopsBefore);
  await page.click('#sound-btn');
  await page.evaluate(() => { window.__mode = 'off'; window.__calls = []; });
  await page.click('.back'); await callUp(page, "Andrea"); await page.waitForTimeout(200);
  await page.click('.back'); await callUp(page, "Lola Naty"); await page.waitForTimeout(200);
  const offCalls = await page.evaluate(() => window.__calls.length);
  await page.click('.back'); await page.click('summary'); await page.waitForTimeout(200);
  const note = await page.locator('.voice-box .fine').innerText();
  check('if reading aloud is switched off, the page goes quiet and says why', offCalls === 1 && /switched off/.test(note), note);

  console.log('errors:', errors.length ? errors.join('; ') : 'none');
  results.push(errors.length === 0);
  console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
