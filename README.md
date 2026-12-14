# 8-Bit Monster Hunter

An original 8-bit, top-down arena monster hunter that runs in the browser.
No build step, no dependencies, no external assets — pixel art is drawn on
canvas and sound is chiptune-style WebAudio bleeps. All monsters, weapons and
names are original; this is not affiliated with any existing game franchise.

## The hunts

Clear all four hunts to win:

1. **Bristleback**, the Charging Boar — telegraphed charge, long recovery.
2. **Venomloom**, the Web Spider — venom pools, slowing webs, lunges; keeps its distance.
3. **Cindermaw**, the Ember Wyvern — bite cone, fireball spread, tail sweep, enrages at 40% HP.
4. **Stormcoil**, the Electric Serpent — telegraphed lightning-strike circles,
   coiling dash, electric orbs, enrages at 40% HP with more/faster strikes.

Red (or blue, for lightning) indicators telegraph every big attack — dodge-roll
through them: your roll has i-frames. Carve loot after each hunt and spend
materials on blade, bow, armor and element upgrades.

## v0.3 — hunt systems

Design reference taken from classic monster-hunting games; every name, sprite
and number here is original.

- **Companion cat (Miso)** — follows you, darts in to poke the monster for
  small damage, and periodically heals you when you're hurt.
- **Part breaks** — head and tail have their own HP. Hits landing on the front
  or back of the monster wear that part down; breaking one pays bonus loot,
  and a broken tail weakens tail attacks (tail sweep, coiling dash).
- **Capture** — below 15% HP the monster limps (slower, longer wind-ups).
  Use a Capture Kit up close to trap it instead of slaying: bonus score and
  materials, and it still counts toward clearing the campaign. Trapping a
  healthy monster wastes the kit — it breaks free.
- **Pre-hunt meal** — pick one before each hunt: Hearty (+30 max HP),
  Fierce (+15% attack) or Runner (+40 max stamina).
- **Sharpness** — weapon hits wear the edge down (watch the SHRP bar).
  Dull/blunt weapons deal less damage; use the whetstone to restore it, but
  you move slowly and can't attack while sharpening — pick your moment.
- **Elemental weakness** — each monster is weak to fire, ice or thunder
  (shown on the hunt button). Choose your weapon's element on the menu and
  upgrade its power with materials; matching the weakness pays full bonus
  damage, other elements pay a third.
- **Flash bombs** — 2 per hunt. Stuns and interrupts the monster (even
  mid-telegraph); works best when it's facing you, less well when enraged.

Items (potion / flash bomb / capture kit / whetstone) share one slot:
cycle with `F` (touch: `NEXT`), use with `E` (touch: the item button).

## Weapons

Pick **Blade** or **Bow** on the menu / loot screen, or swap mid-hunt with
`Q` (touch: `WPN`). Your choice is saved.

- **Blade** — melee arcs; heavy swing hits harder and wider.
- **Bow** — ranged arrows. Quick shot is cheap; **hold heavy to charge**
  (you move slower, charge bar fills), release for a faster, much harder
  arrow. A charged shot costs more stamina.

Both weapons have their own 5-tier upgrade track, alongside 5 armor tiers
and a 5-tier element track (fire / ice / thunder, switchable for free).

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD / arrows | Left joystick |
| Attack | `J` | `ATK` |
| Heavy / charged shot | `K` (hold with bow, release to loose) | `HVY` (hold/release) |
| Dodge roll (i-frames) | `L` or Space | `ROLL` |
| Use selected item | `E` | Item button (shows name + count) |
| Cycle item | `F` (or `1`–`4` to pick directly) | `NEXT` |
| Potion (direct) | `H` | — (cycle to it) |
| Swap blade/bow | `Q` | `WPN` |
| Pause | `P` / Esc | `II` (header) |

Stamina pays for attacks, rolls and charged shots, and refills after a short
delay. Per hunt you carry 3 potions, 2 flash bombs, 2 capture kits and a
whetstone (unlimited, but sharpening leaves you slow and vulnerable).

## Run locally

ES modules need a server (opening `index.html` as a `file://` URL will not
load `game-logic.js` in most browsers):

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Any static server works (`npx serve`, etc.). There is nothing to install.

## Deploy (GitHub Pages)

`.github/workflows/pages.yml` deploys the repo root to GitHub Pages on every
push to `main` (it also runs the smoke tests first). One-time setup in the
repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Then push to `main` and watch the Actions tab. (Live at
https://ath1t.github.io/8bit-monster-hunter/ — every push to `main`
redeploys after running the smoke tests.)

## Saving

Progress (best score, unlocked hunt, hunts cleared, materials, weapon choice
and tiers, armor tier, element choice and tier, mute) is stored in
`localStorage` in the player's
browser. Note: the Muse Space version of this game saves server-side
instead, so progress does not carry between the two versions.

## Project structure

```
index.html                  Game shell, UI, canvas rendering, AI, input, audio
game-logic.js               Pure game logic (ES module, no DOM) — shared by game + tests
tests/smoke.mjs             Node smoke tests for the logic module
.github/workflows/pages.yml GitHub Pages deployment (+ tests) on push to main
```

## Tests

```sh
node tests/smoke.mjs
```

37 smoke tests cover damage (blade/bow/charge), armor, lightning telegraph
damage, stamina spend/regen, dodge i-frames, potions, loot, upgrade costs,
score, win/lose/enrage thresholds, swing arcs, 4-hunt progression, save
validation, and the v0.3 systems: elemental bonus, part-break thresholds and
hit zones, capture window, meal buffs, sharpness falloff, flash stun
duration and companion heal trigger. All passing at time of writing (Node 24).

## Verification status (honest)

- ✅ Logic smoke tests pass; JS syntax-checked; page + module serve with HTTP 200.
- ⚠️ Not yet playtested end-to-end in a real browser by a human, and
  simultaneous joystick+button multi-touch plus WebAudio output still need a
  real-iPhone check. Balance (monster HP/damage vs. upgrade curve, sharpness
  wear rate, capture window, companion strength) is a first pass and will
  want tuning after playtesting. The v0.3 systems are covered by logic tests
  and syntax/serve checks, not by a visual playthrough.

## Roadmap

- [x] v0.1 — 3 hunts (boar / spider / wyvern), blade, loot + upgrades, touch + keyboard
- [x] v0.2 — 4th hunt Stormcoil (lightning telegraphs, coiling dash, enrage) + selectable, upgradeable Bow with charged shot
- [x] v0.3 — companion cat, part breaks, capture, pre-hunt meals, sharpness + whetstone, elemental weaknesses + element upgrades, flash bombs, item cycle
- [ ] v0.4 — balance pass from playtesting; village hub screen, weapon/armor crafting tree view
- [ ] v0.5 — PWA install + offline play; gamepad support
- [ ] Later — co-op hunt, daily hunt modifier, leaderboard

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Thio (ath1t).
