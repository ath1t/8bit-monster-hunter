// Monster Hunter 3D — pure game logic.
// No DOM, no canvas: importable by index.html (browser) and tests/smoke.mjs (Node).
// Original monsters/weapons; no copyrighted assets or names.

export const WEAPON_TYPES = ['blade', 'bow'];

export const MONSTERS = [
  { id: 'bristleback', name: 'Bristleback', title: 'the Charging Boar', hp: 220, speed: 62, radius: 34, contactDamage: 10, enrages: false, weakness: 'fire', biome: 'meadow' },
  { id: 'venomloom', name: 'Venomloom', title: 'the Web Spider', hp: 340, speed: 74, radius: 36, contactDamage: 12, enrages: false, weakness: 'thunder', biome: 'mistwood' },
  { id: 'cindermaw', name: 'Cindermaw', title: 'the Ember Wyvern', hp: 560, speed: 82, radius: 46, contactDamage: 16, enrages: true, weakness: 'ice', biome: 'ember' },
  { id: 'stormcoil', name: 'Stormcoil', title: 'the Electric Serpent', hp: 760, speed: 96, radius: 42, contactDamage: 18, enrages: true, weakness: 'fire', biome: 'storm' },
  { id: 'frosthorn', name: 'Frosthorn', title: 'the Ice Mammoth', hp: 980, speed: 66, radius: 52, contactDamage: 20, enrages: true, weakness: 'fire', biome: 'snowfield' },
  { id: 'mirejaw', name: 'Mirejaw', title: 'the Swamp Crocodile', hp: 1180, speed: 78, radius: 50, contactDamage: 22, enrages: true, weakness: 'thunder', biome: 'swamp' },
  { id: 'duneveil', name: 'Duneveil', title: 'the Desert Sand Serpent', hp: 1420, speed: 104, radius: 46, contactDamage: 24, enrages: true, weakness: 'ice', biome: 'desert' },
  { id: 'ashlord', name: 'Ashlord', title: 'the Volcanic Elder Dragon', hp: 1850, speed: 88, radius: 56, contactDamage: 28, enrages: true, weakness: 'ice', biome: 'volcano' },
];

export const BLADES = [
  { name: 'Hunter Blade', damage: 16 },
  { name: 'Bristle Blade', damage: 22 },
  { name: 'Venom Edge', damage: 29 },
  { name: 'Ember Fang', damage: 38 },
  { name: 'Storm Reaver', damage: 48 },
  { name: 'Frostbite Greatblade', damage: 58 },
  { name: 'Duneveil Fangblade', damage: 70 },
  { name: 'Ashlord Dragonslayer', damage: 84 },
];

export const BOWS = [
  { name: 'Hunter Bow', damage: 12 },
  { name: 'Bristle Bow', damage: 17 },
  { name: 'Venomstring', damage: 23 },
  { name: 'Ember Bow', damage: 30 },
  { name: 'Stormstring', damage: 39 },
  { name: 'Frosthorn Longbow', damage: 47 },
  { name: 'Mirejaw Recurve', damage: 57 },
  { name: 'Ashlord Wingbow', damage: 69 },
];

export const ARMORS = [
  { name: 'Leather Set', defense: 0 },
  { name: 'Bristle Set', defense: 3 },
  { name: 'Chitin Set', defense: 6 },
  { name: 'Ember Scale Set', defense: 10 },
  { name: 'Stormcoil Set', defense: 14 },
  { name: 'Frosthorn Parka Set', defense: 18 },
  { name: 'Duneveil Shroud Set', defense: 23 },
  { name: 'Ashlord Elder Set', defense: 29 },
];

export const ELEMENT_TYPES = ['fire', 'ice', 'thunder'];

/** Weapon element upgrade track: power = bonus damage vs a weak monster. */
export const ELEMENTS = [
  { name: 'No Element', power: 0 },
  { name: 'Element I', power: 5 },
  { name: 'Element II', power: 9 },
  { name: 'Element III', power: 14 },
  { name: 'Element IV', power: 20 },
  { name: 'Element V', power: 27 },
  { name: 'Element VI', power: 35 },
  { name: 'Element VII', power: 45 },
];

export const HUNTER = {
  maxHp: 100, maxStamina: 100, speed: 210, radius: 16,
  lightStamina: 12, heavyStamina: 26, rollStamina: 22,
  bowShotStamina: 8, bowChargeStamina: 30,
  rollDuration: 0.38, rollIFrames: 0.35,
  potionHeal: 40, potionsPerHunt: 3,
};

const LOOT = {
  bristleback: { materials: 3, parts: ['Bristleback Hide', 'Cracked Tusk'] },
  venomloom: { materials: 4, parts: ['Venom Sac', 'Silk Gland', 'Chitin Plate'] },
  cindermaw: { materials: 6, parts: ['Ember Scale', 'Wyvern Fang', 'Cinder Core'] },
  stormcoil: { materials: 8, parts: ['Storm Scale', 'Coil Fang', 'Static Core'] },
  frosthorn: { materials: 10, parts: ['Frosthorn Tusk', 'Glacier Pelt', 'Ice Core'] },
  mirejaw: { materials: 12, parts: ['Mirejaw Fang', 'Swamp Scale', 'Murk Gland'] },
  duneveil: { materials: 14, parts: ['Duneveil Scale', 'Sand Pearl', 'Veil Fin'] },
  ashlord: { materials: 18, parts: ['Ashlord Horn', 'Elder Scale', 'Magma Heart'] },
};

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const tierTable = (type) => (type === 'bow' ? BOWS : BLADES);

