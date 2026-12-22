# Rivera Royale

A one-evening Christmas game show for the family, run from one big screen, with a phone as the
dice if you like.

Each person is called up and asked one question: **Pera o Kapalaran?**

- **Pera**: take the ₱300.
- **Kapalaran**: leave the ₱300 and roll three dice for whatever they add up to.

**The first player gets both (a surprise).** Nothing on screen mentions this beforehand. When the
first person of the night is called up, the show asks the usual question, then interrupts itself:
"But wait… the first player gets both." They keep the ₱300 *and* roll for free ("Pera AT
Kapalaran!"). The sequence can be stepped through or skipped with the buttons at the bottom right.
Clearing the results (after a practice round, say) arms the surprise again.

| Die | Its six sides (the last is the gold star side) |
| --- | --- |
| 1 | ₱20, ₱25, ₱30, ₱35, ₱40, ₱50 |
| 2 | ₱50, ₱55, ₱70, ₱80, ₱90, ₱100 |
| 3 | ₱0, ₱50, ×2, ×3, Roulette, ₱1,000 |

**×2 and ×3** multiply what the first two dice add up to, so ₱25 + ₱90 with ×3 pays ₱345.

**Roulette.** If die 3 lands on its Roulette side, the player spins a wheel with nothing bad on
it: ₱500, ₱1,000, ×4, ×5, the Jackpot (a Mystery Bag), Spin again, or Roll again.

- ₱500 and ₱1,000 are added to the first two dice; ×4 and ×5 multiply them.
- The Jackpot pays the first two dice in cash, plus the Mystery Bag.
- Spin again takes that wedge off the wheel and gives another spin.
- Roll again hands back all three dice. That new roll is the one that counts, and it can open
  the roulette again.

Each wedge can come up once; after that it is off the wheel for everyone else.

**The ending (a surprise).** Nothing on screen mentions a prize for the lowest roller until the
show is over. When the host taps **End the show**, the game names the big winner and rolls the
credits as if that were all. Then the screen goes dark: "But wait… there's one more." The lowest
roller (who doesn't already hold a Mystery Bag) is called up and asked to keep their winnings or
hand them back for a Mystery Bag. A tie is settled by a roll-off.

A bag that is turned down is not lost. If the person asked keeps the money, the host can offer the
same bag to the next lowest roller, and so on down the line until someone takes it. If nobody won
the roulette Jackpot, its bag is handed out the same way afterwards, so up to two bags go out at
the end. Nobody is asked twice.

A roll pays ₱70 to ₱1,150 in cash, about ₱407 on average, and beats the ₱300 about 38% of the
time. If seventeen people play and all of them roll, the night costs about ₱6,900 on average (under
₱8,900 nine nights in ten); each person who rolls adds about ₱408. The dice and the wheel are drawn fairly, and the whole turn, including any extra spin or
roll, is fixed and saved the instant the dice are first let go; the tumble and the spins only
reveal it. The first player's kept ₱300 comes on top of all that: it adds ₱300 to the night if
that person would have rolled anyway, or about ₱400 if they would have taken Pera.

## Running the show

1. Open the game (the family is already on the list; add or remove names if needed) and tap
   **Start the show** for the intro.
2. Tap **Spin for the first player** (after the first turn it reads **Spin for the next
   player**). A wheel of the waiting names decides who is up, so the order is fair (roulette
   prizes can only be won once, which favours going early). The person it lands on is called up
   and taps Pera or Kapalaran; the first one of the night gets the surprise and then just taps
   **Roll for free**. Host tools can still call someone up by hand, and whoever plays first that
   way gets the same surprise.
3. On the dice stage, tap anywhere to throw, or hold the screen to shake first.
4. When everyone is done, tap **End the show** and let the ending play.

**Host tools** at the bottom of the lobby shows what to pay out, lets you pick and test the
announcer's voice, replay the intro, redo or remove a turn, undo the ending, clear all results
while keeping the names (use that after a practice round), or delete all names and results. If the
names are deleted by mistake, the empty lobby offers to bring the last list back. It only shows who
got the lowest-roller bag after the surprise has been revealed.

**Voiceover.** The announcer speaks in a Claude voice when the page is opened as a Claude artifact
in a Chromium browser such as Chrome, or in the device's own text-to-speech voice; where both are
available, Host tools lets you switch between them and test each. The Claude voices are English,
so Tagalog comes out with an accent unless the service also offers a Filipino voice (the page
checks, and sends the Tagalog sentences to it). A device with a Filipino voice installed reads
Tagalog as written. Every line always appears as text on screen.

In the script, whole Tagalog sentences are wrapped in `[tl]...[/tl]` so a Filipino voice can take
them; the marks never show in the captions.

**AI voice (optional).** On the game's own web address (not inside Claude), Host tools offers a
third announcer: **AI voice (ElevenLabs)**. It reads every line, names and amounts included, in a
natural voice that handles Tagalog.

1. Make an account at elevenlabs.io and create an API key (Developers, then API keys). If the key
   can be restricted, allow Text to Speech, and reading voices, models and the user account; a
   credit limit on the key is a sensible extra.
2. In Host tools, tap **AI voice (ElevenLabs)**, paste the key and save. The key is stored in
   that browser only. It is never written to the saved game or to this repository, and it is sent
   nowhere except ElevenLabs.
3. Pick a voice and a model, and tap **Test the voice**. Voices marked "Filipino" are ones
   ElevenLabs lists as verified for Filipino. On ElevenLabs' free plan only its built-in voices
   work this way; voices added from its Voice Library need a paid plan.
4. Tap **Get the show ready** before the party. It fetches the intro and the other fixed lines
   (about 2,000 characters) so they play without waiting on the internet.

How it behaves: each line is fetched once and then kept on the device, so replaying it costs
nothing. Lines the game can see coming are fetched early (the call-up while the name wheel is
still turning, the result the moment the dice are thrown). A full show reads roughly 5,000 to
6,000 characters. If a line can't be fetched within a few seconds, or the account runs out of
credits, the device's own voice reads it instead and Host tools says why. When the AI voice is in
use the credits list ElevenLabs as the announcer's voice.

**Recorded voice (optional).** The fourth announcer plays sound files made ahead of time, in any
voice tool or by a person, and needs no key or service on the night. Choose **Recorded voice**
in Host tools and tap **Show the recording script**: each row is a file name and the words to
record. Put the files in the `voice` folder (see `voice/README.md`) and tap **Look for clips
again**.

Once clips are in the `voice` folder, the recorded voice is the announcer on any device where no
voice has been picked yet: nobody has to switch it on. Picking another voice in Host tools is
remembered on that device.

To keep the script a fixed list (74 sentences, plus one clip for each name), the recorded voice says a name as
its own clip and does not say amounts; the number is on the screen. A line with no clip, or a
sentence not recorded yet, is read by the AI voice if a key is set, otherwise by the device's
voice. A name with no clip is simply left out.

**The names.** The family's names are built into the game (`FAMILY`, near the top of the script),
so a device that has never opened it starts with everyone on the list. After that the list belongs
to that device: names can be added or removed there, and a refresh keeps the changes. If the list
is ever deleted, the empty lobby has **Add the family** to put the built-in names back in one tap.

**A changed list on another device.** If names were added or removed on one device, a link can
carry that list to another. Open **Host tools** on the device that has the names and tap **Show
the link** under "These names on another device". Scan the QR
code with the other device, or open the address shown, and the game opens there with the same
names. The names travel in the link itself (after the `#`, which is never sent to the web
server) and are then saved on that device, so pass the link only to the family. A link adds only
the names that are missing, and changes nothing on a device where a turn has already been played.

**Background music.** A quiet beat plays under the show while it is on a stage: the intro, the
wheel, a turn and the ending. It rests in the lobby, drops lower while the announcer talks, and
lifts while the wheel or the dice are moving. It is made by the page itself, so there is no file
to load. The mute button silences it with everything else, and Host tools has **Turn the music
off** if you want the voice and the sound effects without it. It never plays on the dice phone.

## The dice phone

A second phone can be the player's controller, so the big screen only has to show the action.
Whoever is playing holds the phone and:

- spins the name wheel (who goes first, then who's next) and the roulette by raising the phone
  and swinging it down in one big motion, like turning a big wheel by hand (a harder swing spins
  it longer; **Or tap to spin** does the same without moving);
- taps **Pera** or **Kapalaran** (Pera asks "Final answer?" and needs a second tap, while the big
  screen lights up the door being considered);
- shakes the phone, swings it toward the big screen and stops, and the three dice fly in (if
  the roulette says Roll again, the phone gets the dice back for one more throw);
- taps **Pass it on** when the turn is over.

The phone buzzes as each die lands and shows the final amount. After the ending's reveal, the
lowest roller answers "Pera o Mystery Bag?" on the phone too. The host still starts the intro and
ends the show from the big screen, and every control on the big screen keeps working as a
fallback.

This needs the game's own web address (GitHub Pages), because a page inside Claude is not allowed
to read a phone's motion sensors or connect two devices directly.

1. In the repository on GitHub: **Settings → Pages → Deploy from a branch**, pick this branch and
   `/ (root)`, and save. After a minute the game is at `https://<user>.github.io/<repo>/`.
2. Open that address on the big screen. The family is already on the list; more names can be
   added several at once, separated by commas.
3. **Host tools → Connect a phone**, then scan the QR code with the phone and tap
   **Start**.

How it works: the big screen stays in charge of the game and draws every result; the phone only
sends requests ("shaking", "thrown", "Pera", and so on). The throw is the moment the shaking
stops, and a wheel spins the moment a swing ends; small movements of the hand are ignored. The two
devices talk directly (WebRTC), introduced by the free public PeerJS service, so both need
internet. If the link drops, the phone keeps retrying and the dice can always be rolled from the
big screen.

Only one tab or window of the game on the big screen's device can have the phone: the one where
it was turned on last. Any other tab lets go and says the phone is in use elsewhere, with a
**Use the phone here** button. If the tab that has the phone is closed, another open tab takes it
back by itself.

On this address the record is saved in the big screen's browser. The announcer is the recorded
voice when its clips are in the `voice` folder; otherwise it is the device's own voice (a Filipino
one if installed) or the AI voice described above.

## Working on it on your own computer

With [Node.js](https://nodejs.org) installed, in this folder:

```
npm install                       # once (then, to run the checks: npx playwright install chromium)
npm start                         # builds index.html and serves the game at http://localhost:8000/
npm test                          # runs every check: about 25 minutes
```

Use that local address rather than opening `index.html` as a file. The game there is a separate
copy with its own saved names, like any other browser. The dice phone cannot be tried this way,
because a phone only shares its motion sensors with a secure (https) address; use the GitHub Pages
address for that.

Private working files, such as the recording script, belong in a
`local/` folder, which git ignores.

## Files

- `pamasko-dice.html` is the game. It is the source for the published Claude artifact, where the
  record is saved to the artifact's shared database.
- `index.html` is the same game wrapped as a standalone page, to host anywhere. There the record
  is saved in that browser only, so play the whole game on one device. Use a web address rather
  than opening the file straight from disk: a browser may not keep the saved record across a
  refresh for a local file.
- `build.mjs` regenerates `index.html` after editing `pamasko-dice.html`: `node build.mjs`.
- `voice/` holds the sound files for the recorded voice.
- `serve.mjs` is the small local web server behind `npm start`.
- `tests/` are the browser checks behind `npm test`. They use made-up names.
- `CLAUDE.md` is a short brief for a Claude Code session working in this folder.

The amounts, the wheel and the intro script are near the top of the script in `pamasko-dice.html`
(`STAKE`, `DICE`, `WHEEL`, `introBeats`, `lines`). Each die needs exactly six sides.
