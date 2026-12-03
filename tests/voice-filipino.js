// Tagalog paths: a Claude voice service that offers Filipino, and a device that has a Filipino voice.
const { chromium } = require('playwright');
const names = ['Tita Luz', 'Lola Naty', 'Tito Manny'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + (i + 1), name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const mk = async init => {
    const page = await (await browser.newContext({ viewport: { width: 1480, height: 830 } })).newPage();
    page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
    await page.addInitScript(v => { localStorage.setItem('pamasko-dice:game', v); window.__calls = []; window.__said = []; }, JSON.stringify({ state: seed, dirty: false }));
    await page.addInitScript(init);
    await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href); await page.waitForTimeout(900);
    return page;
  };
  const fakeDevice = () => {
    const voices = [{ name: 'Google US English', lang: 'en-US' }, { name: 'Filipino Philippines', lang: 'fil_PH' }];
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      getVoices: () => voices, addEventListener() {}, cancel() {},
      speak(u) { window.__said.push({ text: u.text, voice: u.voice && u.voice.name, lang: u.lang }); setTimeout(() => u.onstart && u.onstart(), 20); setTimeout(() => u.onend && u.onend(), 220); },
    } });
  };

  // 1. Claude voice that offers Filipino: the Tagalog sentence becomes its own line in that language
  const A = await mk(() => {
    let lineCb = null, run = 0;
    const tts = { onState() { return () => {}; }, onLine(fn) { lineCb = fn; return () => {}; }, stop() { run++; return Promise.resolve(); },
      languages: async () => ['en', 'es', 'fil'],
      speak(what, opts) { window.__calls.push({ what, opts }); const mine = ++run, arr = what;
        return new Promise((res, rej) => { let i = 0; (function next() { if (run !== mine) { rej({ code: 'stopped' }); return; } if (i >= arr.length) { res({ playedMs: 1 }); return; } if (lineCb) lineCb({ line: i, id: arr[i].id }); i++; setTimeout(next, 200); })(); }); } };
    window.claude = { use: async n => (n === 'tts' ? tts : null) };
  });
  await A.click('.open-show [data-action=intro]');
  await A.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 15000 });
  const call = await A.evaluate(() => window.__calls[0]);
  const rj = call.what.filter(l => /^b2/.test(l.id));
  check('Filipino on offer: RJ beat is split into an English line and a Tagalog line', rj.length === 2 && rj[0].language === 'en' && /RJ prepared something/.test(rj[0].text) && rj[1].language === 'fil' && /^Si RJ, ang pinaka-poging/.test(rj[1].text), JSON.stringify(rj));
  const ulo = call.what.filter(l => /^b3/.test(l.id));
  check('the lechon ulo beat is one Tagalog line', ulo.length === 1 && ulo[0].language === 'fil' && /^Gusto sanang magpa-lechon ulo/.test(ulo[0].text) && !/\[tl\]/.test(ulo[0].text), JSON.stringify(ulo));
  check('every other beat stays one English line', call.what.filter(l => !/^b[23]/.test(l.id)).every(l => l.language === 'en') && call.what.length === 13);
  check('the show still walks through all 12 beats', await A.evaluate(() => localStorage.getItem('pamasko-dice:intro-seen') === '1'));
  await A.click('summary'); await A.waitForTimeout(200);
  check('host tools say the Filipino voice reads the Tagalog', /Filipino voice reads the Tagalog/.test(await A.locator('.voice-box .fine').innerText()));
  results.push(A.errors.length === 0); if (A.errors.length) console.log(A.errors.join('\n'));

  // 2. No Claude voice, device has a Filipino voice
  const B = await mk(fakeDevice);
  await B.click('summary'); await B.waitForTimeout(200);
  const note = await B.locator('.voice-box .fine').innerText();
  check('device voice: host tools name the Filipino voice', /Filipino voice \(Filipino Philippines\)/.test(note), note);
  await B.click('[data-action=voice-test]'); await B.waitForTimeout(400);
  let said = await B.evaluate(() => window.__said);
  check('device voice: speaks in the Filipino voice, with "Mga" left as written and no marks', said.length === 1 && said[0].voice === 'Filipino Philippines' && /Mga Tito/.test(said[0].text) && !/Manga|\[tl\]/.test(said[0].text) && /pinaka-poging/.test(said[0].text), JSON.stringify(said[0]));
  await B.click('summary');
  await B.evaluate(() => { window.__said = []; });
  await B.click('.open-show [data-action=intro]');
  await B.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 20000 });
  said = await B.evaluate(() => window.__said);
  check('device voice: reads the whole intro line by line', said.length === 12 && said.every(u => u.voice === 'Filipino Philippines'), 'lines: ' + said.length);
  results.push(B.errors.length === 0); if (B.errors.length) console.log(B.errors.join('\n'));

  // 3. Both available: the host can switch between them
  const C = await mk(() => {
    const voices = [{ name: 'Filipino Philippines', lang: 'fil-PH' }];
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voices, addEventListener() {}, cancel() {}, speak(u) { window.__said.push({ text: u.text, voice: u.voice && u.voice.name }); setTimeout(() => u.onend && u.onend(), 150); } } });
    const tts = { onState() { return () => {}; }, onLine() { return () => {}; }, stop() { return Promise.resolve(); }, speak(what) { window.__calls.push({ what }); return new Promise(r => setTimeout(() => r({ playedMs: 1 }), 150)); } };
    window.claude = { use: async n => (n === 'tts' ? tts : null) };
  });
  await C.click('summary'); await C.waitForTimeout(200);
  const btns = await C.locator('[data-action=voice-source]').allInnerTexts();
  check('both voices offered, Claude voice on by default', btns.length === 2 && /Claude voice/.test(btns[0]) && /Filipino voice/.test(btns[1]) && /Claude voice/.test(await C.locator('[data-action=voice-source].on').innerText()), btns.join(' | '));
  await C.click('[data-action=voice-source][data-source=device]'); await C.waitForTimeout(300);
  const after = await C.evaluate(() => ({ said: window.__said.length, calls: window.__calls.length, stored: localStorage.getItem('pamasko-dice:voice-source') }));
  check('switching to the device voice speaks with it and is remembered', after.said === 1 && after.calls === 0 && after.stored === 'device' && /Filipino voice/.test(await C.locator('[data-action=voice-source].on').innerText()), JSON.stringify(after));
  await C.click('[data-action=voice-source][data-source=claude]'); await C.waitForTimeout(300);
  check('and switching back uses the Claude voice again', (await C.evaluate(() => window.__calls.length)) === 1 && (await C.locator('[data-action=voice]').count()) === 4);
  results.push(C.errors.length === 0); if (C.errors.length) console.log(C.errors.join('\n'));

  // the new RJ beat on screen
  const D = await mk(() => { localStorage.setItem('pamasko-dice:sound', 'off'); });
  await D.click('.open-show [data-action=intro]'); await D.waitForTimeout(400);
  await D.click('[data-show=next]'); await D.waitForTimeout(200); await D.click('[data-show=next]'); await D.waitForTimeout(1300);
  await D.screenshot({ path: __dirname + '/out/shots4/20-rj-beat.png' });
  const cap = await D.locator('.show-cap').innerText();
  check('caption shows the Tagalog line without marks', /Si RJ, ang pinaka-poging pinsan at pamangkin ninyo/.test(cap) && !/\[tl\]/.test(cap));
  const ph = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage();
  await ph.addInitScript(v => { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:sound', 'off'); }, JSON.stringify({ state: seed, dirty: false }));
  await ph.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href); await ph.waitForTimeout(900);
  await ph.click('.open-show [data-action=intro]'); await ph.waitForTimeout(300);
  await ph.click('[data-show=next]'); await ph.waitForTimeout(200); await ph.click('[data-show=next]'); await ph.waitForTimeout(1300);
  await ph.screenshot({ path: __dirname + '/out/shots4/21-rj-beat-phone.png' });
  console.log('phone overflow px:', await ph.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));

  console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