/**
 * Damage of one hunter hit.
 * Blade: heavy = 1.8x. Bow: light = quick arrow; heavy = charged shot,
 * scaling 1.2x (tap) to 2.6x (full charge), charge clamped to 0..1.
 */
export function calcDamage(weaponType, tier, heavy, charge = 0) {
  const table = tierTable(weaponType);
  const base = table[clamp(tier | 0, 0, table.length - 1)].damage;
  if (!heavy) return base;
  if (weaponType === 'bow') return Math.round(base * (1.2 + 1.4 * clamp(charge, 0, 1)));
  return Math.round(base * 1.8);
}

/** Arrow speed (px/s): charged arrows fly faster and straighter. */
export function arrowSpeed(charge = 0) {
  return Math.round(460 + 340 * clamp(charge, 0, 1));
}

/** Damage the hunter takes after armor, always at least 1. */
export function monsterDamage(raw, armorTier) {
  const def = ARMORS[clamp(armorTier | 0, 0, ARMORS.length - 1)].defense;
  return Math.max(1, Math.round(raw - def));
}

/** Lightning-strike telegraph: full damage inside the circle, none outside. */
export function lightningDamage(distance, radius, base) {
  return distance <= radius ? base : 0;
}

export function spendStamina(stamina, cost) {
  return stamina >= cost ? { stamina: stamina - cost, ok: true } : { stamina, ok: false };
}

export function regenStamina(stamina, max, dt, delayRemaining, rate = 34) {
  if (delayRemaining > 0) return stamina;
  return clamp(stamina + rate * dt, 0, max);
}

/** True while inside the dodge-roll i-frame window. */
export function isInvulnerable(rollElapsed, iFrameWindow = HUNTER.rollIFrames) {
  return rollElapsed >= 0 && rollElapsed <= iFrameWindow;
}

export function usePotion(hp, maxHp, potions) {
  if (potions <= 0 || hp >= maxHp) return { hp, potions, ok: false };
  return { hp: clamp(hp + HUNTER.potionHeal, 0, maxHp), potions: potions - 1, ok: true };
}

export function lootFor(monsterId) {
  const loot = LOOT[monsterId];
  return loot ? { materials: loot.materials, parts: [...loot.parts] } : { materials: 1, parts: ['Monster Scrap'] };
}

const TRACKS = {
  blade: { table: BLADES, key: 'bladeTier', baseCost: 2 },
  bow: { table: BOWS, key: 'bowTier', baseCost: 2 },
  armor: { table: ARMORS, key: 'armorTier', baseCost: 2 },
  element: { table: ELEMENTS, key: 'elementTier', baseCost: 3 },
};

/** Material cost to go from `tier` to tier+1, or null at max tier. */
export function upgradeCost(kind, tier) {
  const track = TRACKS[kind];
  if (!track || tier >= track.table.length - 1) return null;
  return track.baseCost + tier * 2;
}

export function canAfford(save, kind) {
  const track = TRACKS[kind];
  if (!track) return false;
  const cost = upgradeCost(kind, save[track.key]);
  return cost !== null && save.materials >= cost;
}

/** Returns a new save with the upgrade applied, or null if not possible. */
export function applyUpgrade(save, kind) {
  if (!canAfford(save, kind)) return null;
  const track = TRACKS[kind];
  return {
    ...save,
    materials: save.materials - upgradeCost(kind, save[track.key]),
    [track.key]: save[track.key] + 1,
  };
}

/** Hunt score: base by hunt, time bonus, HP bonus. */
export function scoreFor(huntIndex, seconds, hpRemaining) {
  const base = 500 * (huntIndex + 1);
  const timeBonus = Math.max(0, 600 - Math.floor(seconds) * 2);
  return base + timeBonus + Math.max(0, Math.round(hpRemaining)) * 3;
}

export function checkOutcome(hunterHp, monsterHp) {
  if (hunterHp <= 0) return 'lose';
  if (monsterHp <= 0) return 'win';
  return 'fighting';
}

/** Enrage at or below 40% HP (while alive). */
export function isEnraged(hp, maxHp) {
  return hp > 0 && hp <= maxHp * 0.4;
}

/** Index of the hunt after clearing `clearedIndex`, or null = campaign victory. */
export function nextHunt(clearedIndex) {
  return clearedIndex + 1 < MONSTERS.length ? clearedIndex + 1 : null;
}

export function isCampaignComplete(huntsCleared) {
  return huntsCleared >= MONSTERS.length;
}

/** Is `target` inside a melee swing arc from `hunter`? */
export function inSwingArc(hunter, target, range, arcRadians) {
  const dx = target.x - hunter.x, dy = target.y - hunter.y;
  if (Math.hypot(dx, dy) > range) return false;
  let diff = Math.atan2(dy, dx) - hunter.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= arcRadians / 2;
}

export function defaultSave() {
  return {
    bestScore: 0, unlockedHunt: 0, huntsCleared: 0, materials: 0,
    weaponType: 'blade', bladeTier: 0, bowTier: 0, armorTier: 0, muted: false,
    elementType: 'fire', elementTier: 0,
    captures: 0, partBreaks: 0, rides: 0, spiribirds: 0, faints: 0,
    look: { ...DEFAULT_LOOK },
    options: { ...DEFAULT_OPTIONS },
  };
}

