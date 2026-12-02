// The AI voice (ElevenLabs), against a stand-in for its API: setup, caching, fetching ahead, and what happens when it fails.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const S = __dirname + '/out/shotsai';
require('fs').mkdirSync(S, { recursive: true });
const PORT = 8774, URL = `http://127.0.0.1:${PORT}/index.html`;
const KEY = 'sk_test_0123456789abcdef0123456789abcdef';
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => (name === 'Tito Nonoy' ? { id: 'fam' + i, name, status: 'kept', faces: null, dice: null, total: 300, r: 4, at: i } : { id: 'fam' + i, name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const callUp = (page, name) => page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);

// a short, real sound file: 0.25 s of quiet tone as 16-bit mono WAV
function wav() {
  const rate = 8000, n = 2000, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 6) * 800), 44 + i * 2);
  return b;
}
const MODELS = [
  { model_id: 'eleven_v3', name: 'Eleven v3', can_do_text_to_speech: true, token_cost_factor: 1, languages: [{ language_id: 'en', name: 'English' }, { language_id: 'fil', name: 'Filipino' }] },
  { model_id: 'eleven_multilingual_v2', name: 'Eleven Multilingual v2', can_do_text_to_speech: true, token_cost_factor: 1, languages: [{ language_id: 'en', name: 'English' }, { language_id: 'fil', name: 'Filipino' }] },
  { model_id: 'eleven_flash_v2_5', name: 'Eleven Flash v2.5', can_do_text_to_speech: true, token_cost_factor: 0.5, languages: [{ language_id: 'en', name: 'English' }, { language_id: 'fil', name: 'Filipino' }] },
  { model_id: 'eleven_monolingual_v1', name: 'Eleven English v1', can_do_text_to_speech: true, token_cost_factor: 1, languages: [{ language_id: 'en', name: 'English' }] },
  { model_id: 'eleven_english_sts_v2', name: 'Voice changer', can_do_text_to_speech: false, token_cost_factor: 1, languages: [{ language_id: 'en', name: 'English' }] },
];
const VOICES = { voices: [
  { voice_id: 'vGeorge', name: 'George', category: 'premade', labels: { accent: 'british', gender: 'male', description: 'warm' }, verified_languages: [{ language: 'en', model_id: 'eleven_multilingual_v2' }] },
  { voice_id: 'vMaria', name: 'Maria', category: 'professional', labels: { accent: 'filipino', gender: 'female' }, verified_languages: [{ language: 'fil', model_id: 'eleven_multilingual_v2' }, { language: 'en', model_id: 'eleven_multilingual_v2' }] },
  { voice_id: 'vAria', name: 'Aria', category: 'premade', labels: { accent: 'american', gender: 'female' }, verified_languages: [{ language: 'en', model_id: 'eleven_v3' }] },
], has_more: false, total_count: 3 };

