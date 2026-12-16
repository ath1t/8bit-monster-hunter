# MHW — Hunters of Shadebloom

**▶ Play now: https://mhw.ath1t.workers.dev/**

An original third-person hunting game in the browser. You are a hunter of
**Shadebloom Hamlet**, a hidden village on the edge of the **Verdant Rift**.
Take a scroll from the quest board, eat at the Steam Kitchen, and hunt a
large monster across one open valley — with a silk-spinning **Threadling**
on your arm, **Soot** the cat at your heel, and **Bramble** the hound to
ride between clearings.

Everything here is original: names, monsters, village, weapons, and art.
The shape of the hunt (village hub, timed quest, three-faint limit, part
breaks, a sleeping capture, a mountable beast) is a genre reference only.
Not affiliated with any existing franchise.

The live Worker serves the `main` branch. This game goes live there when
the branch is merged.

## How to play

1. **Quest Scrolls** — four hunts, low then high. Each later scroll unlocks
   when the one before it is cleared.
2. **Steam Kitchen** — pick a meal (health, damage, or stamina) before you leave.
3. **Ember Forge** — spend shards and carved parts to raise a weapon or your armor, and choose which weapon you take.
4. **Trail Pack** — buy draughts, snares, drowsy vials, and rations. A hunt draws a kit from the chest; leftovers come home.
5. In the rift, find the target (press **Scout** and the lumenmoths lead you). Dodge the tells, break the head or the tail, and either slay and carve or capture.
6. A hurt monster flees to its nest and sleeps. Two drowsy vials on a sleeper, or a snare plus two vials, is a capture and pays better than a carve.
7. Enough silkbind hits make the beast **threadable**. Mount it, steer it, and slam — into a slope if you can.
8. Three faints, or the clock, fails the scroll. The canvas tent at Lantern Camp restores you and cooks bitter herbs into draughts.

## Controls

Landscape on a phone. Portrait hunts ask you to turn the device; iOS Safari
cannot be force-rotated by a page, so the overlay is the prompt there.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD / arrows | Virtual stick, bottom left |
| Look | Mouse (click the valley to capture) or right-drag | Drag the right side |
| Attack | J or left click (hold to charge the cleaver) | Attack |
| Special | K | Special |
| Dodge | Space | Dodge |
| Threadling launch / silkbind | F | Silk |
| Mount Bramble | G | Mount |
| Interact (gather, carve, camp, ride) | E | The prompt button |
| Items | 1–6, or Q for the wheel. R sharpens | Items |
| Lock on | Tab | Lock |
| Crouch in tall grass | C | Hide |
| Scout | V | Scout |
| Pause | Esc | Pause |

**Long Blade** builds a Flow gauge. At cresting flow, Special is a reap; otherwise Special is Counter Thread — if a hit lands during the stance, it is negated and returned.

**Great Cleaver** is held to charge through three levels. Special while charging is a shoulder tackle with hyper-armor.

**Twin Fangs** toggle Frenzy (fast, burns stamina, fills Afterglow). At a full Afterglow, Special is a blade dance.

The Threadling has two charges. The launch carries you up the cliff between the lowlands and the ridge; the long way around, north or south of the face, is walkable. Flying through a monster is a silkbind strike.

## Saving

Progress is stored in this browser under `mhw-save-v2` (gear, pouch, meals, cleared scrolls, settings, stats). If an older `8bit-monster-hunter-save-v1` save is present and the new key is empty, what can be carried over is migrated (cleared hunts, materials, weapon and armor tiers). A broken save does not crash the page.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

ES modules need a server. There is no build step. Three.js is vendored under `vendor/` so a second visit works offline.

## PWA

`manifest.webmanifest` names the app **MHW**, standalone, landscape, with 192, 512, and maskable icons. `sw.js` (served from the site root) precaches the shell and the assets. The title screen offers **Install** when the browser fires `beforeinstallprompt`. On iPhone, use Share → Add to Home Screen. If you are offline after one online visit, the hamlet still opens; a failed navigation falls back to the cached page.

## Blender assets

Characters, companions, monsters, and the UI art are built in Blender 4.x and committed, because the host does not run a build.

```sh
# Debian/Ubuntu: sudo apt-get install -y blender
bash blender/build_all.sh
# or: blender -b -P blender/build_all.py
```

`blender/build_all.py` calls `blender/realistic.py`, which fuses smooth volumes, bakes albedo / normal / roughness maps, and binds them with automatic weights so limbs deform. Hard details (weapons, plates, eyes, tusks) stay pinned to one bone. Clips are Idle / Run / Attack / Cast / Dodge / Silk / Death / Charge / Sharpen / Ride where that body has them. The script exports `.glb` into `assets/models/` and renders icons, portraits, the title splash, and the PWA icons with the Workbench engine into `assets/ui/` and `assets/icons/`.

Current weight (no server build, so this is what ships):

| | |
| --- | --- |
| `assets/models/` | about 5.4 MB (11 GLBs, PBR maps packed in) |
| `assets/ui/` | about 2.7 MB |
| `assets/icons/` | about 0.5 MB |
| `vendor/` (Three.js r160 + GLTFLoader + SkeletonUtils) | about 1.4 MB |

About 10 MB of models, interface art, and Three.js together. Grass, trees, and rocks are instanced. Quality settings cut grass and tree counts on low.

## Hosting

The Worker in `cloudflare/worker.js` proxies `https://raw.githubusercontent.com/ath1t/MHW/main` and sets MIME types, including JavaScript, PNG, WebP, GLB, and `.webmanifest`. `index.html`, `sw.js`, and the manifest are sent `no-cache` so a merged update is picked up; other files cache for about five minutes. `cloudflare/wrangler.toml` is the config (`name = "mhw"`). Live: https://mhw.ath1t.workers.dev/

## Tests

```sh
node tests/smoke.mjs
```

The smoke tests cover damage, Flow and cleaver charge, hitzones, armor, the save migration, forging, the kit, capture, flee-to-nest, the Threadling cliff climb, riding, Frenzy, and the Worker MIME map.

A headless Chromium pass lives in `tests/play.mjs` (needs Playwright). It serves the static files, loads the title, starts a quest, holds input for about 30 seconds, checks that the service worker registers, and writes screenshots.

## Layout

```
index.html              Shell, HUD, village panels
js/logic.js             Pure rules (no DOM)
js/hunt.js              Hunt simulation
js/render.js            Three.js valley, village, models
js/main.js              Input, loop, saving
js/audio.js             Small original WebAudio cues
sw.js                   Offline cache
manifest.webmanifest
assets/                 Blender GLBs, UI, icons
vendor/                 Three.js and the loaders the PWA caches
blender/build_all.py    Regenerates every committed asset
cloudflare/worker.js    Static hosting
tests/smoke.mjs
```

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Thio (ath1t).