/** Validate/clamp an untrusted saved object (e.g. from localStorage). */
export function mergeSave(raw) {
  const s = defaultSave();
  if (!raw || typeof raw !== 'object') return s;
  const num = (v, lo, hi, fallback) => (Number.isFinite(v) ? clamp(Math.floor(v), lo, hi) : fallback);
  s.bestScore = num(raw.bestScore, 0, 9999999, 0);
  s.unlockedHunt = num(raw.unlockedHunt, 0, MONSTERS.length - 1, 0);
  s.huntsCleared = num(raw.huntsCleared, 0, MONSTERS.length, 0);
  s.materials = num(raw.materials, 0, 9999, 0);
  s.bladeTier = num(raw.bladeTier, 0, BLADES.length - 1, 0);
  s.bowTier = num(raw.bowTier, 0, BOWS.length - 1, 0);
  s.armorTier = num(raw.armorTier, 0, ARMORS.length - 1, 0);
  s.weaponType = WEAPON_TYPES.includes(raw.weaponType) ? raw.weaponType : 'blade';
  s.elementTier = num(raw.elementTier, 0, ELEMENTS.length - 1, 0);
  s.elementType = ELEMENT_TYPES.includes(raw.elementType) ? raw.elementType : 'fire';
  s.muted = raw.muted === true;
  s.captures = num(raw.captures, 0, 99999, 0);
  s.rides = num(raw.rides, 0, 99999, 0);
  s.spiribirds = num(raw.spiribirds, 0, 999999, 0);
  s.faints = num(raw.faints, 0, 99999, 0);
  s.partBreaks = num(raw.partBreaks, 0, 99999, 0);
  s.look = mergeLook(raw.look);
  s.options = mergeOptions(raw.options);
  return s;
}

// ---------- v0.3: Monster Hunter-inspired systems (original implementation) ----------

/** Bonus elemental damage: full power vs the monster's weakness, a third otherwise. */
export function elementalBonus(elementType, elementTier, monsterWeakness) {
  const power = ELEMENTS[clamp(elementTier | 0, 0, ELEMENTS.length - 1)].power;
  if (power === 0 || !ELEMENT_TYPES.includes(elementType)) return 0;
  return elementType === monsterWeakness ? power : Math.ceil(power / 3);
}

// --- part breaks: head and tail have their own HP pools ---
export const PART_FRACTIONS = { head: 0.25, tail: 0.2 };
export const PART_BONUS_MATERIALS = { head: 1, tail: 2 };

export function partMaxHp(monsterMaxHp, part) {
  return Math.max(1, Math.round(monsterMaxHp * (PART_FRACTIONS[part] ?? 0.25)));
}

/** Which part a hit lands on, from the angle of the hit point around the monster. */
export function partHitZone(monsterAngle, hitAngle) {
  let diff = hitAngle - monsterAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= Math.PI / 3) return 'head';
  if (Math.abs(diff) >= (2 * Math.PI) / 3) return 'tail';
  return 'body';
}

/** Apply damage to a part pool. Returns the new pool and whether it just broke. */
export function damagePart(partHp, amount) {
  const hp = Math.max(0, partHp - amount);
  return { hp, broken: hp <= 0, justBroken: partHp > 0 && hp <= 0 };
}

/** A broken tail weakens tail-driven attacks (tail sweep, coiling dash). */
export function tailAttackFactor(tailBroken) { return tailBroken ? 0.5 : 1; }

// --- capture: monsters limp and can be captured below 15% HP ---
export const CAPTURE_THRESHOLD = 0.15;
export const CAPTURE_KITS_PER_HUNT = 2;

export function isCapturable(hp, maxHp) {
  return hp > 0 && hp <= maxHp * CAPTURE_THRESHOLD;
}
/** Limping = capturable: slower movement, longer attack cooldowns. */
export function isLimping(hp, maxHp) { return isCapturable(hp, maxHp); }
export function limpSpeedFactor(hp, maxHp) { return isLimping(hp, maxHp) ? 0.55 : 1; }

/** Capturing pays better than slaying: bonus score and materials. */
export function captureBonus(huntIndex) {
  return { score: 300 + huntIndex * 150, materials: 2 };
}

// --- pre-hunt meal buffs (one per hunt) ---
export const MEALS = [
  { id: 'hp', name: 'Hearty Dango Skewers', desc: '+30 max HP' },
  { id: 'attack', name: 'Fierce Dango Skewers', desc: '+15% attack' },
  { id: 'stamina', name: 'Runner Dango Skewers', desc: '+40 max stamina' },
];

export function mealBuff(mealId) {
  switch (mealId) {
    case 'hp': return { maxHpBonus: 30, attackMul: 1, staminaBonus: 0 };
    case 'attack': return { maxHpBonus: 0, attackMul: 1.15, staminaBonus: 0 };
    case 'stamina': return { maxHpBonus: 0, attackMul: 1, staminaBonus: 40 };
    default: return { maxHpBonus: 0, attackMul: 1, staminaBonus: 0 };
  }
}

// --- sharpness: depletes on hits, damage falls off, whetstone restores ---
export const SHARPNESS = { max: 100, perHit: 4, perHeavyHit: 6, whetstoneDuration: 1.6 };