async function open(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const api = { tts: [], gets: [], mode: 'ok', delay: 60, now: 0, peak: 0, used: 1234 };
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await ctx.route('https://api.elevenlabs.io/**', async route => {
    const rq = route.request(), u = new (require('url').URL)(rq.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const key = rq.headers()['xi-api-key'];
    const json = (status, body) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, cors), body: JSON.stringify(body) });
    if (api.mode === 'offline') return route.abort('internetdisconnected');
    if (rq.method() === 'GET') {
      api.gets.push({ path: u.pathname + u.search, key });
      if (key !== KEY && u.pathname !== '/v1/models') return json(401, { detail: { status: 'invalid_api_key', message: 'Invalid API key' } });
      if (u.pathname === '/v1/models') return json(200, MODELS);
      if (u.pathname === '/v2/voices') return json(200, VOICES);
      if (u.pathname === '/v1/user/subscription') return json(200, { tier: 'free', character_count: api.used, character_limit: 10000 });
      return json(404, { detail: { status: 'not_found', message: 'nope' } });
    }
    const body = JSON.parse(rq.postData() || '{}');
    api.tts.push({ voice: decodeURIComponent(u.pathname.split('/').pop()), query: u.search, key, text: body.text, model: body.model_id, extra: Object.keys(body).filter(k => k !== 'text' && k !== 'model_id'), at: Date.now() });
    api.now += 1; api.peak = Math.max(api.peak, api.now);
    await new Promise(r => setTimeout(r, api.delay));
    api.now -= 1;
    if (api.mode === 'quota') return json(401, { detail: { status: 'quota_exceeded', message: 'This request exceeds your quota of 10000.' } });
    if (api.mode === 'hiccup') { api.mode = 'ok'; return json(500, { detail: { status: 'server_error', message: 'try again' } }); }
    api.used += (body.text || '').length;
    return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'audio/mpeg' }, cors), body: wav() });
  });
  // every recorded clip is in the voice folder: the AI voice must still fetch and read every line itself
  await ctx.route('**/voice/*.{mp3,wav,m4a}', route => route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: wav() }));
  await page.addInitScript(([v, host]) => {
    if (!localStorage.getItem('pamasko-dice:game')) { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:intro-seen', '1'); }
    window.__said = []; window.__played = 0; window.__forced = [];
    const orig = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
    // the device's own voice, standing in: it only notes what it was asked to say
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ name: 'Google US English', lang: 'en-US' }], addEventListener() {}, cancel() {},
      speak(u) { window.__said.push(u.text); setTimeout(() => u.onstart && u.onstart(), 10); setTimeout(() => u.onend && u.onend(), 120); } } });
    // count the clips that actually start playing
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function () { if (this.buffer && Math.abs(this.buffer.duration - 0.25) < 0.004) window.__played += 1; return start.apply(this, arguments); };
    if (host) window.claude = { use: async () => null };
  }, [JSON.stringify({ state: seed, dirty: false }), !!opts.host]);
  await page.goto(URL); await page.waitForTimeout(800);
  page.api = api; page.errors = errors;
  page.said = () => page.evaluate(() => window.__said.splice(0));
  page.played = () => page.evaluate(() => { const n = window.__played; window.__played = 0; return n; });
  page.box = async () => (await page.locator('.voice-box').innerText()).replace(/\s+/g, ' ');
  page.shot = name => page.screenshot({ path: `${S}/${name}.png`, fullPage: true });
  return page;
}

