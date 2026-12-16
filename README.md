# MHW — Monster Hunter 3D

**▶ Play now: https://mhw.ath1t.workers.dev/** · v0.9.1 · 8 hunts · Blade + Bow · Wirebug · Rideable buddies · Touch + keyboard

An original, realistic-styled **3D** arena monster hunter that runs in the
browser, structured as a Japanese-inspired village hub — **Aokaze Village** —
with quest boards, a canteen, a smithy and Buddy Plaza. Third-person follow camera, articulated low-poly models with PBR
materials, dynamic shadows, fog, particles and per-hunt lighting moods —
built with [Three.js](https://threejs.org/) loaded from a pinned CDN
(`three@0.160.0` via jsDelivr, import map). **This version needs an internet
connection and WebGL**; if either is missing, the game shows a clear fallback
message instead of a blank screen. No build step and no external art assets —
every model is built from primitives in code, terrain textures are procedural,
and sound is WebAudio. All monsters, weapons, village, buddies and names are
original; the structure takes style reference from the monster-hunting genre
(village hub, wirebug-style silkbind, rideable buddies, endemic buff birds,
monster riding) without copying any existing game's assets, monster designs,
names, music or quest text. Not affiliated with any existing franchise. (The repo is now
MHW. Saves still carry over because the localStorage key is unchanged.)

## The quests

**Village Quests 1–4** (8:00 timer) then **Hub Quests 5–8** (10:00 timer),
each with a **3-faint limit** — faint twice and your buddies cart you back;
the third faint (or an expired timer) fails the quest. Clear all eight to win:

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

## v0.9.1 — force landscape (quests) + clean playing screen

- **Landscape quests**: starting/resuming a quest and entering fullscreen
  attempt `screen.orientation.lock('landscape')` where the browser supports
  it (failures are caught silently). On a portrait phone/tablet an active
  quest is covered by a clean full-screen **Rotate your device** overlay —
  the hunt (timer, combat, banner) is paused behind it, inputs are cleared,
  and it auto-dismisses the moment the device is sideways, resuming play.
  Quest Menu / Return to Village buttons on the overlay escape the gate.
  Title, village, settings, pause and other menus stay usable in portrait,
  with a small “Best in landscape for quests” hint. Landscape desktop/tablet
  is unaffected. **Honest iOS limitation: iOS Safari cannot be force-rotated
  by a web page** (and has no element fullscreen on iPhone), so there the
  rotate overlay is the enforcement — turn the phone sideways to play.
- **Clean screen**: slim HP/stamina/sharpness bars top-left, small minimap,
  small timer/faints pill top-centre, small pause button. Score/materials,
  title, meta strip, footer, buff/part rows and the verbose wirebug text no
  longer overlay play (score/materials/parts/buffs live in the pause quest
  menu). Floating nameplates are hunter + monster only (no buddy plates).
  Banners are brief (1.6s). Touch controls are translucent and fade to a
  quiet floor after ~2.5s idle, brightening instantly on touch/key input,
  never exceeding your touch-opacity setting. HUD / minimap / monster-bar
  settings toggles keep working exactly as before.

## v0.9 — MOBA-style playing controls

Layout reference from Thio's Mobile Legends screenshot only — original icons,
art and code; no copied assets. While playing (landscape-first):

- **Floating joystick** bottom-left: the stick origin lands where your thumb
  touches in the left zone, knob follows with a deadzone, and it fades back
  to its resting spot on release. Multi-touch tracked by pointer, so skills
  fire while moving.
- **One large Attack button** anchored bottom-right, with **Heavy, Roll,
  Wirebug, Silkbind, Mount and Item** arcing up/left around it — each with
  an icon, label, pressed feedback, charge/count badges, and a **radial
  cooldown sweep** (attack cooldown, roll stamina, wirebug recharge, ride
  gauge, empty items). Mount glows when the monster is rideable. Small
  WPN / ITEMS utility buttons sit above the arc.
- **Minimap top-left**, quest timer + faints top-centre, score/materials
  top-right, small pause button in the corner.
- **Floating HP bars** over hunter (with stamina), monster and both buddies,
  projected from the 3D scene with name + level labels.
- **Bottom-centre quick slots**: Potion / Flash / Capture — tap to use,
  with counts; selected item highlighted.
- Portrait scales the arc and quick slots up clear of the joystick;
  safe-area insets respected; touch button size/opacity settings still
  apply. Desktop keeps keyboard controls, skill buttons are clickable, and
  the joystick stays hidden on fine-pointer screens.

## v0.8 — state-based UI: title / playing / pause / settings

Layout/style reference from Thio's reference images only (a dark cinematic
settings screen and a minimal bold-text menu) — all art, text and code are
original; no logos or assets copied. Exactly one UI state owns the screen
(`title → village → playing ⇄ paused → settings`, plus how-to/loot/end),
enforced by a tested state machine in `game-logic.js`:

