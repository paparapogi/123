# Rivera Royale

A one-evening Christmas game show for one family, run from a big tablet with a spare phone as the
controller. The host is RJ. `README.md` has the rules and how the show runs; read it first.

## Files

- `pamasko-dice.html` is the game: one self-contained page (styles, markup, one script). Edit this.
- `index.html` is generated from it by `node build.mjs`. Never edit it by hand; rebuild after
  every change and commit both.
- `voice/` holds sound files for the recorded voice (see `voice/README.md`).
- `tests/` are browser checks (Playwright). `serve.mjs` is a small local web server.

## Working on it

```
npm install                  # once; then: npx playwright install chromium
npm start                    # builds, then serves the game at http://localhost:8000/
npm test                     # builds, then runs every check (about 15 minutes)
node tests/run.mjs phone     # only the checks whose names contain a word
```

Use the local web address, not `index.html` opened as a file: browsers do not keep the saved game
reliably for local files, and the recorded voice cannot load its clips that way.

The checks must not depend on the real clips in `voice/`. `tests/run.mjs` sets `RIVERA_NO_VOICE=1`,
which makes `serve.mjs` answer with nothing for that folder, so each check sees only the clips it
supplies itself. Run a single check through `run.mjs`, not as a bare file, to get the same.

The dice phone needs HTTPS for the phone's motion sensors, so it can only be tried for real on the
GitHub Pages address, which serves this branch.

## Rules that must not be broken

- **The Mystery Bag's contents are a surprise.** Never name what is in the bag: not in the game,
  the README, a commit message, a test or a file name.
- **The family's names stay out of the repository.** The list of players lives only in the
  browser that runs the show. Tests use made-up names. Anything with real names in it (the
  recording script, for one) goes in `local/`, which git ignores.
- **No keys in the repository.** The AI voice's key is typed into Host tools and stays in that
  browser.
- **Three things are kept off the screen until their moment:** the first player's bonus (until the
  first name is called), the lowest roller's Mystery Bag offer (until after the credits), and the
  host's gifts (until the show stops that player after their turn). Do not add text, labels or
  announcer lines that give any of them away early.
- **The host's gift list never leaves the browser.** Who gets a gift, and how much, is typed into
  Host tools and kept in that browser only (`LS_GIFTS`). It is not in the saved game until that
  turn is played, and never in the repository, a test or a commit message. `p.total` stays what
  the turn really paid; `p.gift` is what the player takes home, and `worth(p)` is the one to show.
- The intro does not mention Claude or AI.
- A result is drawn and saved the instant the dice are thrown; animations only reveal it. Draw
  with `randInt`, never `Math.random`, for anything that decides an outcome.

## The announcer

Four voices, chosen in Host tools: the Claude voice (only inside a Claude artifact), the device's
own voice, the AI voice (ElevenLabs, with the host's key), and the recorded voice (clips in
`voice/`). Every spoken line is written in `lines` in full; `vary` and `R` also record which
clips say it, and the sentences the recorded voice uses are the fixed list in `SAY`. Rewording a
sentence in `SAY` changes its file name, so its clip must be made again.

To make the clips: open the game, Host tools, Recorded voice, **Show the recording script**. Each
row is a file name and the words. Save each as `voice/<file name>.mp3` (wav and m4a also work).

On a device where the host has picked no voice, the page looks in `voice/` when it opens and the
recorded voice announces if any clip is there; the first lines wait a moment for that answer. Two
intro lines are worded from the names on the list (the grandmother, and the first Tito), so each
wording needs its own clip.

## Publishing

- GitHub Pages serves this branch (`ccr-ac888f55-oh22gi`) at the repository's Pages address. A
  push is a release.
- There is also a published Claude artifact of `pamasko-dice.html`. It is updated only when the
  owner asks, from a Claude session that has the Artifact tool; local work does not touch it.

## Style

Plain words in everything a player or the host reads. Sizes in `rem`. The display fonts were
chosen because they contain the peso sign; check that before changing a font.