(async () => {
  const srv = spawn(process.execPath, [require('path').resolve(__dirname, '..', 'serve.mjs'), String(PORT), require('path').resolve(__dirname, '..')], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 900));
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) });
  try {
    const page = await open(browser), api = page.api;
    await page.click('.host summary'); await page.waitForTimeout(300);

    // ---- setting it up ----
    let t = await page.box();
    check('host tools offer the AI voice beside the device voice', /AI voice \(ElevenLabs\)/.test(t) && /This device’s voice/.test(t));
    check('nothing is sent to ElevenLabs before a key is given', api.gets.length === 0 && api.tts.length === 0);
    await page.click('[data-source=ai]'); await page.waitForTimeout(400);
    t = await page.box();
    check('choosing it asks for the key and says where it goes', (await page.locator('#ai-key').count()) === 1 && /kept on this device only/.test(t) && (await page.locator('#ai-key').getAttribute('type')) === 'password');
    check('and nothing is said in the device voice meanwhile', (await page.said()).length === 0);
    await page.shot('01-key-form');
    await page.fill('#ai-key', 'abc'); await page.click('#ai-form button'); await page.waitForTimeout(300);
    check('a scrap of a key is refused on the spot', /does not look like a whole key/.test(await page.box()) && api.gets.length === 0);
    await page.fill('#ai-key', '  ' + KEY + ' '); await page.click('#ai-form button');
    await page.waitForSelector('#ai-voice', { timeout: 8000 }); await page.waitForTimeout(300);
    t = await page.box();
    check('the key is checked and the account is read', api.gets.length === 3 && api.gets.every(g => g.key === KEY) && api.gets.some(g => g.path === '/v2/voices?page_size=100') && api.gets.some(g => g.path === '/v1/user/subscription') && api.gets.some(g => g.path === '/v1/models'), api.gets.map(g => g.path).join(' '));
    check('status shows the plan and the characters used', /AI voice is ready/.test(t) && /Free plan: 1,234 of 10,000 characters used/.test(t), t.slice(0, 260));
    const vopts = await page.locator('#ai-voice option').allTextContents(), mopts = await page.locator('#ai-model option').allTextContents();
    check('voices are listed, the Filipino one first and chosen', vopts.length === 3 && /^Maria · Filipino/.test(vopts[0]) && (await page.locator('#ai-voice').inputValue()) === 'vMaria', vopts.join(' | '));
    check('only models that speak Filipino are offered; the steady one is the default', mopts.length === 3 && !mopts.some(m => /English v1|Voice changer/.test(m)) && (await page.locator('#ai-model').inputValue()) === 'eleven_multilingual_v2' && mopts.some(m => /Flash.*0\.5× the credits/.test(m)), mopts.join(' | '));
    const stored = await page.evaluate(() => ({ key: localStorage.getItem('pamasko-dice:ai-key'), game: localStorage.getItem('pamasko-dice:game'), src: localStorage.getItem('pamasko-dice:voice-source') }));
    check('the key is kept apart from the saved game', stored.key === KEY && !stored.game.includes(KEY) && stored.src === 'ai');
    check('the page text never shows the key', !(await page.content()).includes(KEY));
    await page.shot('02-ready');

    // ---- trying it out ----
    await page.click('[data-action=voice-test]'); await page.waitForTimeout(900);
    check('Test the voice asks ElevenLabs for one short line in the chosen voice and model', api.tts.length === 1 && api.tts[0].voice === 'vMaria' && api.tts[0].model === 'eleven_multilingual_v2' && api.tts[0].key === KEY && api.tts[0].text === 'Mga Tito, mga Tita! Welcome to Rivera Royale. Pera... o kapalaran?' && api.tts[0].extra.length === 0 && /output_format=mp3_44100_128/.test(api.tts[0].query), JSON.stringify(api.tts[0]));
    check('and plays it, not the device voice', (await page.played()) === 1 && (await page.said()).length === 0);
    await page.click('[data-action=voice-test]'); await page.waitForTimeout(600);
    check('the same line again costs nothing', api.tts.length === 1 && (await page.played()) === 1);
    await page.selectOption('#ai-voice', 'vGeorge'); await page.waitForTimeout(300);
    await page.click('[data-action=voice-test]'); await page.waitForTimeout(900);
    check('another voice is fetched as its own clip', api.tts.length === 2 && api.tts[1].voice === 'vGeorge' && (await page.played()) === 1);
    await page.selectOption('#ai-voice', 'vMaria'); await page.waitForTimeout(300);

    // ---- a turn: lines are fetched before they are needed ----
    await page.evaluate(() => { window.__forced = [0]; });        // the name wheel will stop on Tita Luz
    await page.click('[data-action=pick]'); await page.waitForSelector('.pick'); await page.waitForTimeout(900);
    let n0 = api.tts.length;
    await page.click('button[data-action=pick-spin]'); await page.waitForTimeout(1500);
    const early = api.tts.slice(n0).map(x => x.text);
    check('while the name wheel is still turning, the call-up line is already fetched', early.length === 1 && /Tita Luz/.test(early[0]) && /o kapalaran\?/.test(early[0]) && (await page.locator('.choice').count()) === 0, early.join(' | '));
    await page.waitForSelector('.choice', { timeout: 20000 }); await page.waitForTimeout(900);
    check('the call-up is spoken from that clip, and the likely answer is fetched', (await page.played()) >= 1 && api.tts.slice(n0).length === 2 && /Kapalaran/.test(api.tts[api.tts.length - 1].text), api.tts.slice(n0).map(x => x.text).join(' | '));
    n0 = api.tts.length;
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1500);
    check('Kapalaran is answered without a new request', api.tts.length === n0 && (await page.played()) >= 1);
    await page.evaluate(() => { window.__forced = [0, 0, 5]; });      // 20 + 50 + 1,000
    await page.click('.roll-cta [data-action=roll]'); await page.waitForTimeout(700);
    const res = api.tts.slice(n0).map(x => x.text);
    check('the result line is fetched the moment the dice are thrown, long before they stop', res.length === 1 && !(await page.$('text=Pass it on')) && /Tita Luz/.test(res[0]), res.join(' | '));
    check('amounts go to the voice as words: no digits, no peso sign', /one thousand seventy pesos/.test(res[0]) && !/[\d₱]/.test(res[0]), res[0]);
    await page.waitForSelector('text=Pass it on', { timeout: 30000 }); await page.waitForTimeout(1600);
    check('and the result is read from that clip when the dice stop', api.tts.length === n0 + 1 && (await page.played()) >= 1 && (await page.said()).length === 0);
    await page.click('text=Pass it on'); await page.waitForTimeout(500);

    // Pera: the reply is fetched when "final answer?" is asked
    await callUp(page, 'Andrea'); await page.waitForTimeout(900);
    n0 = api.tts.length;
    await page.click('[data-action=keep]'); await page.waitForTimeout(700);
    check('asking "final answer?" fetches the Pera line', api.tts.length === n0 + 1 && /Andrea|Pera|three hundred pesos/i.test(api.tts[n0].text) && /three hundred pesos/i.test(api.tts[n0].text), api.tts[n0] && api.tts[n0].text);
    await page.click('[data-action=keep]'); await page.waitForTimeout(900);
    check('so Pera is announced at once', api.tts.length === n0 + 1 && (await page.played()) >= 1);
    await page.waitForTimeout(2200);

    // ---- getting the show ready ----
    await page.click('.host summary').catch(() => {}); await page.waitForTimeout(200);
    if (!(await page.locator('[data-action=ai-prepare]').isVisible())) { await page.click('.host summary'); await page.waitForTimeout(200); }
    t = await page.box();
    check('the button says roughly what it will cost', /fetches the intro and the other fixed lines now \(about [\d,]+ characters, once\)/.test(t), t.slice(-240));
    n0 = api.tts.length; api.peak = 0; api.delay = 150;
    await page.click('[data-action=ai-prepare]');
    await page.waitForFunction(() => /All \d+ fixed lines are stored/.test(document.querySelector('.voice-box').innerText), null, { timeout: 30000 });
    api.delay = 60;
    const prepped = api.tts.slice(n0);
    t = await page.box();
    check('Get the show ready fetches every fixed line once', prepped.length >= 20 && prepped.length <= 22 && new Set(prepped.map(x => x.text)).size === prepped.length && /All 22 fixed lines are stored on this device/.test(t), prepped.length + ' requests; ' + t.slice(-120));
    check('never more than two requests at a time', api.peak === 2, 'peak ' + api.peak);
    check('the intro lines are sent clean: no marks, no curly quotes', prepped.every(x => !/\[tl\]|\[\/tl\]|[₱’“”]/.test(x.text)) && prepped.some(x => /pinaka-poging pinsan/.test(x.text)) && prepped.some(x => /three hundred pesos/.test(x.text)));
    check('the count of characters used is refreshed', /Free plan: (?!1,234)[\d,]+ of 10,000/.test(t), t.slice(0, 120));
    await page.shot('03-prepared');
    n0 = api.tts.length;
    await page.click('[data-action=intro]'); await page.waitForSelector('.show'); await page.waitForTimeout(400);
    await page.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 60000 });
    const introPlayed = await page.played(), introSaid = await page.said(), introNew = api.tts.slice(n0).map(x => x.text);
    check('the intro then plays through with no request at all', introNew.length === 0 && introPlayed === 12 && introSaid.length === 0, `played ${introPlayed}, device said ${introSaid.length}, new requests ${introNew.length}: ${introNew.join(' | ').slice(0, 200)}`);

    // ---- it survives a refresh ----
    await page.reload(); await page.waitForTimeout(1500);
    await page.click('.host summary'); await page.waitForTimeout(400);
    n0 = api.tts.length;
    await page.click('[data-action=voice-test]'); await page.waitForTimeout(900);
    check('after a refresh the key, the voice and the stored clips are all still there', (await page.locator('#ai-voice').inputValue()) === 'vMaria' && api.tts.length === n0 && (await page.played()) === 1);

    // ---- when it goes wrong ----
    api.mode = 'hiccup';
    await callUp(page, 'Tessa'); await page.waitForTimeout(2600);
    check('one failed request is tried again and nobody notices', (await page.played()) >= 1 && (await page.said()).length === 0 && (await page.locator('.choice').count()) === 1);
    api.mode = 'offline';
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(600);
    await page.evaluate(() => { window.__forced = [0, 0, 1]; });
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('text=Pass it on', { timeout: 30000 }); await page.waitForTimeout(2600);
    let said = await page.said();
    check('with no internet the device voice reads the line instead, so the show goes on', said.some(x => /Tessa/.test(x) && /120 pesos/.test(x)), said.join(' | '));
    await page.click('text=Pass it on'); await page.waitForTimeout(500);
    api.mode = 'ok';
    await callUp(page, 'Lola Naty'); await page.waitForTimeout(1500);
    check('and the AI voice is back as soon as the internet is', (await page.played()) >= 1);
    api.mode = 'quota';
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(500);
    await page.evaluate(() => { window.__forced = [1, 1, 1]; });
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('text=Pass it on', { timeout: 30000 }); await page.waitForTimeout(2600);
    said = await page.said();
    check('out of credits: the device voice takes over', said.some(x => /Lola Naty/.test(x) && /130 pesos/.test(x)), said.join(' | '));
    await page.click('text=Pass it on'); await page.waitForTimeout(500);
    t = await page.box();
    check('and host tools say why, with a way to try again', /out of credits/.test(t) && /exceeds your quota/.test(t) && (await page.locator('[data-action=ai-retry]').count()) === 1, t.slice(0, 300));
    await page.shot('04-out-of-credits');
    n0 = api.tts.length;
    await callUp(page, 'Tito Manny'); await page.waitForTimeout(900);
    check('while it is down no more requests are made', api.tts.length === n0 && (await page.said()).some(x => /Tito Manny/.test(x)));
    await page.click('[data-action=home]'); await page.waitForTimeout(300);
    api.mode = 'ok';
    await page.click('[data-action=ai-retry]'); await page.waitForSelector('#ai-voice', { timeout: 8000 }); await page.waitForTimeout(300);
    check('Try again brings it back', /AI voice is ready/.test(await page.box()));

    // ---- a wrong key ----
    await page.click('[data-action=ai-forget]'); await page.waitForTimeout(600); await page.click('[data-action=ai-forget]'); await page.waitForTimeout(500);
    check('Remove the key forgets it', (await page.evaluate(() => localStorage.getItem('pamasko-dice:ai-key'))) === null && (await page.locator('#ai-key').count()) === 1);
    await page.fill('#ai-key', 'sk_wrong_0123456789abcdef0123456789'); await page.click('#ai-form button'); await page.waitForTimeout(1200);
    t = await page.box();
    check('a key ElevenLabs rejects is reported plainly', /did not accept the key/.test(t) && (await page.locator('#ai-voice').count()) === 0, t.slice(0, 200));
    check('no errors', page.errors.length === 0, page.errors.join('; '));
    await page.context().close();

    // ---- inside Claude the option is not offered ----
    const inClaude = await open(browser, { host: true });
    await inClaude.waitForTimeout(600);
    await inClaude.click('.host summary'); await inClaude.waitForTimeout(300);
    check('inside Claude the AI voice is not offered and nothing is sent', !/AI voice/.test(await inClaude.box()) && inClaude.api.gets.length === 0 && inClaude.api.tts.length === 0);
    await inClaude.context().close();
  } catch (e) {
    results.push(false); console.log('FAIL crashed: ' + e.message.split('\n')[0]);
  }
  console.log(results.every(Boolean) ? `ALL PASS (${results.length})` : 'SOME FAILED');
  await browser.close(); srv.kill();
})();