export function sharpnessTier(value) {
  if (value >= 60) return 'sharp';
  if (value >= 30) return 'dull';
  return 'blunt';
}
export function sharpnessMultiplier(value) {
  const tier = sharpnessTier(clamp(value, 0, SHARPNESS.max));
  return tier === 'sharp' ? 1 : tier === 'dull' ? 0.85 : 0.65;
}
export function depleteSharpness(value, heavy) {
  return clamp(value - (heavy ? SHARPNESS.perHeavyHit : SHARPNESS.perHit), 0, SHARPNESS.max);
}

// --- flash bomb: stuns/interrupts; weaker if the monster is not facing you ---
export const FLASH_BOMBS_PER_HUNT = 2;

export function flashStunDuration(facingHunter, enraged) {
  const base = facingHunter ? 3 : 1.2;
  return enraged ? base * 0.7 : base;
}

// --- companion cat ---
export const COMPANION = { pokeDamage: 4, pokeCooldown: 2.4, healAmount: 12, healCooldown: 18, healBelowFraction: 0.6 };

export function shouldCompanionHeal(hunterHp, hunterMaxHp, healCooldownRemaining) {
  return healCooldownRemaining <= 0 && hunterHp > 0 &&
    hunterHp < hunterMaxHp * COMPANION.healBelowFraction;
}

// ---------- v0.5: eight hunts, customization, hunter record ----------

/** Ashlord-style two-phase enrage: phase 1 <=65% HP, phase 2 <=35% HP. */
export function enragePhase(hp, maxHp, twoPhase = false) {
  if (hp <= 0) return 0;
  if (twoPhase) return hp <= maxHp * 0.35 ? 2 : hp <= maxHp * 0.65 ? 1 : 0;
  return isEnraged(hp, maxHp) ? 1 : 0;
}

/** Ground hazards: movement slow factor and tick damage by zone kind. */
export function zoneSlowFactor(kind) {
  return kind === 'web' ? 0.45 : kind === 'murk' ? 0.55 : kind === 'ice' ? 0.75 : 1;
}
export function zoneTickDamage(kind) {
  return kind === 'lava' ? 14 : kind === 'venom' ? 7 : kind === 'ice' ? 4 : 0;
}

// --- character customization options (ids are saved; colors are CSS hex) ---
export const HAIR_STYLES = [
  { id: 'spiky', name: 'Spiky' }, { id: 'long', name: 'Long' }, { id: 'mohawk', name: 'Mohawk' },
];
export const HAIR_COLORS = [
  { id: 'brown', name: 'Brown', color: '#4a3220' }, { id: 'black', name: 'Black', color: '#1c1a18' },
  { id: 'blond', name: 'Blond', color: '#e3b959' }, { id: 'crimson', name: 'Crimson', color: '#a83232' },
  { id: 'teal', name: 'Teal', color: '#1f7a7a' }, { id: 'silver', name: 'Silver', color: '#cfd4d8' },
];
export const ARMOR_COLORS = [
  { id: 'hunter', name: 'Hunter Green', color: '#6b7a52' }, { id: 'crimson', name: 'Crimson', color: '#8a3232' },
  { id: 'azure', name: 'Azure', color: '#2e5f8a' }, { id: 'violet', name: 'Violet', color: '#5c4a72' },
  { id: 'gold', name: 'Gold', color: '#a8862e' }, { id: 'obsidian', name: 'Obsidian', color: '#2b2b30' },
];
export const SCARF_COLORS = [
  { id: 'gold', name: 'Gold', color: '#e8b34b' }, { id: 'crimson', name: 'Crimson', color: '#c23b4e' },
  { id: 'teal', name: 'Teal', color: '#2a9d8f' }, { id: 'violet', name: 'Violet', color: '#7b5ea7' },
  { id: 'white', name: 'White', color: '#f0ead8' },
];
export const MISO_FURS = [
  { id: 'ginger', name: 'Ginger', color: '#e8a04c', color2: '#f2b266' },
  { id: 'grey', name: 'Grey', color: '#8a8d94', color2: '#a9adb5' },
  { id: 'black', name: 'Black', color: '#33302e', color2: '#4a4642' },
  { id: 'cream', name: 'Cream', color: '#e8dcc0', color2: '#f4ecd8' },
  { id: 'calico', name: 'Calico', color: '#c97b4a', color2: '#e8dcc0' },
];
export const DOG_FURS = [
  { id: 'cream', name: 'Cream', color: '#e8d3ae', color2: '#c9a876' },
  { id: 'rust', name: 'Rust', color: '#b4663a', color2: '#8a4a28' },
  { id: 'charcoal', name: 'Charcoal', color: '#3c3a3e', color2: '#5a565e' },
  { id: 'snow', name: 'Snow', color: '#f2eee4', color2: '#d8d2c2' },
  { id: 'indigo', name: 'Indigo', color: '#46506e', color2: '#303a52' },
];
export const DEFAULT_LOOK = {
  hairStyle: 'spiky', hairColor: 'brown', armorColor: 'hunter',
  scarfColor: 'gold', misoFur: 'ginger', misoScarf: 'crimson', dogFur: 'cream',
};
const LOOK_OPTIONS = {
  hairStyle: HAIR_STYLES, hairColor: HAIR_COLORS, armorColor: ARMOR_COLORS,
  scarfColor: SCARF_COLORS, misoFur: MISO_FURS, misoScarf: SCARF_COLORS, dogFur: DOG_FURS,
};
/** Validate a saved look; unknown/missing fields fall back to defaults (old saves migrate). */
export function mergeLook(raw) {
  const look = { ...DEFAULT_LOOK };
  if (!raw || typeof raw !== 'object') return look;
  for (const [key, options] of Object.entries(LOOK_OPTIONS))
    if (options.some(o => o.id === raw[key])) look[key] = raw[key];
  return look;
}
export function lookOption(key, id) {
  return (LOOK_OPTIONS[key] ?? []).find(o => o.id === id) ?? (LOOK_OPTIONS[key] ?? [])[0] ?? null;
}
/** Next option id in a customization list (menu cycling). */
export function nextLookOption(key, id) {
  const options = LOOK_OPTIONS[key] ?? [];
  if (!options.length) return id;
  const i = options.findIndex(o => o.id === id);
  return options[(i + 1) % options.length].id;
}


