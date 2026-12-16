// Shadebloom Hollow — pure hunt rules.
// Original names, monsters, and places. No DOM, no Three.js.
// Imported by the browser client and by tests/smoke.mjs.

export const SAVE_KEY = 'mhw-save-v2';
export const OLD_SAVE_KEY = '8bit-monster-hunter-save-v1';

export const VILLAGE = {
  name: 'Shadebloom Hamlet',
  zone: 'The Verdant Rift',
  insect: 'Threadling',
  cat: 'Soot',
  dog: 'Bramble',
  currency: 'Shards',
  areas: [
    { id: 'scrolls', name: 'Quest Scrolls' },
    { id: 'forge', name: 'Ember Forge' },
    { id: 'provisions', name: 'Trail Pack' },
    { id: 'kitchen', name: 'Steam Kitchen' },
    { id: 'chest', name: 'Hunter Chest' },
  ],
};

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function wrapAngle(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

export function lookYaw(x, z, tx, tz) {
  return Math.atan2(tx - x, tz - z);
}

export function dist2d(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Floating joystick. dx/dy are thumb offsets, radius is the stick travel. */
export function joystickVector(dx, dy, radius, deadzone = 0.16) {
  const r = Math.max(1, radius || 1);
  const dz = clamp(deadzone, 0, 0.85);
  let x = (dx || 0) / r;
  let y = (dy || 0) / r;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  const mag = Math.min(1, len);
  if (mag <= dz) return { x: 0, y: 0, magnitude: 0, active: false };
  const scaled = (mag - dz) / (1 - dz);
  return { x: (x / mag) * scaled, y: (y / mag) * scaled, magnitude: scaled, active: true };
}

export function cooldownFraction(remaining, total) {
  if (!(total > 0)) return 0;
  return clamp((remaining || 0) / total, 0, 1);
}

/** Portrait hunt gate: active hunts on a tall viewport ask the player to rotate. */
export function portraitBlocked(width, height, mode) {
  if (mode !== 'hunt') return false;
  return Number.isFinite(width) && Number.isFinite(height) && height > width + 20;
}

// ---------------------------------------------------------------------------
// Terrain — one valley. A tight cliff separates the lowlands from the ridge;
// the long way around (north or south of the cliff) is walkable.
// ---------------------------------------------------------------------------

function smoothHill(x, z, cx, cz, radius, amp) {
  const d = Math.hypot(x - cx, z - cz) / radius;
  if (d >= 1) return 0;
  const t = 1 - d;
  return amp * t * t;
}

export function terrainHeight(x, z) {
  let h = Math.sin(x * 0.17) * Math.cos(z * 0.15) * 0.28;
  h += Math.sin((x + z) * 0.07) * 0.18;
  h += smoothHill(x, z, -28, 18, 22, 0.55);
  h += smoothHill(x, z, 30, 8, 18, 0.85);
  h += smoothHill(x, z, 34, 14, 7, -0.85);
  h += smoothHill(x, z, 14, -24, 18, 4.6);
  h += smoothHill(x, z, -16, -34, 15, 7.4);
  if (z < 6 && z > -18) {
    const t = clamp((x - (-1)) / 2.3, 0, 1);
    const s = t * t * (3 - 2 * t);
    const endFade = clamp(Math.min(z - (-18), 6 - z) / 3.2, 0, 1);
    h += s * 4.8 * endFade;
  }
  const rad = Math.hypot(x, z);
  if (rad > 50) h += (rad - 50) * (rad - 50) * 0.015;
  return h;
}

/** Horizontal gradient (uphill) and slope magnitude. */
export function terrainGradient(x, z) {
  const e = 0.45;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  const slope = Math.hypot(dx, dz) / (2 * e);
  return { dx, dz, slope };
}

export const WORLD_RADIUS = 54;

export const AREAS = [
  { id: 'camp', name: 'Lantern Camp', x: 0, z: 42, r: 9 },
  { id: 'meadow', name: 'Thorn Meadow', x: -28, z: 18, r: 16 },
  { id: 'grove', name: 'Moss Hollow', x: 30, z: 10, r: 14 },
  { id: 'ridge', name: 'Cinder Ridge', x: 16, z: -24, r: 14 },
  { id: 'summit', name: 'Storm Crown', x: -16, z: -34, r: 12 },
];

export function areaAt(x, z) {
  let best = null;
  let bestD = Infinity;
  for (const a of AREAS) {
    const d = Math.hypot(x - a.x, z - a.z);
    if (d <= a.r && d < bestD) { best = a; bestD = d; }
  }
  return best;
}

export const ROCKS = [
  { x: -12, z: 26, r: 1.35 },
  { x: -40, z: 24, r: 1.7 },
  { x: 14, z: 18, r: 1.25 },
  { x: 44, z: 6, r: 1.55 },
  { x: 6, z: -6, r: 1.35 },
  { x: -8, z: -10, r: 1.15 },
  { x: 28, z: -16, r: 1.6 },
  { x: -28, z: -20, r: 1.45 },
  { x: -30, z: -40, r: 1.7 },
  { x: 2, z: -38, r: 1.3 },
  { x: 22, z: 32, r: 1.2 },
  { x: -18, z: 6, r: 1.05 },
];

export const GRASS = [
  { x: -20, z: 24, r: 6.5 },
  { x: -36, z: 10, r: 5.5 },
  { x: 6, z: 26, r: 5 },
  { x: 22, z: 20, r: 4.5 },
  { x: -8, z: 12, r: 4 },
];

export function inTallGrass(x, z) {
  return GRASS.some(g => Math.hypot(x - g.x, z - g.z) <= g.r);
}

export const GATHER_NODES = [
  { id: 'h1', kind: 'herb', x: -22, z: 26 },
  { id: 'h2', kind: 'herb', x: -38, z: 14 },
  { id: 'h3', kind: 'herb', x: -6, z: 30 },
  { id: 'h4', kind: 'herb', x: 20, z: 20 },
  { id: 'n1', kind: 'honey', x: 38, z: 2 },
  { id: 'n2', kind: 'honey', x: 24, z: 16 },
  { id: 'o1', kind: 'ore', x: 10, z: -16 },
  { id: 'o2', kind: 'ore', x: 24, z: -30 },
  { id: 'o3', kind: 'ore', x: -6, z: -20 },
];

export const ENDEMIC_SPAWNS = [
  { id: 'e1', kind: 'verdant', x: -14, z: 32 },
  { id: 'e2', kind: 'verdant', x: 16, z: 24 },
  { id: 'e3', kind: 'amber', x: -42, z: 16 },
  { id: 'e4', kind: 'amber', x: 42, z: -4 },
  { id: 'e5', kind: 'crimson', x: 2, z: -8 },
  { id: 'e6', kind: 'crimson', x: -24, z: -14 },
];

export const SMALL_SPAWNS = [
  { kind: 'pebblit', x: -16, z: 8 },
  { kind: 'pebblit', x: 8, z: 22 },
  { kind: 'pebblit', x: 24, z: -6 },
  { kind: 'wispwyrm', x: 36, z: 16 },
  { kind: 'wispwyrm', x: 14, z: -12 },
  { kind: 'wispwyrm', x: -10, z: -26 },
  { kind: 'wispwyrm', x: -36, z: -6 },
];

function scatterTrees() {
  const rng = makeRng(42);
  const trees = [];
  let guard = 0;
  while (trees.length < 34 && guard++ < 800) {
    const x = (rng() * 2 - 1) * 48;
    const z = (rng() * 2 - 1) * 48;
    if (Math.hypot(x, z) > 50) continue;
    if (Math.hypot(x, z - 42) < 9) continue;
    if (terrainGradient(x, z).slope > 1.15) continue;
    if (ROCKS.some(r => Math.hypot(x - r.x, z - r.z) < r.r + 1.4)) continue;
    if (trees.some(t => Math.hypot(x - t.x, z - t.z) < 3.2)) continue;
    trees.push({ x, z, s: 0.75 + rng() * 0.7, rot: rng() * 6.28 });
  }
  return trees;
}

export const TREES = scatterTrees();

export function resolveCircle(x, z, radius, rocks = ROCKS) {
  let cx = x;
  let cz = z;
  const limit = WORLD_RADIUS - radius;
  const b = Math.hypot(cx, cz);
  if (b > limit) {
    const s = limit / b;
    cx *= s; cz *= s;
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const r of rocks) {
      const dx = cx - r.x;
      const dz = cz - r.z;
      const d = Math.hypot(dx, dz);
      const min = radius + r.r;
      if (d < min) {
        if (d < 1e-4) { cx += min; continue; }
        cx = r.x + (dx / d) * min;
        cz = r.z + (dz / d) * min;
      }
    }
  }
  return { x: cx, z: cz };
}

// ---------------------------------------------------------------------------
// Weapons, monsters, items
// ---------------------------------------------------------------------------

export const WEAPON_IDS = ['longblade', 'cleaver', 'fangs'];

export const WEAPONS = {
  longblade: {
    id: 'longblade', name: 'Long Blade',
    blurb: 'A flowing edge. The Flow gauge crests, then the third cut reaps it.',
    gauge: 'flow',
  },
  cleaver: {
    id: 'cleaver', name: 'Great Cleaver',
    blurb: 'Hold to charge through three levels. Special tackles through hits.',
    gauge: 'charge',
  },
  fangs: {
    id: 'fangs', name: 'Twin Fangs',
    blurb: 'Frenzy burns stamina for speed. A full Afterglow unleashes a blade dance.',
    gauge: 'frenzy',
  },
};

export const WEAPON_DMG = {
  longblade: [22, 28, 36, 45, 56],
  cleaver: [36, 46, 58, 72, 88],
  fangs: [9, 12, 15, 19, 24],
};

export const ARMOR_DEF = [0, 6, 12, 20, 30];
export const ARMOR_NAMES = ['Field Cloth', 'Thorn Hide', 'Websilk Wrap', 'Ember Scale', 'Storm Coil'];
export const TIER_NAMES = ['Field', 'Thorn', 'Websilk', 'Ember', 'Storm'];
export const TIER_ELEMENT = [null, null, null, 'fire', 'thunder'];
export const TIER_ELEMENT_POWER = [0, 0, 0, 8, 14];

export const UPGRADE_COST = [
  null,
  { shards: 40, parts: { tuskHide: 2, tuskFang: 1 } },
  { shards: 80, parts: { silkGland: 2, chitin: 1 } },
  { shards: 130, parts: { emberScale: 2, crestHorn: 1 } },
  { shards: 210, parts: { stormFin: 2, coilCore: 1 } },
];

export const ARMOR_COST = [
  null,
  { shards: 30, parts: { tuskHide: 3 } },
  { shards: 70, parts: { chitin: 2, silkGland: 1 } },
  { shards: 120, parts: { emberScale: 3 } },
  { shards: 190, parts: { stormFin: 2, coilCore: 1 } },
];

export function flowTier(flow) {
  if (flow >= 70) return 2;
  if (flow >= 35) return 1;
  return 0;
}
export const FLOW_NAMES = ['Still', 'Rushing', 'Cresting'];
export const FLOW_MUL = [1, 1.18, 1.42];

/** 0, 1, or 2 — shown to the player as charge levels I–III. */
export function chargeLevel(seconds) {
  if (seconds >= 1.15) return 2;
  if (seconds >= 0.45) return 1;
  return 0;
}
export const CHARGE_MUL = [1, 1.6, 2.35];

export function sharpnessMul(value) {
  if (value >= 70) return 1.06;
  if (value >= 40) return 1;
  if (value >= 20) return 0.86;
  return 0.68;
}
export function sharpnessTier(value) {
  if (value >= 70) return 'keen';
  if (value >= 40) return 'worn';
  if (value >= 20) return 'dull';
  return 'blunt';
}

export function mitigate(raw, armorTier, takenMul = 1) {
  const def = ARMOR_DEF[clamp(armorTier | 0, 0, ARMOR_DEF.length - 1)];
  return Math.max(1, Math.round((raw - def * 0.55) * takenMul));
}

export function partZone(monYaw, mx, mz, px, pz) {
  const ang = Math.atan2(px - mx, pz - mz);
  const ad = Math.abs(wrapAngle(ang - monYaw));
  if (ad < 0.85) return 'head';
  if (ad > 2.25) return 'tail';
  return 'body';
}

export function partMul(zone, broken) {
  const base = zone === 'head' ? 1.3 : zone === 'tail' ? 1.06 : 0.78;
  return broken ? base + 0.08 : base;
}

/**
 * Damage of one landed hunter swing.
 * combo is 0-based. charge is 0..2 (cleaver). frenzy boosts fangs.
 */
export function swingDamage({
  weapon = 'longblade', tier = 0, combo = 0, charge = 0, frenzy = false,
  flow = 0, sharpness = 100, mealAtk = 1, weakness = null,
} = {}) {
  const id = WEAPON_IDS.includes(weapon) ? weapon : 'longblade';
  const table = WEAPON_DMG[id];
  const base = table[clamp(tier | 0, 0, table.length - 1)];
  let mul = 1;
  let flowGain = 0;
  let flowSpend = 0;
  let afterglow = 0;
  let sharpLoss = 3;
  if (id === 'longblade') {
    const finisher = (combo % 3) === 2;
    mul = finisher ? 1.28 : 1;
    mul *= FLOW_MUL[flowTier(flow)];
    if (finisher && flowTier(flow) === 2) { mul *= 1.32; flowSpend = 28; }
    flowGain = finisher ? 16 : 9;
    sharpLoss = 3;
  } else if (id === 'cleaver') {
    mul = CHARGE_MUL[clamp(charge | 0, 0, 2)];
    sharpLoss = 4 + (charge | 0) * 2;
    flowGain = 0;
  } else {
    mul = frenzy ? 1.15 : 1;
    afterglow = frenzy ? 9 : 0;
    sharpLoss = 2;
    flowGain = 0;
  }
  const elem = TIER_ELEMENT[clamp(tier | 0, 0, 4)];
  const power = TIER_ELEMENT_POWER[clamp(tier | 0, 0, 4)];
  let bonus = 0;
  if (elem && power) bonus = elem === weakness ? power : Math.ceil(power * 0.3);
  const amount = Math.max(1, Math.round(base * mul * sharpnessMul(sharpness) * mealAtk + bonus));
  return { amount, flowGain, flowSpend, afterglow, sharpLoss, element: elem, weak: elem && elem === weakness };
}

export function silkbindDamage(weapon, tier, sharpness, mealAtk, weakness) {
  const swing = swingDamage({ weapon, tier, combo: 2, charge: 2, frenzy: true, flow: 80, sharpness, mealAtk, weakness });
  const id = WEAPON_IDS.includes(weapon) ? weapon : 'longblade';
  const mul = id === 'fangs' ? 0.55 : id === 'cleaver' ? 1.15 : 1.05;
  return Math.max(1, Math.round(swing.amount * mul));
}

export const MEALS = [
  { id: 'hearty', name: 'Hearty Broth', desc: '+30 max health' },
  { id: 'keen', name: 'Keen Skewer', desc: '+12% weapon damage' },
  { id: 'fleet', name: 'Fleet Tea', desc: '+35 max stamina' },
];

export function mealMods(id) {
  if (id === 'hearty') return { hp: 30, atk: 1, stam: 0, taken: 1 };
  if (id === 'keen') return { hp: 0, atk: 1.12, stam: 0, taken: 1 };
  if (id === 'fleet') return { hp: 0, atk: 1, stam: 35, taken: 1 };
  return { hp: 0, atk: 1, stam: 0, taken: 1 };
}

export const MATERIALS = {
  tuskHide: { name: 'Tusk Hide', monster: 'tuskbane' },
  tuskFang: { name: 'Tusk Fang', monster: 'tuskbane' },
  silkGland: { name: 'Silk Gland', monster: 'silkreaver' },
  chitin: { name: 'Chitin Plate', monster: 'silkreaver' },
  emberScale: { name: 'Ember Scale', monster: 'embercrest' },
  crestHorn: { name: 'Crest Horn', monster: 'embercrest' },
  stormFin: { name: 'Storm Fin', monster: 'stormspine' },
  coilCore: { name: 'Coil Core', monster: 'stormspine' },
  herb: { name: 'Bitter Herb', monster: null },
  honey: { name: 'Hollow Honey', monster: null },
  ore: { name: 'Rift Ore', monster: null },
  pebble: { name: 'Pebble Scale', monster: null },
  wisp: { name: 'Wisp Fang', monster: null },
};

export const ITEMS = {
  draught: { id: 'draught', name: 'Herb Draught', price: 20, heal: 42, desc: 'Restores a modest amount of health.' },
  strong: { id: 'strong', name: 'Strong Draught', price: 48, heal: 75, desc: 'A thick restorative.' },
  trap: { id: 'trap', name: 'Snare Trap', price: 60, desc: 'Arms a snare at your feet. Wakes a sleeper if they stand in it.' },
  tranq: { id: 'tranq', name: 'Drowsy Vial', price: 24, desc: 'Two vials, on a snared or sleeping beast, complete a capture.' },
  ration: { id: 'ration', name: 'Field Ration', price: 15, stam: 45, desc: 'Chew for stamina.' },
  whetstone: { id: 'whetstone', name: 'Whetstone', price: 0, desc: 'Restore the edge. You are exposed while you work.' },
};

export const KIT = { draught: 5, strong: 2, trap: 1, tranq: 4, ration: 2 };

const LOOT = {
  tuskbane: {
    shards: 70,
    carve: [{ id: 'tuskHide', min: 1, max: 2 }, { id: 'tuskFang', p: 0.65 }],
    capture: [{ id: 'tuskHide', min: 1, max: 2 }, { id: 'tuskFang', min: 1, max: 1 }],
    head: [{ id: 'tuskFang', min: 1, max: 1 }],
    tail: [{ id: 'tuskHide', min: 1, max: 1 }],
  },
  silkreaver: {
    shards: 100,
    carve: [{ id: 'silkGland', min: 1, max: 1 }, { id: 'chitin', p: 0.8 }],
    capture: [{ id: 'silkGland', min: 1, max: 2 }, { id: 'chitin', min: 1, max: 1 }],
    head: [{ id: 'silkGland', min: 1, max: 1 }],
    tail: [{ id: 'chitin', min: 1, max: 1 }],
  },
  embercrest: {
    shards: 150,
    carve: [{ id: 'emberScale', min: 1, max: 2 }, { id: 'crestHorn', p: 0.55 }],
    capture: [{ id: 'emberScale', min: 2, max: 2 }, { id: 'crestHorn', min: 1, max: 1 }],
    head: [{ id: 'crestHorn', min: 1, max: 1 }],
    tail: [{ id: 'emberScale', min: 1, max: 1 }],
  },
  stormspine: {
    shards: 220,
    carve: [{ id: 'stormFin', min: 1, max: 2 }, { id: 'coilCore', p: 0.5 }],
    capture: [{ id: 'stormFin', min: 1, max: 2 }, { id: 'coilCore', min: 1, max: 1 }],
    head: [{ id: 'coilCore', min: 1, max: 1 }],
    tail: [{ id: 'stormFin', min: 1, max: 1 }],
  },
};

function rollEntry(rng, entry) {
  if (entry.p != null && rng() > entry.p) return null;
  const min = entry.min ?? 1;
  const max = entry.max ?? min;
  const n = min + Math.floor(rng() * (max - min + 1));
  return n > 0 ? { id: entry.id, n } : null;
}

export function rollTable(rng, table) {
  const out = {};
  for (const entry of table || []) {
    const got = rollEntry(rng, entry);
    if (got) out[got.id] = (out[got.id] || 0) + got.n;
  }
  return out;
}

export function addParts(bag, extra) {
  const parts = { ...(bag || {}) };
  for (const [k, n] of Object.entries(extra || {})) parts[k] = (parts[k] || 0) + n;
  return parts;
}

export const MONSTERS = {
  tuskbane: {
    id: 'tuskbane', name: 'Tuskbane', title: 'the Bristle Boar',
    hp: 2200, speed: 4.3, radius: 1.35,
    home: { x: -30, z: 20 }, nest: { x: 34, z: 12 },
    weakness: 'fire', enrageAt: 0.5, fleeAt: 0.3, captureAt: 0.22,
    detect: 15, prefer: [1.8, 3.4],
    parts: { head: 0.24, tail: 0.18 },
    color: '#8d5b34',
    moves: [
      { id: 'charge', name: 'Bristle Charge', windup: 0.8, active: 0.6, recover: 0.72, damage: 30, shape: 'line', length: 3.4, width: 1.6, lunge: 13.5, min: 3.2, max: 16, weight: 3 },
      { id: 'sweep', name: 'Tusk Sweep', windup: 0.5, active: 0.28, recover: 0.48, damage: 20, shape: 'arc', range: 3.5, arc: 2.5, min: 0, max: 3.8, weight: 3 },
      { id: 'stomp', name: 'Ground Stomp', windup: 0.58, active: 0.22, recover: 0.5, damage: 16, shape: 'circle', range: 2.7, min: 0, max: 4.2, weight: 2 },
    ],
  },
  silkreaver: {
    id: 'silkreaver', name: 'Silkreaver', title: 'the Hollow Weaver',
    hp: 2600, speed: 4.6, radius: 1.45,
    home: { x: 32, z: 6 }, nest: { x: 18, z: -22 },
    weakness: 'fire', enrageAt: 0.48, fleeAt: 0.3, captureAt: 0.22,
    detect: 16, prefer: [6, 11],
    parts: { head: 0.22, tail: 0.2 },
    color: '#3e6a48',
    moves: [
      { id: 'spit', name: 'Web Spit', windup: 0.62, active: 0.2, recover: 0.55, damage: 12, shape: 'zone', range: 3.1, slow: 0.45, life: 6, min: 5, max: 16, weight: 3 },
      { id: 'leap', name: 'Pouncing Leap', windup: 0.58, active: 0.38, recover: 0.5, damage: 22, shape: 'leap', range: 2.5, min: 3, max: 14, weight: 3 },
      { id: 'bite', name: 'Fang Snip', windup: 0.36, active: 0.2, recover: 0.36, damage: 15, shape: 'arc', range: 3.3, arc: 1.4, min: 0, max: 3.6, weight: 2 },
    ],
  },
  embercrest: {
    id: 'embercrest', name: 'Embercrest', title: 'the Ridge Wyvern',
    hp: 3400, speed: 4.8, radius: 1.55,
    home: { x: 14, z: -26 }, nest: { x: -14, z: -32 },
    weakness: 'thunder', enrageAt: 0.42, fleeAt: 0.28, captureAt: 0.2,
    detect: 17, prefer: [5.5, 10],
    parts: { head: 0.22, tail: 0.2 },
    color: '#a84828',
    moves: [
      { id: 'fireball', name: 'Cinder Loft', windup: 0.72, active: 0.25, recover: 0.6, damage: 22, shape: 'bolt', speed: 13, radius: 0.55, min: 4, max: 18, weight: 3 },
      { id: 'tail', name: 'Tail Sweep', windup: 0.55, active: 0.3, recover: 0.55, damage: 24, shape: 'arc', range: 4.2, arc: 2.2, behind: true, min: 0, max: 4.6, weight: 2 },
      { id: 'slam', name: 'Wing Slam', windup: 0.85, active: 0.25, recover: 0.7, damage: 26, shape: 'circle', range: 3.6, min: 0, max: 6, weight: 2 },
    ],
  },
  stormspine: {
    id: 'stormspine', name: 'Stormspine', title: 'the Coil Elder',
    hp: 4800, speed: 5.1, radius: 1.9,
    home: { x: -16, z: -36 }, nest: { x: -24, z: -40 },
    weakness: 'fire', enrageAt: 0.6, fleeAt: 0.26, captureAt: 0.18,
    detect: 18, prefer: [4, 9], twoPhase: true,
    parts: { head: 0.2, tail: 0.22 },
    color: '#2e4a6e',
    moves: [
      { id: 'lightning', name: 'Crown Strike', windup: 0.95, active: 0.7, recover: 0.6, damage: 22, shape: 'strike', range: 2.35, min: 0, max: 18, weight: 3 },
      { id: 'coil', name: 'Coil Dash', windup: 0.62, active: 0.5, recover: 0.6, damage: 28, shape: 'line', length: 3.6, width: 1.7, lunge: 14, min: 3, max: 16, weight: 2 },
      { id: 'orbs', name: 'Static Orbs', windup: 0.7, active: 0.3, recover: 0.65, damage: 14, shape: 'orbs', speed: 7.5, radius: 0.5, min: 3, max: 16, weight: 2 },
    ],
  },
};

export const QUESTS = [
  { id: 'q1', name: 'Tusks in the Meadow', rank: 'Low', stars: 1, target: 'tuskbane', time: 20 * 60, brief: 'A bristle boar is rutting the Thorn Meadow. Hunt it.' },
  { id: 'q2', name: 'Webs Over the Hollow', rank: 'Low', stars: 2, target: 'silkreaver', time: 20 * 60, brief: 'Silkreaver has webbed the Moss Hollow paths. Hunt it.' },
  { id: 'q3', name: 'Ember on the Ridge', rank: 'High', stars: 3, target: 'embercrest', time: 25 * 60, brief: 'Embercrest nests on Cinder Ridge. Hunt it.' },
  { id: 'q4', name: 'The Storm That Coils', rank: 'High', stars: 5, target: 'stormspine', time: 25 * 60, brief: 'Stormspine circles the Storm Crown. Hunt the elder.' },
];

export function questById(id) {
  return QUESTS.find(q => q.id === id) || QUESTS[0];
}

export function questUnlocked(save, questId) {
  const idx = QUESTS.findIndex(q => q.id === questId);
  if (idx <= 0) return true;
  const prev = QUESTS[idx - 1].id;
  return (save?.questsCleared || []).includes(prev);
}

export function isCapturable(hp, maxHp, threshold = 0.22) {
  return hp > 0 && hp <= maxHp * threshold;
}

export function shouldFlee(hp, maxHp, threshold, alreadyFled) {
  return !alreadyFled && hp > 0 && hp <= maxHp * threshold;
}

export function enrageLevel(monsterId, hp, maxHp) {
  if (!(hp > 0)) return 0;
  if (monsterId === 'stormspine') {
    if (hp <= maxHp * 0.3) return 2;
    if (hp <= maxHp * 0.6) return 1;
    return 0;
  }
  const def = MONSTERS[monsterId];
  if (!def) return 0;
  return hp <= maxHp * def.enrageAt ? 1 : 0;
}

export function endemicBuff(counts) {
  const c = counts || {};
  const n = (k) => clamp(c[k] | 0, 0, 2);
  return {
    hp: n('verdant') * 15,
    stam: n('amber') * 18,
    atk: 1 + n('crimson') * 0.06,
  };
}

export function collectEndemic(counts, kind) {
  if (!['verdant', 'amber', 'crimson'].includes(kind)) return null;
  if ((counts?.[kind] | 0) >= 2) return null;
  return { ...(counts || {}), [kind]: (counts?.[kind] | 0) + 1 };
}

// ---------------------------------------------------------------------------
// Save, crafting, shop, rewards
// ---------------------------------------------------------------------------

export function defaultSave() {
  return {
    version: 2,
    shards: 60,
    parts: {},
    weapon: 'longblade',
    weaponTier: { longblade: 0, cleaver: 0, fangs: 0 },
    armorTier: 0,
    meal: 'hearty',
    pouch: { draught: 12, strong: 4, trap: 4, tranq: 10, ration: 6 },
    questsCleared: [],
    stats: { hunts: 0, captures: 0, slays: 0, faints: 0, breaks: 0, bestTime: {} },
    settings: { quality: 'medium', volume: 0.7, muted: false, sensitivity: 1, shake: true },
  };
}

export function migrateOldSave(old) {
  const base = defaultSave();
  if (!old || typeof old !== 'object') return base;
  const num = (v) => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const cleared = [];
  const hunts = num(old.huntsCleared);
  if (hunts >= 1 || num(old.unlockedHunt) >= 1) cleared.push('q1');
  if (hunts >= 2 || num(old.unlockedHunt) >= 2) cleared.push('q2');
  if (hunts >= 4 || num(old.unlockedHunt) >= 4) cleared.push('q3');
  if (hunts >= 8) cleared.push('q4');
  base.questsCleared = cleared;
  base.shards = clamp(num(old.materials) * 8 + Math.floor(num(old.bestScore) / 20), 0, 99999);
  base.weaponTier.longblade = clamp(num(old.bladeTier), 0, 4);
  base.weaponTier.fangs = clamp(num(old.bowTier), 0, 4);
  base.armorTier = clamp(num(old.armorTier), 0, 4);
  if (old.weaponType === 'bow') base.weapon = 'fangs';
  base.stats.hunts = hunts;
  base.stats.captures = num(old.captures);
  base.stats.faints = num(old.faints);
  base.stats.breaks = num(old.partBreaks);
  base.settings.muted = old.muted === true;
  if (old.options && typeof old.options === 'object') {
    if (['low', 'medium', 'high'].includes(old.options.quality)) base.settings.quality = old.options.quality;
    if (Number.isFinite(old.options.sfxVolume)) base.settings.volume = clamp(old.options.sfxVolume / 100, 0, 1);
  }
  // A handful of starter parts so a migrated hunter can still visit the forge.
  if (num(old.materials) > 0) {
    base.parts.tuskHide = Math.min(6, 1 + Math.floor(num(old.materials) / 4));
  }
  return base;
}

export function mergeSave(raw) {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  let src = raw;
  if (src.version !== 2 && (src.bladeTier != null || src.huntsCleared != null || src.unlockedHunt != null || src.weaponType != null)) {
    src = migrateOldSave(src);
  }
  const num = (v, lo, hi, fb) => (Number.isFinite(v) ? clamp(Math.floor(v), lo, hi) : fb);
  d.shards = num(src.shards, 0, 999999, 0);
  d.weapon = WEAPON_IDS.includes(src.weapon) ? src.weapon : 'longblade';
  d.armorTier = num(src.armorTier, 0, 4, 0);
  d.meal = MEALS.some(m => m.id === src.meal) ? src.meal : 'hearty';
  const wt = src.weaponTier || {};
  for (const id of WEAPON_IDS) d.weaponTier[id] = num(wt[id], 0, 4, 0);
  if (src.parts && typeof src.parts === 'object') {
    for (const id of Object.keys(MATERIALS)) d.parts[id] = num(src.parts[id], 0, 999, 0);
  }
  if (src.pouch && typeof src.pouch === 'object') {
    for (const id of Object.keys(d.pouch)) d.pouch[id] = num(src.pouch[id], 0, 99, d.pouch[id]);
    // Keep any valid item key the default pouch knows.
    for (const id of ['draught', 'strong', 'trap', 'tranq', 'ration']) {
      if (src.pouch[id] != null) d.pouch[id] = num(src.pouch[id], 0, 99, 0);
    }
  }
  if (Array.isArray(src.questsCleared)) {
    d.questsCleared = QUESTS.map(q => q.id).filter(id => src.questsCleared.includes(id));
  }
  const st = src.stats || {};
  d.stats.hunts = num(st.hunts, 0, 99999, 0);
  d.stats.captures = num(st.captures, 0, 99999, 0);
  d.stats.slays = num(st.slays, 0, 99999, 0);
  d.stats.faints = num(st.faints, 0, 99999, 0);
  d.stats.breaks = num(st.breaks, 0, 99999, 0);
  d.stats.bestTime = {};
  if (st.bestTime && typeof st.bestTime === 'object') {
    for (const q of QUESTS) {
      if (Number.isFinite(st.bestTime[q.id])) d.stats.bestTime[q.id] = clamp(st.bestTime[q.id], 1, 9999);
    }
  }
  const set = src.settings || {};
  if (['low', 'medium', 'high'].includes(set.quality)) d.settings.quality = set.quality;
  if (Number.isFinite(set.volume)) d.settings.volume = clamp(set.volume, 0, 1);
  d.settings.muted = set.muted === true;
  if (Number.isFinite(set.sensitivity)) d.settings.sensitivity = clamp(set.sensitivity, 0.4, 2);
  d.settings.shake = set.shake !== false;
  d.version = 2;
  return d;
}

function storageOr(storage) {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* private mode */ }
  return null;
}

