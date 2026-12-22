// Runs every check in turn and prints one line for each: `npm test`, or `node tests/run.mjs`.
// Add words to run only the checks whose names contain them: `node tests/run.mjs phone voice`.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const CHECKS = [
  ['odds.js'], ['show.js'], ['ending.js'], ['voice.js'], ['voice-filipino.js'], ['sync.js'], ['clear.js'], ['multi-add.js'], ['name-wheel.js'],
  ['restore.js'], ['multipliers.js'], ['first-player.js'], ['ai-voice.js'], ['recorded-voice.js'],
  ['phone-throw.js', 'local'], ['phone-night.js', 'local'], ['phone-roulette.js', 'local'],
  ['phone-throw.js', 'peer'], ['phone-night.js', 'peer'], ['phone-roulette.js', 'peer'],      // two real WebRTC peers through a local PeerServer
  ['phone-tabs.js'], ['music.js'], ['names-link.js'], ['family.js'],
];
const only = process.argv.slice(2);
const todo = CHECKS.filter(c => !only.length || only.some(w => c.join(' ').includes(w)));
const BAD = /^FAIL\b|^FAILED\b|SOME FAILED|crashed|^OVERFLOW\b|errors: (?!none)/m;

let failed = 0;
for (const [file, ...args] of todo) {
  const label = [file.replace(/\.js$/, ''), ...args].join(' ');
  const started = Date.now();
  // RIVERA_NO_VOICE: the local server hides the real voice folder, so a check sees only the clips it puts there itself
  const run = spawnSync(process.execPath, [join(here, file), ...args], { encoding: 'utf8', timeout: 600000, env: { ...process.env, RIVERA_NO_VOICE: '1' } });
  const out = (run.stdout || '') + (run.stderr || '');
  const passes = (out.match(/^PASS\b/gm) || []).length;
  const ok = run.status === 0 && !run.error && !BAD.test(out) && passes > 0;
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok    ' : 'FAILED'}  ${label.padEnd(24)} ${String(passes).padStart(3)} checks  ${Math.round((Date.now() - started) / 1000)}s`);
  if (!ok) console.log(out.split('\n').filter(l => BAD.test(l) || /Error|Timeout/.test(l)).slice(0, 12).map(l => '          ' + l.slice(0, 300)).join('\n') || '          (no output: did it start? try running the file by itself)');
}
console.log(failed ? `\n${failed} of ${todo.length} failed.` : `\nAll ${todo.length} passed.`);
process.exit(failed ? 1 : 0);