// ---------- v0.6: Rise-style pillars (original names/systems) ----------
// Style/structure reference only: village hub, wirebug-style silkbind,
// rideable dog buddy, endemic buff birds, monster riding, quest ranks.
// Every name, monster, number and asset here is original.

export const VILLAGE = {
  name: 'Aokaze Village',
  tagline: 'Wind, silk and dango beneath the pine ridge',
  areas: ['Quest Board', 'Canteen', 'Smithy', 'Buddy Plaza', 'Hunter Record'],
};

/** Village Quests 1-4, Hub Quests 5-8. Arena-length timer, 3-faint limit. */
export const FAINT_LIMIT = 3;
export function questInfo(huntIndex) {
  const i = clamp(huntIndex | 0, 0, MONSTERS.length - 1);
  const hub = i >= 4;
  return {
    huntIndex: i,
    board: hub ? 'Hub Quest' : 'Village Quest',
    rank: hub ? i - 3 : i + 1,              // Village 1-4 stars, Hub 1-4 stars
    stars: '★'.repeat((hub ? i - 3 : i + 1)),
    faintLimit: FAINT_LIMIT,
    timeLimitSec: hub ? 600 : 480,          // 8:00 village / 10:00 hub arena quests
    rewardMaterials: lootFor(MONSTERS[i].id).materials,
  };
}
export function questTimeRemaining(huntIndex, elapsedSec) {
  return Math.max(0, questInfo(huntIndex).timeLimitSec - Math.max(0, elapsedSec));
}
export function isQuestTimedOut(huntIndex, elapsedSec) {
  return elapsedSec >= questInfo(huntIndex).timeLimitSec;
}
/** After a faint: revive unless this was the third faint. */
export function faintOutcome(faintsThisQuest) {
  return faintsThisQuest >= FAINT_LIMIT ? 'quest-failed' : 'revive';
}
export function faintScorePenalty(faintsThisQuest) {
  return Math.max(0, faintsThisQuest | 0) * 250;
}
/** Quest-complete reward breakdown (score parts sum to total). */
export function questRewardBreakdown({ huntIndex = 0, seconds = 0, hpRemaining = 0,
  captured = false, partBreaks = 0, faints = 0, materials = 0 } = {}) {
  const base = scoreFor(huntIndex, seconds, hpRemaining);
  const capture = captured ? captureBonus(huntIndex).score : 0;
  const parts = Math.max(0, partBreaks | 0) * 150;
  const penalty = faintScorePenalty(faints);
  return { base, capture, parts, penalty, materials,
    total: Math.max(0, base + capture + parts - penalty) };
}

// --- wirebug-style silkbind: 2 charges, each recharges independently ---
export const WIREBUG = {
  maxCharges: 2, cooldownSec: 6, zipDistance: 230, zipDuration: 0.32,
  wirefallWindowSec: 1.25, knockdownSec: 1.15,
};
export function createWirebugState() {
  return { charges: WIREBUG.maxCharges, cooldowns: [] }; // seconds left per spent charge
}
/** Spend one charge. Returns a NEW state, or null if none available. */
export function spendWirebug(state) {
  if (!state || state.charges <= 0) return null;
  return { charges: state.charges - 1,
    cooldowns: [...(state.cooldowns ?? []), WIREBUG.cooldownSec] };
}
/** Advance recharge timers; finished charges come back (capped). Pure. */
export function tickWirebug(state, dt) {
  const cooldowns = (state?.cooldowns ?? []).map(c => c - Math.max(0, dt));
  const restored = cooldowns.filter(c => c <= 0).length;
  return {
    charges: clamp((state?.charges ?? 0) + restored, 0, WIREBUG.maxCharges),
    cooldowns: cooldowns.filter(c => c > 0),
  };
}
/** Seconds until the next charge returns (0 when full). */
export function wirebugNextCooldown(state) {
  const cds = state?.cooldowns ?? [];
  return cds.length ? Math.max(0, Math.min(...cds)) : 0;
}
/** Wirefall: recover from knockdown only inside the window, with a charge. */
export function canWirefall(knockdownElapsed, charges) {
  return charges > 0 && knockdownElapsed >= 0 && knockdownElapsed <= WIREBUG.wirefallWindowSec;
}
/** Silkbind attack damage: blade lunging slash / bow aerial volley shot. */
export function silkbindDamage(weaponType, tier) {
  const base = calcDamage(weaponType, tier, false);
  return Math.round(base * (weaponType === 'bow' ? 2.1 : 2.4));
}