- **Loading/title screen**: full-view village backdrop, loading progress
  while the Three.js engine/scene loads, then minimal bold buttons —
  **Continue** (only when a save exists), **Quest Board**, **Settings**,
  **How to Play**.
- **Playing**: *only* the control buttons (joystick + actions) and a minimal
  HUD are visible, plus one small pause button. No header, title, meta strip,
  fullscreen/mute clutter.
- **Pause**: all control buttons hide. Minimal bold menu — Resume, Quest
  Menu (the v0.7 start-menu tabs), Settings, Return to Village.
- **Settings** (from title, village, or pause; returns to wherever you came
  from): dark cinematic screen, left category list with a glowing selected
  row — **Graphics** (quality Low/Medium/High driving pixel ratio, shadow
  map and particles; FOV slider; display/fullscreen), **Audio** (SFX volume,
  mute), **Controls** (touch button size/opacity, camera distance),
  **Gameplay** (damage numbers, minimap, monster bar), **Interface** (HUD
  scale, HUD on/off, FPS counter) — right-hand rows with cycle buttons,
  toggles and sliders, bottom Select/Back hints. Everything persists in the
  save's `options` and applies live; old saves migrate with defaults.

## v0.7 — Rise-style in-quest menu + HUD

Layout/structure reference only — all art, icons (unicode glyphs), colors and
text are original; no assets from any existing game.

- **Start menu** (`Esc`/`P`, header MENU, or the touch **☰ MENU** button;
  pauses the quest): left tab column — **Item Pouch** (counts, Select for the
  item slot, Use closes the menu and uses it), **Equipment** (weapon/armor/
  element stats), **Status** (HP/stamina, meal + spiribird buffs, buddies),
  **Map** (large arena map with hunter/monster/buddies/birds + legend),
  **Quest Info** (objective, monster HP/parts, timer, faints, rewards),
  **Options** (sound, camera distance Near/Normal/Far, HUD show/hide,
  fullscreen — persisted in the save) — plus Resume and Return to Village
  (abandon). `Tab`/`Shift+Tab` or arrow keys switch sections; large tap
  targets; phone portrait/landscape and desktop layouts.
- **HUD**: top-left segmented HP/stamina bars with sharpness beneath, buff
  icon row (meal, spiribirds, rideable), head/tail part indicators, faint
  hearts, wirebug ◆ charge icons, ride gauge; top-right minimap; quest
  timer/faints in the meta strip; bottom-right selected-item slot with icon,
  name and count.
- **Radial wheel**: 8 slots (`F`/ITEMS, tap, or `1`–`8`) — Potion, Flash
  Bomb, Capture Kit and Whetstone on the cardinals; Swap Weapon, Mount
  Buddy, Wirebug Zip and Start Menu shortcuts on the diagonals.

## v0.6 — Aokaze Village (Rise-style structure, original implementation)