export function loadSave(storage) {
  const s = storageOr(storage);
  if (!s) return defaultSave();
  let raw = null;
  try { raw = JSON.parse(s.getItem(SAVE_KEY)); } catch { raw = null; }
  if (!raw) {
    try {
      const old = JSON.parse(s.getItem(OLD_SAVE_KEY));
      if (old && typeof old === 'object') raw = old;
    } catch { /* ignore broken legacy saves */ }
  }
  return mergeSave(raw);
}

export function persistSave(save, storage) {
  const s = storageOr(storage);
  if (!s) return false;
  try {
    s.setItem(SAVE_KEY, JSON.stringify(mergeSave(save)));
    return true;
  } catch {
    return false;
  }
}

function pay(save, cost) {
  if (!cost) return null;
  if ((save.shards | 0) < cost.shards) return null;
  for (const [id, n] of Object.entries(cost.parts || {})) {
    if ((save.parts?.[id] | 0) < n) return null;
  }
  const next = {
    ...save,
    shards: save.shards - cost.shards,
    parts: { ...save.parts },
    weaponTier: { ...save.weaponTier },
    stats: { ...save.stats, bestTime: { ...save.stats.bestTime } },
    pouch: { ...save.pouch },
    settings: { ...save.settings },
    questsCleared: [...save.questsCleared],
  };
  for (const [id, n] of Object.entries(cost.parts || {})) next.parts[id] -= n;
  return next;
}

