// The recorded voice: clips in the site's voice/ folder, found by file name, with another voice for anything missing.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, 'out', 'recsite'), VOICE = path.join(SITE, 'voice'), S = path.join(__dirname, 'out', 'shotsrec');
fs.rmSync(SITE, { recursive: true, force: true }); fs.mkdirSync(VOICE, { recursive: true }); fs.mkdirSync(S, { recursive: true });
fs.copyFileSync(path.resolve(__dirname, '..', 'index.html'), path.join(SITE, 'index.html'));
const PORT = 8775, URL = `http://127.0.0.1:${PORT}/index.html`;
const names = ['Tita Luz', 'Andrea', 'Tessa', 'Lola Naty', 'Tito Manny', 'Tito Nonoy', 'Tita Gina', 'Aida', 'Tanya', 'Sandra', 'Carding'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => ({ id: 'fam' + i, name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const callUp = (page, name) => page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);
function wav() {
  const rate = 8000, n = 2000, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 6) * 800), 44 + i * 2);
  return b;
}

(async () => {
  const srv = spawn(process.execPath, [require('path').resolve(__dirname, '..', 'serve.mjs'), String(PORT), SITE], { stdio: 'ignore', env: { ...process.env, RIVERA_NO_VOICE: '' } });      // this check fills its own voice folder
  await new Promise(r => setTimeout(r, 900));
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [], outside = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(`http://127.0.0.1:${PORT}/`) && !/fonts\.(googleapis|gstatic)\.com/.test(r.url())) outside.push(r.url()); });
    await page.addInitScript(v => {
      if (!localStorage.getItem('pamasko-dice:game')) { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:intro-seen', '1'); }
      window.__said = []; window.__played = 0; window.__forced = [];
      const orig = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
      window.SpeechSynthesisUtterance = function (text) { this.text = text; };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ name: 'Google US English', lang: 'en-US' }], addEventListener() {}, cancel() {},
        speak(u) { window.__said.push(u.text); setTimeout(() => u.onstart && u.onstart(), 10); setTimeout(() => u.onend && u.onend(), 120); } } });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () { if (this.buffer && Math.abs(this.buffer.duration - 0.25) < 0.004) window.__played += 1; return start.apply(this, arguments); };
    }, JSON.stringify({ state: seed, dirty: false }));
    await page.goto(URL); await page.waitForTimeout(800);
    const said = () => page.evaluate(() => window.__said.splice(0));
    const played = () => page.evaluate(() => { const n = window.__played; window.__played = 0; return n; });
    const box = async () => (await page.locator('.voice-box').innerText()).replace(/\s+/g, ' ');
    const passOn = async () => { await page.waitForSelector('text=Pass it on', { timeout: 40000 }); await page.waitForTimeout(1500); };

    await page.click('.host summary'); await page.waitForTimeout(300);
    check('host tools offer a recorded voice', /Recorded voice/.test(await box()));
    await page.click('[data-source=rec]');
    await page.waitForFunction(() => /No clips found yet/.test(document.querySelector('.voice-box').innerText), null, { timeout: 20000 });
    let t = await box();
    check('with an empty voice folder it says so, and how many clips tonight needs', /No clips found yet\. Tonight’s script has 85 of them/.test(t), t.slice(0, 400));
    await page.click('[data-action=voice-test]'); await page.waitForTimeout(500);
    check('until clips exist the device voice carries on', (await played()) === 0 && (await said()).length === 1);

    // ---- the recording script ----
    await page.click('[data-action=rec-sheet]'); await page.waitForTimeout(300);
    const sheet = (await page.locator('#rec-script').inputValue()).split('\n').map(l => { const [id, ...rest] = l.split('\t'); return { id, text: rest.join('\t') }; });
    fs.writeFileSync(path.join(__dirname, 'out', 'recording-script.tsv'), sheet.map(c => `${c.id}\t${c.text}`).join('\n') + '\n');
    check('the script lists every clip once: file name, then the words', sheet.length === 85 && new Set(sheet.map(c => c.id)).size === 85 && sheet.every(c => /^[a-zA-Z0-9]+-[0-9a-f]{8}$/.test(c.id) && c.text.length > 3));
    const nameRows = sheet.filter(c => c.id.startsWith('name-'));
    check('each name is its own clip, and its file name gives nothing away', nameRows.length === 11 && names.every(n => nameRows.some(c => c.text === n + '!')) && nameRows.every(c => !names.some(n => c.id.toLowerCase().includes(n.split(' ').pop().toLowerCase()))), nameRows.map(c => c.id).slice(0, 3).join(' '));
    check('no clip says an amount in digits, and none carries marks', sheet.every(c => !/\d|₱|\[tl\]|[’“”]/.test(c.text)), sheet.filter(c => /\d|₱|\[tl\]|[’“”]/.test(c.text)).map(c => c.text).join(' | '));
    check('the intro is twelve clips, in order, with the family in it', sheet.slice(0, 12).every((c, i) => c.id.startsWith('intro' + String(i + 1).padStart(2, '0') + '-')) && /Lola Naty/.test(sheet[0].text) && sheet.slice(0, 12).some(c => /pinaka-poging pinsan/.test(c.text)) && sheet.slice(0, 12).some(c => /Sorry, Tito Manny/.test(c.text)));
    const chars = sheet.reduce((n, c) => n + c.text.length, 0);
    console.log('script:', sheet.length, 'clips,', chars, 'characters');
    await page.screenshot({ path: path.join(S, '01-script.png'), fullPage: true });

    // ---- put clips in the folder: all but one name and one kind of sentence ----
    const skip = c => c.text === 'Carding!' || c.id.startsWith('fair');
    sheet.filter(c => !skip(c)).forEach((c, i) => fs.writeFileSync(path.join(VOICE, c.id + ['.mp3', '.wav', '.m4a'][i % 3]), wav()));
    await page.click('[data-action=rec-check]');
    await page.waitForFunction(() => /\d+ of 85 clips are in the voice folder/.test(document.querySelector('.voice-box').innerText), null, { timeout: 20000 });
    t = await box();
    check('clips are found under any of the three file types', /82 of 85 clips are in the voice folder\. The 3 still missing are read by another voice/.test(t), t.slice(0, 500));
    const todo = (await page.locator('#rec-script').inputValue()).split('\n');
    check('the script then shows only what is still to make', todo.length === 3 && todo.some(l => /Carding!/.test(l)) && todo.filter(l => /^fair/.test(l)).length === 2, todo.join(' | '));
    check('host tools say recorded clips are announcing', /Recorded clips announce the show\. A line that has no clip is read by this device’s voice/.test(t));
    await page.click('[data-action=voice-test]'); await page.waitForTimeout(700);
    check('Test the voice plays a clip', (await played()) === 1 && (await said()).length === 0);
    await page.screenshot({ path: path.join(S, '02-found.png'), fullPage: true });

    // ---- the first player's surprise, from clips ----
    await page.evaluate(() => { window.__forced = [0]; });
    await page.click('[data-action=pick]'); await page.waitForSelector('.pick'); await page.waitForTimeout(1400); await played();
    await page.click('button[data-action=pick-spin]');
    await page.waitForSelector('.show', { timeout: 20000 });
    await page.waitForSelector('.choice.is-free', { timeout: 40000 }); await page.waitForTimeout(600);
    let n = await played(), d = await said();
    check('the surprise is four lines from five clips: the name, then each sentence', n === 5 && d.length === 0, `played ${n}, device ${d.length}`);
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1500);
    check('the free roll line is one clip', (await played()) === 1 && (await said()).length === 0);
    await page.evaluate(() => { window.__forced = [0, 0, 5]; });        // the 1,000 side, with the kept 300
    await page.click('.roll-cta [data-action=roll]'); await passOn();
    n = await played(); d = await said();
    check('a result is a reaction clip, plus "the three hundred you already had", with no amount spoken', n === 2 && d.length === 0, `played ${n}, device ${d.join(' | ')}`);
    await page.click('text=Pass it on'); await page.waitForTimeout(500);

    // ---- a name with no clip, a sentence with no clip ----
    await callUp(page, 'Carding'); await page.waitForTimeout(1200);
    n = await played(); d = await said();
    check('a name with no clip is left out: the question is still asked', n === 1 && d.length === 0, `played ${n}, device ${d.length}`);
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1400); await played(); await said();
    await page.evaluate(() => { window.__forced = [0, 5, 1]; });        // 20 + 100 + 50 = 170: an "enough for merienda" roll
    await page.click('.roll-cta [data-action=roll]'); await passOn();
    n = await played(); d = await said();
    check('a sentence with no clip is read whole by the other voice, amount and all', n === 0 && d.length === 1 && /170 pesos/.test(d[0]) && /Carding/.test(d[0]), `played ${n}, device ${d.join(' | ')}`);
    await page.click('text=Pass it on'); await page.waitForTimeout(500);

    // ---- Pera, the roulette, and the intro ----
    await callUp(page, 'Aida'); await page.waitForTimeout(1200);
    check('a call-up is the name and then the question', (await played()) === 2 && (await said()).length === 0);
    await page.click('[data-action=keep]'); await page.waitForTimeout(600); await page.click('[data-action=keep]'); await page.waitForTimeout(1200);
    check('Pera is one clip', (await played()) === 1 && (await said()).length === 0);
    await page.waitForTimeout(2200);
    await callUp(page, 'Tessa'); await page.waitForTimeout(1200); await played();
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1400); await played();
    await page.evaluate(() => { window.__forced = [0, 0, 4, 1]; });     // roulette -> x4
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('.wheel-wrap .spin-btn', { timeout: 20000 }); await page.waitForTimeout(900);
    check('the roulette opening is one clip', (await played()) === 1 && (await said()).length === 0);
    await page.click('.wheel-wrap .spin-btn'); await passOn();
    check('and so is its prize', (await played()) === 1 && (await said()).length === 0);
    await page.click('text=Pass it on'); await page.waitForTimeout(500);
    if (!(await page.locator('[data-action=intro]').isVisible())) { await page.click('.host summary'); await page.waitForTimeout(200); }
    await page.click('.host [data-action=intro]'); await page.waitForSelector('.show');
    await page.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 60000 });
    n = await played(); d = await said();
    check('the intro is twelve clips, start to finish', n === 12 && d.length === 0, `played ${n}, device ${d.length}`);

    // ---- a refresh keeps the choice ----
    await page.reload(); await page.waitForTimeout(1500);
    await page.click('.host summary'); await page.waitForTimeout(600);
    check('after a refresh the recorded voice is still chosen and its clips are found again', /82 of 85 clips/.test(await box()));
    check('nothing is fetched from anywhere but the site itself', outside.length === 0, outside.slice(0, 3).join(' '));
    check('no errors', errors.length === 0, errors.join('; '));
    await ctx.close();

    // ---- a device where no voice was ever picked: clips in the folder announce the show by themselves ----
    const fresh = await (await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 })).newPage();
    const freshErrors = [];
    fresh.on('pageerror', e => freshErrors.push(e.message));
    await fresh.addInitScript(v => {
      if (!localStorage.getItem('pamasko-dice:game')) localStorage.setItem('pamasko-dice:game', v);      // the intro has not been seen here
      window.__said = []; window.__played = 0;
      window.SpeechSynthesisUtterance = function (text) { this.text = text; };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ name: 'Google US English', lang: 'en-US' }], addEventListener() {}, cancel() {},
        speak(u) { window.__said.push(u.text); setTimeout(() => u.onstart && u.onstart(), 10); setTimeout(() => u.onend && u.onend(), 120); } } });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () { if (this.buffer && Math.abs(this.buffer.duration - 0.25) < 0.004) window.__played += 1; return start.apply(this, arguments); };
    }, JSON.stringify({ state: seed, dirty: false }));
    await fresh.goto(URL);
    await fresh.click('.open-show [data-action=intro]');            // at once, before the page can have finished looking for clips
    await fresh.waitForSelector('.show');
    await fresh.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 60000 });
    const fp = await fresh.evaluate(() => window.__played), fs2 = await fresh.evaluate(() => window.__said.length);
    check('with no voice picked, the intro is read from the clips from its first line', fp === 12 && fs2 === 0, `played ${fp}, device ${fs2}`);
    check('and no choice is stored: the host has still picked nothing', (await fresh.evaluate(() => localStorage.getItem('pamasko-dice:voice-source'))) === null);
    await fresh.click('.host summary'); await fresh.waitForTimeout(400);
    check('host tools show the recorded voice announcing', /Recorded clips announce the show/.test((await fresh.locator('.voice-box').innerText()).replace(/\s+/g, ' ')));
    await fresh.click('[data-source=device]'); await fresh.waitForTimeout(300);
    await fresh.evaluate(() => { window.__played = 0; window.__said = []; });
    await fresh.click('[data-action=voice-test]'); await fresh.waitForTimeout(700);
    check('picking the device voice is respected', (await fresh.evaluate(() => window.__played)) === 0 && (await fresh.evaluate(() => window.__said.length)) === 1);
    await fresh.reload(); await fresh.waitForTimeout(1500);
    await fresh.click('.host summary'); await fresh.waitForTimeout(400);
    await fresh.evaluate(() => { window.__played = 0; window.__said = []; });
    await fresh.click('[data-action=voice-test]'); await fresh.waitForTimeout(700);
    check('and it stays picked after a refresh', (await fresh.evaluate(() => window.__played)) === 0 && (await fresh.evaluate(() => window.__said.length)) === 1);
    check('no errors on the fresh device', freshErrors.length === 0, freshErrors.join('; '));
    await fresh.context().close();
  } catch (e) {
    results.push(false); console.log('FAIL crashed: ' + e.message.split('\n')[0]);
  }
  console.log(results.every(Boolean) ? `ALL PASS (${results.length})` : 'SOME FAILED');
  await browser.close(); srv.kill();
})();
