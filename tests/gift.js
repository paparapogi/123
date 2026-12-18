// The host's secret list: someone on it ends their turn with the amount set there, whatever they pick or roll,
// and nothing shows it until the show springs it after their turn.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const PORT = 8768, URL = `http://127.0.0.1:${PORT}/index.html`;
const names = ['Tita Luz', 'Aida', 'Carding', 'Sandra', 'Tito Nonoy'];
const seed = { v: 1, rev: 1, at: 1, finale: null, players: names.map((name, i) => (name === 'Tito Nonoy' ? { id: 'fam' + i, name, status: 'kept', faces: null, dice: null, total: 300, r: 4, at: i } : { id: 'fam' + i, name, status: 'waiting', faces: null, dice: null, total: null, at: i })) };
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const flat = s => s.replace(/\s+/g, ' ').trim();
const callUp = (page, name) => page.evaluate(n => { const li = [...document.querySelectorAll('.manage li')].find(l => l.querySelector('b').textContent === n); li.querySelector('[data-action=turn]').click(); }, name);

(async () => {
  const srv = spawn(process.execPath, [path.resolve(__dirname, '..', 'serve.mjs'), String(PORT), path.resolve(__dirname, '..')], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 900));
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1480, height: 830 }, deviceScaleFactor: 1 })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(v => {
      if (!localStorage.getItem('pamasko-dice:game')) { localStorage.setItem('pamasko-dice:game', v); localStorage.setItem('pamasko-dice:intro-seen', '1'); }
      window.__said = []; window.__forced = [];
      const orig = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = buf => { if (window.__forced.length && buf.length === 1) { buf[0] = window.__forced.shift(); return buf; } return orig(buf); };
      window.SpeechSynthesisUtterance = function (text) { this.text = text; };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ name: 'Google US English', lang: 'en-US' }], addEventListener() {}, cancel() {},
        speak(u) { window.__said.push(u.text); setTimeout(() => u.onstart && u.onstart(), 10); setTimeout(() => u.onend && u.onend(), 120); } } });
    }, JSON.stringify({ state: seed, dirty: false }));
    await page.goto(URL); await page.waitForTimeout(900);
    const app = async () => flat(await page.locator('#app').innerText());
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pamasko-dice:game')).state);
    const said = () => page.evaluate(() => window.__said.splice(0));
    const row = async name => flat(await page.evaluate(n => { const li = [...document.querySelectorAll('.record .row')].find(l => l.querySelector('.who b').textContent === n); return li ? li.innerText : ''; }, name));
    const twist = async () => { await page.waitForSelector('.show', { timeout: 15000 }); await page.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 60000 }); };

    // ---- setting it up ----
    await page.click('.host summary'); await page.waitForTimeout(300);
    let t = await app();
    check('host tools give nothing away: one plain button, no word of a gift', /For the host only/.test(t) && !/gift|secret/i.test(t), t.slice(-200));
    await page.click('[data-action=gifts-toggle]'); await page.waitForTimeout(200);
    await page.fill('#gift-name', 'aida'); await page.fill('#gift-amount', '7500'); await page.click('#gift-form button'); await page.waitForTimeout(200);
    await page.fill('#gift-name', ' Sandra '); await page.fill('#gift-amount', '50k'); await page.click('#gift-form button'); await page.waitForTimeout(200);
    await page.fill('#gift-name', 'Nobody'); await page.fill('#gift-amount', 'lots'); await page.click('#gift-form button'); await page.waitForTimeout(200);
    t = flat(await page.locator('.gift-box').innerText());
    check('names are saved whatever their capitals, amounts stay hidden, and nonsense is refused', /Aida Amount hidden/.test(t) && /Sandra Amount hidden/.test(t) && !/7,500|50,000|Nobody Amount/.test(t) && /Type a name and an amount/.test(t), t.slice(0, 300));
    await page.click('[data-action=gifts-peek]'); await page.waitForTimeout(200);
    t = flat(await page.locator('.gift-box').innerText());
    check('Show the amounts shows them: 7500 and 50k', /Aida ₱7,500/.test(t) && /Sandra ₱50,000/.test(t), t.slice(0, 300));
    check('the list is kept apart from the saved game', !/7500|50000/.test(JSON.stringify(await saved())) && /"aida":7500/.test(await page.evaluate(() => localStorage.getItem('pamasko-dice:gifts'))));
    await page.click('[data-action=gifts-toggle]'); await page.waitForTimeout(200);
    check('closing the list hides it all again', !/Aida Amount|7,500|50,000/.test(flat(await page.locator('.gift-box').innerText())));

    // ---- Pera: the money is taken as usual, then the show stops them ----
    await callUp(page, 'Aida'); await page.waitForTimeout(900); await said();
    await page.click('[data-action=keep]'); await page.waitForTimeout(700); await page.click('[data-action=keep]'); await page.waitForTimeout(600);
    t = await row('Aida');
    check('Pera looks like any Pera at first: 300 on the record, no sign of more', /₱300/.test(t) && !/gift|7,500/i.test(await app()), t);
    check('but the amount is already saved with the turn', (await saved()).players.find(p => p.name === 'Aida').gift === 7500);
    await page.waitForSelector('.show', { timeout: 15000 });
    await page.waitForFunction(() => /₱7,500/.test((document.querySelector('.show-big') || {}).innerText || ''), null, { timeout: 40000 });
    check('then the show springs it: the amount fills the screen, with her name', /For Aida, from RJ/i.test(flat(await page.locator('.show').innerText())));
    await page.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 60000 }); await page.waitForTimeout(400);
    let lines = await said();
    check('three lines are read, none with a name or an amount in it', ['Wait, wait, wait.', 'not enough for you', 'from the heart'].every(w => lines.some(l => l.includes(w))), lines.join(' | '));
    t = await row('Aida');
    check('the record now shows 7,500 as a gift from RJ', /₱7,500/.test(t) && /A gift from RJ/.test(t) && !/₱300/.test(t), t);

    // ---- Kapalaran: the dice pay what they pay, then the show stops them ----
    await callUp(page, 'Sandra'); await page.waitForTimeout(900);
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__forced = [0, 0, 1]; });        // 20 + 50 + 50 = 120
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('.show', { timeout: 40000 });
    t = await app();
    check('the dice reveal the roll they drew, and nothing else, right up to the moment', /₱120/.test(t) && !/50,000|gift/i.test(t), t.slice(0, 200));
    await page.waitForFunction(() => /₱50,000/.test((document.querySelector('.show-big') || {}).innerText || ''), null, { timeout: 40000 });
    await page.waitForFunction(() => !document.querySelector('.show'), null, { timeout: 60000 }); await page.waitForTimeout(600);
    t = await app();
    check('after it the dice stage says she takes home 50,000', /takes home ₱50,000/i.test(t) && /RJ pays Sandra ₱50,000/.test(t) && /Pass it on/.test(t), t.slice(0, 260));
    const st = (await saved()).players.find(p => p.name === 'Sandra');
    check('the roll is kept as it fell, with the gift beside it', st.total === 120 && st.gift === 50000 && st.status === 'rolled');
    await page.click('text=Pass it on'); await page.waitForTimeout(500);
    t = flat(await page.locator('.record').innerText());
    check('she tops the record', t.indexOf('Sandra') >= 0 && t.indexOf('Sandra') < t.indexOf('Aida') && /₱50,000/.test(await row('Sandra')), t.slice(0, 160));

    // ---- everyone else is untouched ----
    await callUp(page, 'Carding'); await page.waitForTimeout(900);
    await page.click('[data-action=keep]'); await page.waitForTimeout(700); await page.click('[data-action=keep]');
    await page.waitForTimeout(6500);
    check('someone who is not on the list just takes the 300: no show', (await page.locator('.show').count()) === 0 && /₱300/.test(await row('Carding')) && !(await saved()).players.find(p => p.name === 'Carding').gift);
    await callUp(page, 'Tita Luz'); await page.waitForTimeout(900);
    await page.click('[data-action=to-roll]'); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__forced = [0, 0, 1]; });
    await page.click('.roll-cta [data-action=roll]');
    await page.waitForSelector('text=Pass it on', { timeout: 40000 }); await page.waitForTimeout(3500);
    check('and a plain roll ends as it always did', (await page.locator('.show').count()) === 0 && /takes home ₱120/i.test(await app()));
    await page.click('text=Pass it on'); await page.waitForTimeout(500);

    // ---- what the host pays ----
    if (!(await page.locator('.host[open]').count())) { await page.click('.host summary'); await page.waitForTimeout(200); }
    t = flat(await page.locator('.host-body').innerText());
    check('the tally counts the gifts by themselves', /Gifts from RJ ₱57,500/.test(t) && /Dice winnings to pay out ₱120/.test(t) && /2 × ₱300 = ₱600/.test(t), t.slice(0, 260));
    check('and each turn says what to pay', /Sandra A gift from RJ\. Pay ₱50,000/.test(t) && /Aida A gift from RJ\. Pay ₱7,500/.test(t));

    // ---- it survives a refresh ----
    await page.reload(); await page.waitForTimeout(1200);
    check('after a refresh the record still shows both', /₱50,000/.test(await row('Sandra')) && /₱7,500/.test(await row('Aida')));

    // ---- the ending: a gift is never the "lowest roll" ----
    await page.evaluate(() => { window.__seen = []; setInterval(() => { const s = document.querySelector('.show .show-stage'); if (s) { const x = s.innerText.replace(/\s+/g, ' '); if (window.__seen[window.__seen.length - 1] !== x) window.__seen.push(x); } }, 60); });
    await page.click('[data-action=start-finale]'); await page.waitForTimeout(500); await page.click('[data-action=start-finale]');
    await page.waitForSelector('.show', { timeout: 10000 });
    await page.waitForFunction(() => window.__seen.some(x => /50,000/.test(x)), null, { timeout: 40000 }).catch(() => {});
    const seen = await page.evaluate(() => window.__seen);
    check('the big winner of the night is the one with 50,000', seen.some(x => /Sandra/i.test(x) && /50,000/.test(x) && !/Aida|Tita Luz/i.test(x)), seen.slice(0, 4).join(' || ').slice(0, 240));
    await page.click('[data-show=skip]'); await page.waitForTimeout(1500);
    for (let i = 0; i < 3 && (await page.locator('.show').count()); i++) { await page.click('[data-show=skip]'); await page.waitForTimeout(1500); }
    const fin = await saved();
    t = flat(await page.locator('#app').innerText());
    check('the Mystery Bag offer goes to the real lowest roller, never to someone with a gift', fin.finale && fin.finale.picked.length === 1 && fin.players.find(p => p.id === fin.finale.picked[0]).name === 'Tita Luz', JSON.stringify(fin.finale).slice(0, 160));
    check('no errors', errors.length === 0, errors.join('; '));
  } catch (e) {
    results.push(false); console.log('FAIL crashed: ' + e.message.split('\n')[0]);
  }
  console.log(results.every(Boolean) ? `ALL PASS (${results.length})` : 'SOME FAILED');
  await browser.close(); srv.kill();
})();