export function craftCost(kind, tier) {
  const table = kind === 'armor' ? ARMOR_COST : UPGRADE_COST;
  if (tier < 0 || tier >= table.length - 1) return null;
  return table[tier + 1];
}

export function applyCraft(save, kind, weaponId) {
  if (kind === 'armor') {
    const cost = craftCost('armor', save.armorTier);
    const next = pay(save, cost);
    if (!next) return null;
    next.armorTier += 1;
    return next;
  }
  const id = WEAPON_IDS.includes(weaponId) ? weaponId : save.weapon;
  const cost = craftCost('weapon', save.weaponTier[id]);
  const next = pay(save, cost);
  if (!next) return null;
  next.weaponTier[id] += 1;
  next.weapon = id;
  return next;
}

export function equipWeapon(save, weaponId) {
  if (!WEAPON_IDS.includes(weaponId)) return save;
  return { ...save, weapon: weaponId };
}

export function buyItem(save, itemId) {
  const item = ITEMS[itemId];
  if (!item || itemId === 'whetstone') return null;
  if ((save.shards | 0) < item.price) return null;
  return {
    ...save,
    shards: save.shards - item.price,
    pouch: { ...save.pouch, [itemId]: (save.pouch[itemId] | 0) + 1 },
    parts: { ...save.parts },
    weaponTier: { ...save.weaponTier },
    stats: { ...save.stats, bestTime: { ...save.stats.bestTime } },
    settings: { ...save.settings },
    questsCleared: [...(save.questsCleared || [])],
  };
}