// --- rideable dog buddy (alongside the cat) ---
export const DOG = {
  name: 'Sora', pokeDamage: 6, pokeCooldown: 3.1,
  mountSpeedFactor: 1.68, mountStaminaFactor: 0.35,
};
export function mountedSpeed(baseSpeed, mounted) {
  return baseSpeed * (mounted ? DOG.mountSpeedFactor : 1);
}

// --- endemic spiribird-style buff birds (temporary, per quest) ---
export const SPIRIBIRDS = [
  { id: 'hp', name: 'Verdant Bird', color: '#57cc5e', desc: '+10 max HP' },
  { id: 'stamina', name: 'Amber Bird', color: '#f2c94c', desc: '+15 max stamina' },
  { id: 'attack', name: 'Crimson Bird', color: '#ef476f', desc: '+5% attack' },
  { id: 'defense', name: 'Tangerine Bird', color: '#ff9a4c', desc: '-5% damage taken' },
];
export const SPIRIBIRD_CAP = 5; // per type, per quest
export function spiribirdBuff(counts = {}) {
  const n = (id) => clamp(counts[id] | 0, 0, SPIRIBIRD_CAP);
  return {
    maxHpBonus: n('hp') * 10,
    staminaBonus: n('stamina') * 15,
    attackMul: 1 + n('attack') * 0.05,
    damageTakenMul: Math.max(0.7, 1 - n('defense') * 0.05),
  };
}
/** Collect one bird. Returns new counts, or null at the per-type cap. */
export function collectSpiribird(counts = {}, id) {
  if (!SPIRIBIRDS.some(b => b.id === id)) return null;
  if ((counts[id] | 0) >= SPIRIBIRD_CAP) return null;
  return { ...counts, [id]: (counts[id] | 0) + 1 };
}

// --- monster riding: silkbind/part damage builds a rideable state ---
export const RIDE = { threshold: 100, durationSec: 6, slamBase: 90, lightHit: 18 };
export function rideGaugeGain(source) {
  return { silkbind: 34, partBreak: 30, flash: 14, heavy: 8, light: 3 }[source] ?? 0;
}
export function addRideGauge(gauge, source) {
  return clamp((gauge ?? 0) + rideGaugeGain(source), 0, RIDE.threshold);
}
export function isRideable(gauge) { return (gauge ?? 0) >= RIDE.threshold; }
/** Final slam damage scales with quest rank; light mounted hits chip away. */
export function rideSlamDamage(huntIndex) {
  return RIDE.slamBase + clamp(huntIndex | 0, 0, MONSTERS.length - 1) * 28;
}

// ---------- v0.7: in-quest start menu + HUD options (original layout) ----------

/** Left tab column of the in-quest start menu, top to bottom. */
export const MENU_TABS = [
  { id: 'pouch', label: 'Item Pouch', icon: '▣' },
  { id: 'equipment', label: 'Equipment', icon: '⚔' },
  { id: 'status', label: 'Status', icon: '♥' },
  { id: 'map', label: 'Map', icon: '◎' },
  { id: 'quest', label: 'Quest Info', icon: '✦' },
  { id: 'options', label: 'Options', icon: '⚙' },
];
export function isMenuTab(id) { return MENU_TABS.some(t => t.id === id); }
/** Cycle the start-menu tab by dir (+1/-1), wrapping; unknown -> first/last. */
export function nextMenuTab(current, dir = 1) {
  const i = MENU_TABS.findIndex(t => t.id === current);
  if (i < 0) return dir < 0 ? MENU_TABS[MENU_TABS.length - 1].id : MENU_TABS[0].id;
  return MENU_TABS[(i + (dir < 0 ? -1 : 1) + MENU_TABS.length) % MENU_TABS.length].id;
}

/** Persisted display options. cameraDistance scales the follow camera. */
export const CAMERA_DISTANCES = [
  { id: 'near', label: 'Near', factor: 0.82 },
  { id: 'normal', label: 'Normal', factor: 1 },
  { id: 'far', label: 'Far', factor: 1.28 },
];
export const DEFAULT_OPTIONS = {
  camera: 'normal', hud: true,
  // v0.8 settings screen
  quality: 'medium', fov: 100, sfxVolume: 80,
  touchSize: 100, touchOpacity: 90,
  damageNumbers: true, minimap: true, monsterBar: true,
  hudScale: 100, fps: false,
};
export function mergeOptions(raw) {
  const o = { ...DEFAULT_OPTIONS };
  if (!raw || typeof raw !== 'object') return o;
  if (CAMERA_DISTANCES.some(c => c.id === raw.camera)) o.camera = raw.camera;
  o.hud = raw.hud !== false;
  if (['low', 'medium', 'high'].includes(raw.quality)) o.quality = raw.quality;
  const pct = (v, lo, hi, fb) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : fb);
  o.fov = pct(raw.fov, 80, 120, DEFAULT_OPTIONS.fov);
  o.sfxVolume = pct(raw.sfxVolume, 0, 100, DEFAULT_OPTIONS.sfxVolume);
  o.touchSize = pct(raw.touchSize, 80, 130, DEFAULT_OPTIONS.touchSize);
  o.touchOpacity = pct(raw.touchOpacity, 40, 100, DEFAULT_OPTIONS.touchOpacity);
  o.hudScale = pct(raw.hudScale, 80, 130, DEFAULT_OPTIONS.hudScale);
  o.damageNumbers = raw.damageNumbers !== false;
  o.minimap = raw.minimap !== false;
  o.monsterBar = raw.monsterBar !== false;
  o.fps = raw.fps === true;
  return o;
}
export function cameraFactor(options) {
  return CAMERA_DISTANCES.find(c => c.id === options?.camera)?.factor ?? 1;
}
export function nextCameraDistance(current) {
  const i = CAMERA_DISTANCES.findIndex(c => c.id === current);
  return CAMERA_DISTANCES[(i + 1) % CAMERA_DISTANCES.length].id;
}

