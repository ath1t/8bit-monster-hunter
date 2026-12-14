# Monster Hunter 3D

An original, realistic-styled **3D** arena monster hunter that runs in the
browser. Third-person follow camera, articulated low-poly models with PBR
materials, dynamic shadows, fog, particles and per-hunt lighting moods —
built with [Three.js](https://threejs.org/) loaded from a pinned CDN
(`three@0.160.0` via jsDelivr, import map). **This version needs an internet
connection and WebGL**; if either is missing, the game shows a clear fallback
message instead of a blank screen. No build step and no external art assets —
every model is built from primitives in code, terrain textures are procedural,
and sound is WebAudio. All monsters, weapons and names are original; this is
not affiliated with any existing game franchise. (Repo/folder name unchanged
from its 8-bit origins; saves carry over — same localStorage key.)

## The hunts

Clear all eight hunts to win:

1. **Bristleback**, the Charging Boar — telegraphed charge, long recovery.
2. **Venomloom**, the Web Spider — venom pools, slowing webs, lunges; keeps its distance.
3. **Cindermaw**, the Ember Wyvern — bite cone, fireball spread, tail sweep, enrages at 40% HP.
4. **Stormcoil**, the Electric Serpent — telegraphed lightning-strike circles,
   coiling dash, electric orbs, enrages at 40% HP with more/faster strikes.
5. **Frosthorn**, the Ice Mammoth (snowfield) — trunk sweep, ice-shard strikes
   that leave slowing ice, charge. Weak to fire.
6. **Mirejaw**, the Swamp Crocodile (swamp) — bite, death-roll dash, murk
   pools that slow you. Weak to thunder.
7. **Duneveil**, the Desert Sand Serpent (desert) — burrows and erupts under
   you, sand-blast spread, tail sweep. Weak to ice.
8. **Ashlord**, the Volcanic Elder Dragon (volcano, final boss) — meteor
   strikes, landing slam, lava pools, and **two enrage phases** (65% and 35%
   HP; final fury means more meteors and harder hits). Weak to ice.

Red (or blue, for lightning) indicators telegraph every big attack — dodge-roll
through them: your roll has i-frames. Carve loot after each hunt and spend
materials on blade, bow, armor and element upgrades.

## v0.5 — more levels, more character details, more world details

- **8 hunts / 8 biomes**: the four new monsters above, each with its own
  biome props and ambient particles — snow pines + ice crystals + snowfall,
  swamp reeds/lily pads/fireflies, desert cacti/dunes/bones, volcano
  obsidian spires/lava cracks/embers — plus richer per-biome procedural
  ground textures and lighting moods. Sequential unlock; victory = clear
  all 8. Part breaks, capture/limp, meals, sharpness, elements, flash bombs
  and Miso work in every hunt.
- **Late-game scaling**: blade/bow/armor/element tracks extended from 5 to
  8 tiers, richer loot from hunts 5–8.
- **Character customization** (menu, tap to cycle, saved): hunter hairstyle
  (spiky / long / mohawk), hair color, armor color set, scarf color; Miso
  fur color and scarf color. The hunter model gained a face (eyes/brows/
  nose/mouth/ears), scarf, belt pouches, potion flask, gloves, and
  tier-scaled weapon details; Miso gained stripes, whiskers and a bell.
- **Hunter record panel**: hunts cleared, captures, part breaks, best
  score, and gear levels — captures/part-breaks are now tracked in the save.
- **Save compatibility**: same localStorage key; old saves migrate (new
  fields default, existing progress/gear kept).

## v0.4 — realistic 3D update

The 8-bit canvas presentation was replaced with a full 3D scene while keeping
every gameplay system, number and control from v0.3 (the pure logic in
`game-logic.js` is unchanged):

- **Third-person follow camera** over a grass arena with procedural terrain
  texture, dirt fighting ring, instanced trees/rocks/grass tufts, distant
  hills, gradient sky dome and fog.
- **Articulated models** for the hunter (armor-tier colors, animated
  walk/slash/roll/charge/sharpen), Miso the cat, and all four monsters —
  bristled boar, eight-legged spider, wing-flapping wyvern, segmented
  electric serpent — with code-driven animation, part-break visuals (shrunk
  tail, tilted head), limp droop, enrage glow and stun stars.
- **Ground telegraph decals** (red circles/rings/cones/lanes, blue lightning
  strikes with bolt + light flash), 3D arrows/projectiles, hit particles and
  floating damage numbers projected from the 3D world.
- **Per-hunt mood**: daylight meadow, misty green, ember dusk, storm night.
- **Modern UI**: glass HUD bars (HP/stamina/sharpness/monster), hunt cards,
  meal/element selectors, item slot, charge/sharpen indicator.
- **iPhone performance budget**: pixel ratio capped at 2, 1024px shadow map,
  shared geometries/materials, instancing for vegetation/rocks, pooled
  telegraphs/projectiles, one Points draw call for particles.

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

Both weapons have their own 8-tier upgrade track, alongside 8 armor tiers
and an 8-tier element track (fire / ice / thunder, switchable for free).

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

Any static server works (`npx serve`, etc.). There is nothing to install, but the Three.js engine loads from the jsDelivr
CDN, so playing requires internet access (and WebGL).

## Deploy (GitHub Pages)

`.github/workflows/pages.yml` deploys the repo root to GitHub Pages on every
push to `main` (it also runs the smoke tests first). One-time setup in the
repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Then push to `main` and watch the Actions tab. (Live at
https://ath1t.github.io/8bit-monster-hunter/ — every push to `main`
redeploys after running the smoke tests.)

## Saving

Progress (best score, unlocked hunt, hunts cleared, captures, part breaks,
materials, weapon choice and tiers, armor tier, element choice and tier,
character customization, mute) is stored in
`localStorage` in the player's
browser. Note: the Muse Space version of this game saves server-side
instead, so progress does not carry between the two versions.

## Project structure

```
index.html                  Game shell, modern UI, Three.js 3D scene/models/animation, AI, input, audio
game-logic.js               Pure game logic (ES module, no DOM) — shared by game + tests
tests/smoke.mjs             Node smoke tests for the logic module
.github/workflows/pages.yml GitHub Pages deployment (+ tests) on push to main
```

## Tests

```sh
node tests/smoke.mjs
```

44 smoke tests cover damage (blade/bow/charge), armor, lightning telegraph
damage, stamina spend/regen, dodge i-frames, potions, loot, upgrade costs,
score, win/lose/enrage thresholds, swing arcs, 8-hunt progression, save
validation, the v0.3 systems (elemental bonus, part breaks, capture window,
meal buffs, sharpness falloff, flash stun, companion heal), and v0.5
(new-monster weaknesses/loot, late-game tiers, Ashlord two-phase enrage,
capture/part-breaks on new monsters, hazard zones, customization options
and save migration). All passing at time of writing (Node 24).

## Verification status (honest)

- ✅ Logic smoke tests pass (44/44); JS syntax-checked (including the inline
  module with its CDN import); page + module serve with HTTP 200; the pinned
  Three.js CDN URL verified reachable; all 3D model/environment builders
  executed headlessly in Node against the real Three.js module (hunter
  46–50 meshes by hairstyle, Miso 32, boar 33, spider 44, wyvern/Ashlord 59,
  serpent/Duneveil 41, mammoth 38, crocodile 71; all four new biome prop
  groups + ambient particles build cleanly).
- ⚠️ No visual playthrough yet: this environment has no browser, so camera
  framing, model proportions/animation, lighting and — most importantly —
  real-iPhone frame rate, simultaneous joystick+button multi-touch and
  WebAudio output still need a real-device check. Balance is a first pass.

## Roadmap

- [x] v0.1 — 3 hunts (boar / spider / wyvern), blade, loot + upgrades, touch + keyboard
- [x] v0.2 — 4th hunt Stormcoil (lightning telegraphs, coiling dash, enrage) + selectable, upgradeable Bow with charged shot
- [x] v0.3 — companion cat, part breaks, capture, pre-hunt meals, sharpness + whetstone, elemental weaknesses + element upgrades, flash bombs, item cycle
- [x] v0.4 — realistic 3D update: Three.js third-person arena, articulated models, shadows/fog/particles, modern UI (CDN + WebGL required)
- [x] v0.5 — 8 hunts / 8 biomes (Frosthorn, Mirejaw, Duneveil, Ashlord elder-dragon boss), character customization + hunter record, per-biome props/ambient particles, 8-tier gear
- [ ] v0.6 — balance pass from playtesting; village hub screen, weapon/armor crafting tree view
- [ ] v0.7 — PWA install + offline play (needs the Three.js engine bundled/cached); gamepad support
- [ ] Later — co-op hunt, daily hunt modifier, leaderboard

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Thio (ath1t).