- **Village hub menu**: Quest Board (Village/Hub quest cards with stars,
  timer, faint limit and rewards), Canteen (dango skewer meal buffs),
  Smithy (weapon/element choice + all upgrade tracks), Buddy Plaza
  (hunter/Miso/Sora customization) and Hunter Record — tabbed, phone-friendly,
  with a vermilion village gate and stone lanterns in the 3D arena.
- **Wirebug silkbind**: 2 charges with independent 6s cooldowns (HUD pips).
  `C`/SILK zips in your move direction — or **wirefalls** out of a knockdown
  from a big hit. `V`/SILK ATK is a weapon silkbind: blade lunging slash,
  bow aerial volley shot. A glowing wirebug orb and silk thread render in 3D.
- **Sora, the rideable dog buddy**, hunts beside Miso the cat: bites the
  monster, and `G`/MOUNT mounts Sora for 1.68× arena speed (attacking or a
  big hit hops you off). Detailed saddled model, 5 fur colors.
- **Spiribirds**: glowing endemic birds (verdant/amber/crimson/tangerine)
  grant temporary +max HP / +max stamina / +5% attack / −5% damage taken,
  stacking to 5 per type per quest, respawning around the arena.
- **Monster riding**: silkbind hits, part breaks, flash bombs and heavy hits
  build the ride gauge. When it fills the monster glows rideable — mount it,
  steer it around, strike with ATK, then slam with `G`/MOUNT for big damage
  and a 4s topple.
- **Quest structure & UI**: Village/Hub quest cards, quest timer + faint
  counter on the HUD, quest-complete rewards breakdown (base / capture /
  part breaks / faint penalty / materials), radial item wheel (`F`/ITEMS,
  tap or 1–4), minimap (hunter, monster, buddies, spiribirds), contextual
  prompts, and an indigo/vermilion/washi Japanese-inspired palette.
- **Save compatibility**: same localStorage key; Sora's fur, monster rides,
  spiribirds gathered and lifetime faints are new fields that default on
  old saves.

## v0.6.1 — full view

- **Edge-to-edge arena**: the 3D canvas fills the entire viewport
  (`100vw` × `100dvh`) in phone portrait, phone landscape and desktop —
  no letterbox, margins or page scroll. The HUD, village hub menu, touch
  controls and footer are translucent overlays on top of the canvas and
  never shrink it; safe-area insets keep them clear of the notch and home
  indicator in both orientations.
- **Fullscreen toggle**: the ⛶ button in the header (or `Shift`+`F`) uses
  `requestFullscreen` where available. Honest iOS limitation: iPhone
  Safari does not support element fullscreen, so there the button trims
  the chrome and prompts you to use Share → Add to Home Screen and open
  from the icon for true fullscreen (iPad Safari's webkit fullscreen is
  used when present).
- **Resize handling**: renderer + camera resize on window resize,
  orientation change, `visualViewport` changes (mobile URL bar show/hide)
  and fullscreen changes. Portrait phones get a wider camera FOV and a
  pulled-back camera so the arena stays in frame.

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
pick with the radial wheel (`F` / touch `ITEMS`), use with `E`
(touch: the item button).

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
| Move | WASD / arrows | Floating joystick (thumb anywhere bottom-left) |
| Attack | `J` | Large `⚔ Attack` button bottom-right |
| Heavy / charged shot | `K` (hold with bow, release to loose) | `Heavy` arc button (hold/release) |
| Dodge roll (i-frames) | `L` or Space | `ROLL` |
| Use selected item | `E` | Item button (shows name + count) |
| Radial wheel (8 slots) | `F` (or `1`–`8`: items + swap/mount/silk/menu) | `ITEMS` (tap slot) |
| Potion (direct) | `H` | — (cycle to it) |
| Wirebug zip / wirefall | `C` | `SILK` |
| Silkbind attack | `V` | `SILK ATK` |
| Mount Sora / ride monster / slam | `G` | `MOUNT` |
| Swap blade/bow | `Q` | `WPN` |
| Pause menu (settings, quest menu) | `Esc` / `P` | Small pause button (only button besides controls while playing) |
| Fullscreen | `Shift`+`F`, or Settings → Graphics → Display Mode | Settings → Graphics → Display Mode |