/**
 * 8-slot radial wheel: 4 pouch items on the cardinals, 4 shortcuts on the
 * diagonals (Rise-style radial shortcuts, original labels).
 */
export const RADIAL_SLOTS = [
  { kind: 'item', id: 'potion', label: 'Potion', short: 'POT', icon: '✚' },
  { kind: 'action', id: 'swap', label: 'Swap Weapon', short: 'SWAP', icon: '⇄' },
  { kind: 'item', id: 'flash', label: 'Flash Bomb', short: 'FLSH', icon: '✸' },
  { kind: 'action', id: 'mount', label: 'Mount Buddy', short: 'MOUNT', icon: '♞' },
  { kind: 'item', id: 'capture', label: 'Capture Kit', short: 'CAPT', icon: '◉' },
  { kind: 'action', id: 'silk', label: 'Wirebug Zip', short: 'SILK', icon: '◆' },
  { kind: 'item', id: 'whetstone', label: 'Whetstone', short: 'WHET', icon: '▬' },
  { kind: 'action', id: 'menu', label: 'Start Menu', short: 'MENU', icon: '☰' },
];
export function radialSlot(index) {
  return RADIAL_SLOTS[((index | 0) % RADIAL_SLOTS.length + RADIAL_SLOTS.length) % RADIAL_SLOTS.length];
}

// ---------- v0.8: state-based UI + settings (original layout) ----------

/** Top-level UI states. Exactly one owns the screen at a time. */
export const UI_STATES = ['title', 'village', 'playing', 'paused', 'settings', 'howto', 'loot', 'end'];
export function isUiState(id) { return UI_STATES.includes(id); }

/**
 * UI state machine: uiTransition(state, event) -> next state.
 * Unknown events keep the current state (never throws, never blanks the UI).
 * Settings/howto remember their caller in the app layer; 'back' is resolved
 * there to title/paused, so here it is a no-op self-transition.
 */
const UI_TRANSITIONS = {
  title:    { loaded: 'title', continue: 'village', questBoard: 'village', settings: 'settings', howto: 'howto' },
  village:  { startQuest: 'playing', settings: 'settings', howto: 'howto', title: 'title' },
  playing:  { pause: 'paused', questComplete: 'loot', questEnd: 'end', abandon: 'village' },
  paused:   { resume: 'playing', settings: 'settings', returnVillage: 'village', questMenu: 'paused' },
  settings: { back: 'settings' },
  howto:    { back: 'howto' },
  loot:     { nextQuest: 'playing', returnVillage: 'village' },
  end:      { retry: 'playing', returnVillage: 'village' },
};
export function uiTransition(state, event) {
  if (!isUiState(state)) return 'title';
  return UI_TRANSITIONS[state][event] ?? state;
}

/**
 * What each UI state shows. Core rule (Thio's references): control buttons
 * ONLY while playing; pause shows menu/settings buttons, never controls;
 * title shows its own buttons over the village backdrop.
 */
export function visibleUi(state) {
  const s = isUiState(state) ? state : 'title';
  return {
    controls: s === 'playing',          // joystick + action buttons
    hud: s === 'playing',               // minimal in-quest HUD
    pauseButton: s === 'playing',       // small pause button only
    titleButtons: s === 'title',
    villageHub: s === 'village',
    pauseMenu: s === 'paused',
    settings: s === 'settings',
    howto: s === 'howto',
    headerClutter: false,               // title/meta/fullscreen/mute never overlay play
  };
}

/** Settings categories (left column), top to bottom. */
export const SETTINGS_CATEGORIES = [
  { id: 'graphics', label: 'Graphics' },
  { id: 'audio', label: 'Audio' },
  { id: 'controls', label: 'Controls' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'interface', label: 'Interface' },
];
export function isSettingsCategory(id) { return SETTINGS_CATEGORIES.some(c => c.id === id); }
export function nextSettingsCategory(current, dir = 1) {
  const i = SETTINGS_CATEGORIES.findIndex(c => c.id === current);
  if (i < 0) return dir < 0 ? SETTINGS_CATEGORIES[SETTINGS_CATEGORIES.length - 1].id : SETTINGS_CATEGORIES[0].id;
  return SETTINGS_CATEGORIES[(i + (dir < 0 ? -1 : 1) + SETTINGS_CATEGORIES.length) % SETTINGS_CATEGORIES.length].id;
}

/** Graphics quality presets: pixel-ratio cap, shadow map, particle/ambient scale. */
export const QUALITY_PRESETS = [
  { id: 'low', label: 'Low', pixelRatio: 1, shadowMap: 512, particles: 0.35, ambient: 0.3 },
  { id: 'medium', label: 'Medium', pixelRatio: 1.5, shadowMap: 1024, particles: 0.7, ambient: 0.7 },
  { id: 'high', label: 'High', pixelRatio: 2, shadowMap: 2048, particles: 1, ambient: 1 },
];
export function qualityPreset(id) {
  return QUALITY_PRESETS.find(q => q.id === id) ?? QUALITY_PRESETS[1];
}
export function nextQuality(current) {
  const i = QUALITY_PRESETS.findIndex(q => q.id === current);
  return QUALITY_PRESETS[(i + 1) % QUALITY_PRESETS.length].id;
}

