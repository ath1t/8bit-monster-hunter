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
materials on blade, bow and armor upgrades.

## Weapons

Pick **Blade** or **Bow** on the menu / loot screen, or swap mid-hunt with
`Q` (touch: `WPN`). Your choice is saved.

- **Blade** — melee arcs; heavy swing hits harder and wider.
- **Bow** — ranged arrows. Quick shot is cheap; **hold heavy to charge**
  (you move slower, charge bar fills), release for a faster, much harder
  arrow. A charged shot costs more stamina.

Both weapons have their own 5-tier upgrade track, alongside 5 armor tiers.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD / arrows | Left joystick |
| Attack | `J` | `ATK` |
| Heavy / charged shot | `K` (hold with bow, release to loose) | `HVY` (hold/release) |
| Dodge roll (i-frames) | `L` or Space | `ROLL` |
| Potion | `H` | `POT` |
| Swap blade/bow | `Q` | `WPN` |
| Pause | `P` / Esc | `II` |

Stamina pays for attacks, rolls and charged shots, and refills after a short
delay. You carry 3 potions per hunt.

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
Then push to `main` and watch the Actions tab. The workflow has not been run
against a live repo yet — first push is its first real test.

## Saving

Progress (best score, unlocked hunt, hunts cleared, materials, weapon choice
and tiers, armor tier, mute) is stored in `localStorage` in the player's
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

23 smoke tests cover damage (blade/bow/charge), armor, lightning telegraph
damage, stamina spend/regen, dodge i-frames, potions, loot, upgrade costs,
score, win/lose/enrage thresholds, swing arcs, 4-hunt progression and save
validation. All passing at time of writing (Node 24).

## Verification status (honest)

- ✅ Logic smoke tests pass; JS syntax-checked; page + module serve with HTTP 200.
- ⚠️ Not yet playtested end-to-end in a real browser by a human, and
  simultaneous joystick+button multi-touch plus WebAudio output still need a
  real-iPhone check. Balance (monster HP/damage vs. upgrade curve) is a
  first pass and will want tuning after playtesting.

## Roadmap

- [x] v0.1 — 3 hunts (boar / spider / wyvern), blade, loot + upgrades, touch + keyboard
- [x] v0.2 — 4th hunt Stormcoil (lightning telegraphs, coiling dash, enrage) + selectable, upgradeable Bow with charged shot
- [ ] v0.3 — balance pass from playtesting; monster part-break bonuses
- [ ] v0.4 — village hub screen, weapon/armor crafting tree view
- [ ] v0.5 — PWA install + offline play; gamepad support
- [ ] Later — co-op hunt, daily hunt modifier, leaderboard

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Thio (ath1t).
