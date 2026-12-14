// 8-Bit Monster Hunter — pure game logic.
// No DOM, no canvas: importable by index.html (browser) and tests/smoke.mjs (Node).
// Original monsters/weapons; no copyrighted assets or names.

export const WEAPON_TYPES = ['blade', 'bow'];

export const MONSTERS = [
  { id: 'bristleback', name: 'Bristleback', title: 'the Charging Boar', hp: 220, speed: 62, radius: 34, contactDamage: 10, enrages: false, weakness: 'fire' },
  { id: 'venomloom', name: 'Venomloom', title: 'the Web Spider', hp: 340, speed: 74, radius: 36, contactDamage: 12, enrages: false, weakness: 'thunder' },
  { id: 'cindermaw', name: 'Cindermaw', title: 'the Ember Wyvern', hp: 560, speed: 82, radius: 46, contactDamage: 16, enrages: true, weakness: 'ice' },
  { id: 'stormcoil', name: 'Stormcoil', title: 'the Electric Serpent', hp: 760, speed: 96, radius: 42, contactDamage: 18, enrages: true, weakness: 'fire' },
];

export const BLADES = [
  { name: 'Hunter Blade', damage: 16 },
  { name: 'Bristle Blade', damage: 22 },
  { name: 'Venom Edge', damage: 29 },
  { name: 'Ember Fang', damage: 38 },
  { name: 'Storm Reaver', damage: 48 },
];

export const BOWS = [
  { name: 'Hunter Bow', damage: 12 },
  { name: 'Bristle Bow', damage: 17 },
  { name: 'Venomstring', damage: 23 },
  { name: 'Ember Bow', damage: 30 },
  { name: 'Stormstring', damage: 39 },
];

export const ARMORS = [
  { name: 'Leather Set', defense: 0 },
  { name: 'Bristle Set', defense: 3 },
  { name: 'Chitin Set', defense: 6 },
  { name: 'Ember Scale Set', defense: 10 },
  { name: 'Stormcoil Set', defense: 14 },
];

export const ELEMENT_TYPES = ['fire', 'ice', 'thunder'];

/** Weapon element upgrade track: power = bonus damage vs a weak monster. */
export const ELEMENTS = [
  { name: 'No Element', power: 0 },
  { name: 'Element I', power: 5 },
  { name: 'Element II', power: 9 },
  { name: 'Element III', power: 14 },
  { name: 'Element IV', power: 20 },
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
  { id: 'hp', name: 'Hearty Meal', desc: '+30 max HP' },
  { id: 'attack', name: 'Fierce Meal', desc: '+15% attack' },
  { id: 'stamina', name: 'Runner Meal', desc: '+40 max stamina' },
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