export function setMeal(save, mealId) {
  if (!MEALS.some(m => m.id === mealId)) return save;
  return { ...save, meal: mealId };
}

/** Take a field kit out of the chest. Leftovers are refunded when the quest ends. */
export function pullKit(save) {
  const pouch = { ...save.pouch };
  const kit = {};
  for (const [k, n] of Object.entries(KIT)) {
    const have = pouch[k] | 0;
    const take = Math.min(have, n);
    kit[k] = take;
    pouch[k] = have - take;
  }
  return { save: { ...save, pouch }, kit };
}

export function refundKit(save, kit) {
  const pouch = { ...save.pouch };
  for (const [k, n] of Object.entries(kit || {})) pouch[k] = Math.min(99, (pouch[k] | 0) + Math.max(0, n | 0));
  return { ...save, pouch };
}

export function computeRewards(monsterId, { captured = false, breaks = {}, carves = 0, seed = 1 } = {}) {
  const table = LOOT[monsterId] || LOOT.tuskbane;
  const rng = makeRng(seed);
  let parts = {};
  const source = captured ? table.capture : table.carve;
  // Captures skip carving; slays roll once per carve the hunter finished, minimum 1.
  const rolls = captured ? 1 : Math.max(1, carves | 0);
  for (let i = 0; i < rolls; i++) parts = addParts(parts, rollTable(rng, source));
  if (breaks.head) parts = addParts(parts, rollTable(rng, table.head));
  if (breaks.tail) parts = addParts(parts, rollTable(rng, table.tail));
  const shards = table.shards + (captured ? 30 : 0) + (breaks.head ? 10 : 0) + (breaks.tail ? 10 : 0);
  return { parts, shards, captured };
}

