// Pulls the rules out of the page and checks them: fair sides, the multipliers, the roulette chain, payouts, the lowest-roller pick.
const fs = require('fs');
const src = fs.readFileSync(require('path').resolve(__dirname, '..', 'pamasko-dice.html'), 'utf8');
const grab = name => {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
};
const window = { crypto: require('crypto').webcrypto };
const rules = src.slice(src.indexOf('const RULES'), src.indexOf('// Cube rotation'));
const fns = ['randInt', 'rollFace', 'wheelGone', 'wheelLeft', 'wheelNow', 'drawTurn', 'bagPool', 'pickLowest', 'startFinale', 'rollOff'].map(grab).join('\n');
const api = new Function('window', `${rules}\n${fns}\nreturn { RULES, STAKE, SPIN, BAGWIN, AGAIN, REROLL, DICE, STAR, WHEEL, MIN_TOTAL, MAX_TOTAL, cashOf, timesOf, payOf, randInt, rollFace, wheelNow, drawTurn, startFinale, pickLowest, rollOff, bagPool };`)(window);
const { RULES, SPIN, BAGWIN, AGAIN, REROLL, DICE, WHEEL, timesOf, payOf, randInt, wheelNow, drawTurn, startFinale, rollOff } = api;
let bad = 0;
const ok = (name, pass, extra) => { if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

console.log('dice:', DICE.map(d => d.faces.join('/')).join('  |  '));
console.log('roulette:', WHEEL.join(', '), '| cash range', api.MIN_TOTAL, '-', api.MAX_TOTAL);
const d3 = DICE[2].faces;
ok('six sides each; die 3 has one each of 1,000, roulette, x2 and x3', DICE.every(d => d.faces.length === 6) && [1000, SPIN, 'x2', 'x3'].every(v => d3.filter(x => x === v).length === 1));
ok('roulette is the bag, 1,000, 500, x4, x5, spin again and roll again, and nothing else', WHEEL.length === 7 && [BAGWIN, 1000, 500, 'x4', 'x5', AGAIN, REROLL].every(v => WHEEL.filter(x => x === v).length === 1));
ok('multipliers work on the first two dice', payOf(115, 'x2') === 230 && payOf(115, 'x5') === 575 && payOf(115, 500) === 615 && payOf(115, BAGWIN) === 115 && timesOf(SPIN) === 0);
ok('pay range is 70 to 1,150', api.MIN_TOTAL === 70 && api.MAX_TOTAL === 1150);

// fair picks for every size the game uses
let worst = 0;
for (const n of [2, 3, 4, 5, 6, 7, 11, 15]) {
  const N = 420000, c = Array(n).fill(0);
  for (let i = 0; i < N; i++) c[randInt(n)]++;
  worst = Math.max(worst, ...c.map(x => Math.abs(x / N - 1 / n)));
}
ok('every side and every wedge is equally likely', worst < 0.003, 'worst gap ' + (worst * 100).toFixed(3) + '%');

// play whole nights: 11 people, everyone rolls
const play = s => {
  for (const p of s.players) {
    const rolls = drawTurn(s), last = rolls[rolls.length - 1], wheel = last.spins.length ? last.spins[last.spins.length - 1] : null;
    Object.assign(p, { status: 'rolled', faces: last.faces, dice: last.dice, rolls, total: payOf(last.dice[0] + last.dice[1], wheel ? wheel.won : last.dice[2]), r: RULES });
    if (wheel) p.wheel = wheel;
  }
};
const nights = 60000;
let paid = 0, bagNights = 0, dup = 0, over = 0, atLeast = 0, rollers = 0, finBad = 0, ties = 0, chainBad = 0, rangeBad = 0, rerollNights = 0, againNights = 0, maxRolls = 1, maxSpins = 0, turnsAtWheel = 0;
const byPrize = {}, sums = [];
for (let g = 0; g < nights; g++) {
  const s = { players: Array.from({ length: 11 }, (_, i) => ({ id: 'p' + i, name: 'P' + i, status: 'waiting', at: i })), finale: null };
  play(s);
  const wedges = [];
  for (const p of s.players) {
    maxRolls = Math.max(maxRolls, p.rolls.length);
    let spinsThisTurn = 0;
    p.rolls.forEach((r, k) => {
      const lastRoll = k === p.rolls.length - 1;
      if ((r.dice[2] === SPIN) !== (r.spins.length > 0)) chainBad++;
      r.spins.forEach((sp, j) => {
        wedges.push(sp.won); spinsThisTurn++;
        const lastSpin = j === r.spins.length - 1;
        if ((sp.won === AGAIN) !== !lastSpin) chainBad++;                       // "spin again" is always followed by a spin, and nothing else is
        if (lastSpin && (sp.won === REROLL) !== !lastRoll) chainBad++;          // "roll again" is always followed by a roll, and nothing else is
        if (!sp.slots.includes(sp.won)) chainBad++;
      });
      if (!lastRoll && !r.spins.length) chainBad++;
    });
    if (spinsThisTurn) turnsAtWheel++;
    maxSpins = Math.max(maxSpins, spinsThisTurn);
    if (p.total < api.MIN_TOTAL || p.total > api.MAX_TOTAL) rangeBad++;
    const key = p.wheel ? 'wheel ' + p.wheel.won : 'die ' + p.dice[2];
    (byPrize[key] = byPrize[key] || []).push(p.total);
    paid += p.total; rollers++; if (p.total > 300) over++; if (p.total >= 300) atLeast++;
  }
  sums.push(s.players.reduce((a, p) => a + p.total, 0));
  const firstSeven = wedges.slice(0, 7);
  if (new Set(firstSeven).size !== firstSeven.length) dup++;
  if (wedges.slice(7).some(w => w === BAGWIN || w === AGAIN || w === REROLL)) dup++;
  if (wedges.includes(BAGWIN)) bagNights++;
  if (wedges.includes(REROLL)) rerollNights++;
  if (wedges.includes(AGAIN)) againNights++;
  // finale
  startFinale(s);
  if (s.finale.pending) ties++;
  let guard = 0; while (s.finale.pending && guard++ < 500) rollOff(s);
  const f = s.finale, pick = s.players.find(p => p.id === f.picked[0]);
  const pool = s.players.filter(p => !(p.wheel && p.wheel.won === BAGWIN));
  const low = Math.min(...pool.map(p => p.total));
  if (!(f.picked.length === 1 && f.slots === 1 && !f.pending && pick.total === low && !(pick.wheel && pick.wheel.won === BAGWIN))) finBad++;
}
ok('no roulette wedge ever comes up twice (until all seven are gone)', dup === 0);
ok('spin again always leads to a spin, roll again always leads to a roll, and a turn ends on a real prize', chainBad === 0, `longest turn: ${maxRolls} rolls, ${maxSpins} spins`);
ok('every total is inside the stated range', rangeBad === 0);
ok('finale always lands on exactly one lowest roller who has no bag', finBad === 0, `roll-off needed in ${(ties / nights * 100).toFixed(1)}% of nights`);
sums.sort((a, b) => a - b);
console.log('average paid per roller:', (paid / rollers).toFixed(1), '| beats 300:', (over / rollers * 100).toFixed(1) + '%', '| 300 or more:', (atLeast / rollers * 100).toFixed(1) + '%');
console.log('all 11 roll, total paid: average', Math.round(paid / nights), '| middle', sums[nights >> 1], '| 9 nights in 10 under', sums[Math.floor(nights * 0.9)], '| worst seen', sums[nights - 1]);
console.log('a turn reaches the roulette:', (turnsAtWheel / rollers * 100).toFixed(1) + '%', '| nights the jackpot bag is won:', (bagNights / nights * 100).toFixed(1) + '%', '| nights with a spin again:', (againNights / nights * 100).toFixed(1) + '%', '| nights with a roll again:', (rerollNights / nights * 100).toFixed(1) + '%');
console.log('average take-home by what the turn ended on:');
Object.keys(byPrize).sort().forEach(k => { const a = byPrize[k]; console.log('  ', k.padEnd(12), (a.length / rollers * 100).toFixed(1).padStart(5) + '% of turns', '| avg', Math.round(a.reduce((x, y) => x + y, 0) / a.length), '| min', Math.min(...a), '| max', Math.max(...a)); });

// wheel exhaustion: once all seven are gone, cash and multipliers come back, never the bag or the extra-turn wedges
const s2 = { players: [], finale: null }; const won = [];
for (let i = 0; i < 24; i++) { const slots = wheelNow(s2); const w = slots[randInt(slots.length)]; won.push(w); s2.players.push({ status: 'rolled', r: RULES, rolls: [{ faces: [0, 0, 4], dice: [20, 50, SPIN], spins: [{ slots, won: w }] }] }); }
ok('first seven spins clear the wheel; later spins are cash or multipliers only', new Set(won.slice(0, 7)).size === 7 && won.slice(7).every(w => typeof w === 'number' || timesOf(w)), won.join(','));
console.log(bad ? 'SOME FAILED' : 'ALL PASS');