Stamina pays for attacks, rolls and charged shots, and refills after a short
delay. Per quest you carry 3 potions, 2 flash bombs, 2 capture kits and a
whetstone (unlimited, but sharpening leaves you slow and vulnerable).
Wirebug charges (2) pay for zips, wirefalls and silkbind attacks and recharge
independently. Big hits knock you down — wirefall fast or get up slowly.

## Run locally

ES modules need a server (opening `index.html` as a `file://` URL will not
load `game-logic.js` in most browsers):

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Any static server works (`npx serve`, etc.). There is nothing to install, but the Three.js engine loads from the jsDelivr
CDN, so playing requires internet access (and WebGL).

## Hosting (Cloudflare Workers)

The Cloudflare Worker `mhw` serves this repo's `main` branch from raw GitHub
(`https://raw.githubusercontent.com/ath1t/MHW/main`) with a ~5 minute cache,
so pushes to `main` go live automatically. Live at
https://mhw.ath1t.workers.dev/. Source is in `cloudflare/worker.js`;
`cloudflare/wrangler.toml` is the config for redeploying the Worker.

## Saving

Progress (best score, unlocked hunt, hunts cleared, captures, part breaks,
monster rides, spiribirds, faints, materials, weapon choice and tiers, armor
tier, element choice and tier, character/buddy customization, mute, menu options) is stored in
`localStorage` in the player's
browser. Note: the Muse Space version of this game saves server-side
instead, so progress does not carry between the two versions.

## Project structure

```
index.html                  Game shell, modern UI, Three.js 3D scene/models/animation, AI, input, audio
game-logic.js               Pure game logic (ES module, no DOM) — shared by game + tests
tests/smoke.mjs             Node smoke tests for the logic module
cloudflare/worker.js        Worker `mhw`: serves main from raw GitHub, sets MIME types
cloudflare/wrangler.toml    Wrangler config (name mhw) to redeploy the Worker
```

## Tests

```sh
node tests/smoke.mjs
```

66 smoke tests cover damage (blade/bow/charge), armor, lightning telegraph
damage, stamina spend/regen, dodge i-frames, potions, loot, upgrade costs,
score, win/lose/enrage thresholds, swing arcs, 8-hunt progression, save
validation, the v0.3 systems (elemental bonus, part breaks, capture window,
meal buffs, sharpness falloff, flash stun, companion heal), and v0.5
(new-monster weaknesses/loot, late-game tiers, Ashlord two-phase enrage,
capture/part-breaks on new monsters, hazard zones, customization options
and save migration), and v0.6 (quest ranks/timer, 3-faint limit, reward
breakdown, wirebug charges/cooldowns/wirefall, silkbind damage, dog mount
speed, spiribird stacking/caps, ride gauge/slam), and v0.7 (start-menu
tab cycling, options validation/save migration/camera factors, 8-slot
radial layout), and v0.8 (UI state machine
transitions, controls-only-while-playing visibility, settings categories,
quality presets, settings clamp/migration), and v0.9 (floating-joystick
vector/deadzone, cooldown-sweep fraction, skill-arc layout, quick slots), and v0.9.1
(portrait rotate gate only for active quests, clean-HUD visibility with
settings toggles, idle control fade respecting user opacity). All passing at time of
writing (Node 24).

## Verification status (honest)