/** FOV slider is a percentage (80–120); factor multiplies the base camera FOV. */
export function fovFactor(options) { return clamp((options?.fov ?? 100) / 100, 0.8, 1.2); }

// ---------- v0.9: MOBA-style touch controls (original layout) ----------

/**
 * Floating-joystick vector: dx/dy are thumb offset from the stick origin,
 * radius is the stick travel radius. Returns a clamped unit-ish vector with
 * a deadzone; magnitude is rescaled so movement starts smoothly past it.
 */
export function joystickVector(dx, dy, radius, deadzone = 0.14) {
  const r = Math.max(1, radius || 1);
  const dz = clamp(deadzone, 0, 0.9);
  let x = (dx || 0) / r, y = (dy || 0) / r;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  const mag = Math.min(1, len);
  if (mag <= dz) return { x: 0, y: 0, magnitude: 0, active: false };
  const scaled = (mag - dz) / (1 - dz);
  const ux = x / mag, uy = y / mag;
  return { x: ux * scaled, y: uy * scaled, magnitude: scaled, active: true };
}

/** Remaining-cooldown fraction 0..1 for radial sweep overlays. */
export function cooldownFraction(remaining, total) {
  if (!(total > 0)) return 0;
  return clamp((remaining || 0) / total, 0, 1);
}

/** Skill buttons arcing up/left of the big attack button, in order. */
export const SKILL_ARC = [
  { id: 'heavy', label: 'Heavy', icon: '✦' },
  { id: 'roll', label: 'Roll', icon: '↻' },
  { id: 'silk', label: 'Wirebug', icon: '◆' },
  { id: 'silkAtk', label: 'Silkbind', icon: '✧' },
  { id: 'mount', label: 'Mount', icon: '♞' },
  { id: 'item', label: 'Item', icon: '▣' },
];
/**
 * Arc positions (px offsets from the attack-button centre) for `count`
 * skill buttons between startDeg (left) and endDeg (up) in screen space
 * (0deg = right, 90deg = up, so y is negated). Alternating radii keep
 * neighbouring buttons from overlapping on small screens.
 */
export function arcLayout(count, radius = 124, startDeg = 184, endDeg = 76) {
  const n = Math.max(0, count | 0);
  if (!n) return [];
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const deg = startDeg + (endDeg - startDeg) * t;
    const rad = (deg * Math.PI) / 180;
    const r = radius * (i % 2 ? 1.22 : 1);
    return { angleDeg: deg, radius: r, x: Math.cos(rad) * r, y: -Math.sin(rad) * r };
  });
}

/** Bottom-centre quick-use item slots. */
export const QUICK_SLOTS = ['potion', 'flash', 'capture'];

// ---------- v0.9.1: force landscape + clean playing screen ----------

/** True when the viewport is taller than wide. */
export function isPortraitViewport(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > width;
}

/**
 * Rotate-device gate: only an active quest on a portrait touch device
 * (or a narrow portrait window) is gated. Title/village/settings/pause
 * stay usable in portrait; landscape and wide desktop windows never gate.
 */
export function isPortraitGate(viewport = {}) {
  const { width = 0, height = 0, uiState = '', mode = '', coarsePointer = false } = viewport || {};
  if (uiState !== 'playing' || mode !== 'hunt') return false;
  if (!isPortraitViewport(width, height)) return false;
  return coarsePointer === true || Math.min(width, height) <= 600;
}

/** Small "best in landscape" hint for menus held in portrait (never a gate). */
export function showLandscapeHint(viewport = {}) {
  const { width = 0, height = 0, uiState = '', coarsePointer = false } = viewport || {};
  return coarsePointer === true && isPortraitViewport(width, height) &&
    ['title', 'village', 'settings', 'howto', 'loot', 'end'].includes(uiState);
}

/**
 * Clean-screen visibility while playing: slim bars, small minimap, small
 * timer, hunter+monster nameplates only. Score/materials/title/meta/footer
 * never overlay play (they live in the pause/quest menu). Existing HUD,
 * minimap and monster-bar settings still win.
 */
export function hudVisibility(state, options = {}) {
  const playing = state === 'playing';
  const hud = playing && options?.hud !== false;
  return {
    controls: playing,
    bars: hud,
    minimap: hud && options?.minimap !== false,
    timer: hud,
    pauseButton: playing,
    score: false,
    materials: false,
    title: false,
    meta: false,
    footer: false,
    buffRow: false,
    partRow: false,
    nameplates: {
      hunter: hud,
      monster: hud && options?.monsterBar !== false,
      buddies: false,
    },
  };
}

/**
 * Touch-control opacity: full user opacity while touched/recently used,
 * fading to a quiet floor after a few idle seconds so the arena stays clean.
 * Never exceeds the user's touchOpacity setting (fraction 0..1).
 */
export function controlOpacity({ idleFor = 0, base = 0.9, active = false } = {}) {
  const b = clamp(Number.isFinite(base) ? base : 0.9, 0.1, 1);
  if (active || !(idleFor > 2.5)) return b;
  const t = clamp((idleFor - 2.5) / 2, 0, 1); // fade over 2s
  return b + (Math.min(b, 0.32) - b) * t;
}