export function grantRewards(save, questId, rewards, { time = 0, faints = 0, captured = false, breaks = 0 } = {}) {
  const next = {
    ...save,
    parts: addParts(save.parts, rewards?.parts),
    shards: (save.shards | 0) + (rewards?.shards | 0),
    pouch: { ...save.pouch },
    weaponTier: { ...save.weaponTier },
    stats: { ...save.stats, bestTime: { ...(save.stats?.bestTime || {}) } },
    settings: { ...save.settings },
    questsCleared: [...(save.questsCleared || [])],
  };
  if (questId && !next.questsCleared.includes(questId)) next.questsCleared.push(questId);
  next.stats.hunts += 1;
  if (captured) next.stats.captures += 1;
  else next.stats.slays += 1;
  next.stats.faints += Math.max(0, faints | 0);
  next.stats.breaks += Math.max(0, breaks | 0);
  if (questId && time > 0) {
    const prev = next.stats.bestTime[questId];
    if (!prev || time < prev) next.stats.bestTime[questId] = Math.round(time);
  }
  return mergeSave(next);
}

export function craftDraught(save) {
  if ((save.parts?.herb | 0) < 1) return null;
  return buyItem({ ...save, shards: save.shards + ITEMS.draught.price, parts: { ...save.parts, herb: save.parts.herb - 1 } }, 'draught');
}

export const QUALITY = {
  low: { pixelRatio: 1, shadows: false, grass: 220, trees: 16 },
  medium: { pixelRatio: 1.25, shadows: true, grass: 720, trees: 28 },
  high: { pixelRatio: 1.5, shadows: true, grass: 1200, trees: 34 },
};

export function qualityOf(id) {
  return QUALITY[id] || QUALITY.medium;
}