- ✅ Logic smoke tests pass (66/66); JS syntax-checked (including the inline
  module with its CDN import); DOM id / duplicate-id / import-export
  cross-checks clean; page + module serve with HTTP 200; the pinned
  Three.js CDN URL verified reachable; all 3D model/environment builders
  executed headlessly in Node against the real Three.js module (hunter
  46–50 meshes by hairstyle, Miso 32, Sora 32 in every fur color, spiribirds
  6 each, boar 33, spider 44, wyvern/Ashlord 59, serpent/Duneveil 41,
  mammoth 38, crocodile 71; village gate/lanterns, all biome prop groups +
  ambient particles build cleanly). Two pre-existing runtime bugs found and
  fixed along the way (undefined `flash` in monster sync, undefined `t` in
  3D init).
- ⚠️ No visual playthrough yet: this environment has no browser, so camera
  framing, model proportions/animation, lighting and — most importantly —
  real-iPhone frame rate, simultaneous joystick+button multi-touch and
  WebAudio output still need a real-device check. Balance is a first pass.
  The v0.6.1 full-view layout (edge-to-edge canvas, overlay HUD/menu,
  fullscreen toggle, portrait camera pull-back) is verified by code
  inspection, syntax checks and local serving only — portrait/landscape
  framing and the iOS fullscreen fallback still need Thio's iPhone check.
  Likewise v0.9.1's rotate-device gate, orientation lock attempt and idle
  control fade are logic-tested (66/66) and code-inspected, not yet
  device-verified: iOS Safari cannot be force-rotated by a web page, so
  the portrait overlay + manual rotation is the real enforcement there.

## Roadmap

- [x] v0.1 — 3 hunts (boar / spider / wyvern), blade, loot + upgrades, touch + keyboard
- [x] v0.2 — 4th hunt Stormcoil (lightning telegraphs, coiling dash, enrage) + selectable, upgradeable Bow with charged shot
- [x] v0.3 — companion cat, part breaks, capture, pre-hunt meals, sharpness + whetstone, elemental weaknesses + element upgrades, flash bombs, item cycle
- [x] v0.4 — realistic 3D update: Three.js third-person arena, articulated models, shadows/fog/particles, modern UI (CDN + WebGL required)
- [x] v0.5 — 8 hunts / 8 biomes (Frosthorn, Mirejaw, Duneveil, Ashlord elder-dragon boss), character customization + hunter record, per-biome props/ambient particles, 8-tier gear
- [x] v0.6 — Aokaze Village hub (Quest Board/Canteen/Smithy/Buddy Plaza/Record), wirebug silkbind + wirefall, rideable dog buddy Sora, spiribirds, monster riding, Village/Hub quests with 3-faint limit + timer + rewards breakdown, item wheel + minimap
- [x] v0.6.1 — full view: edge-to-edge canvas, overlay HUD/hub/touch, safe-area insets, fullscreen toggle with iOS fallback, orientation/visualViewport resize, portrait camera pull-back
- [x] v0.7 — Rise-style in-quest start menu (Item Pouch/Equipment/Status/Map/Quest Info/Options), segmented HUD with buff/part/faint/wirebug indicators + item slot, 8-slot radial wheel, persisted options
- [x] v0.8 — state-based UI: loading/title screen with buttons, controls only while playing, minimal pause menu, cinematic settings (Graphics/Audio/Controls/Gameplay/Interface) persisted + applied live
- [x] v0.9 — MOBA-style controls: floating joystick, big attack + skill arc with cooldown sweeps, minimap/timer/score top bar, floating HP nameplates, bottom-centre quick slots
- [x] v0.9.1 — force landscape for quests (orientation lock attempt + portrait rotate gate, menus usable in portrait) and clean playing screen (slim bars, small minimap/timer, no score/materials/meta clutter, hunter+monster nameplates only, idle-fading translucent controls, brief banners)
- [ ] v0.9.2 — balance pass from playtesting; weapon/armor crafting tree view
- [ ] v1.0 — PWA install + offline play (needs the Three.js engine bundled/cached); gamepad support
- [ ] Later — co-op hunt, daily hunt modifier, leaderboard

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Thio (ath1t).
