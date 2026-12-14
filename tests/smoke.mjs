// Smoke tests for pure game logic. Run: node tests/smoke.mjs
import assert from 'node:assert/strict';
import {
  MONSTERS, BLADES, BOWS, ARMORS, WEAPON_TYPES,
  clamp, calcDamage, monsterDamage, spendStamina, regenStamina,
  isInvulnerable, usePotion, lootFor, upgradeCost, canAfford, applyUpgrade,
  scoreFor, checkOutcome, isEnraged, inSwingArc, defaultSave, mergeSave,
  lightningDamage, nextHunt, isCampaignComplete, arrowSpeed,
} from '../game-logic.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`ok - ${name}`); }
  catch (e) { console.error(`FAIL - ${name}: ${e.message}`); process.exitCode = 1; }
}

test('four hunts in order, HP rising', () => {
  assert.deepEqual(MONSTERS.map(m => m.name), ['Bristleback', 'Venomloom', 'Cindermaw', 'Stormcoil']);
  for (let i = 1; i < 4; i++) assert.ok(MONSTERS[i].hp > MONSTERS[i - 1].hp);
});
test('4-hunt progression and victory', () => {
  assert.equal(nextHunt(0), 1); assert.equal(nextHunt(2), 3);
  assert.equal(nextHunt(3), null); // clearing Stormcoil = campaign victory
  assert.equal(isCampaignComplete(3), false);
  assert.equal(isCampaignComplete(4), true);
});
test('clamp bounds', () => { assert.equal(clamp(5, 0, 3), 3); assert.equal(clamp(-1, 0, 3), 0); assert.equal(clamp(2, 0, 3), 2); });
test('blade damage scales with tier and heavy', () => {
  assert.ok(calcDamage('blade', 1, false) > calcDamage('blade', 0, false));
  assert.ok(calcDamage('blade', 0, true) > calcDamage('blade', 0, false));
  assert.equal(calcDamage('blade', 0, false), BLADES[0].damage);
});
test('bow damage scales with tier; charged shot beats quick shot', () => {
  assert.ok(calcDamage('bow', 1, false) > calcDamage('bow', 0, false));
  assert.equal(calcDamage('bow', 0, false), BOWS[0].damage);
  const quick = calcDamage('bow', 0, true, 0);
  const half = calcDamage('bow', 0, true, 0.5);
  const full = calcDamage('bow', 0, true, 1);
  assert.ok(half > quick && full > half);
  assert.ok(full >= BOWS[0].damage * 2);
  assert.equal(calcDamage('bow', 0, true, 5), full); // charge clamped
});
test('charged arrow flies faster than quick arrow', () => {
  assert.ok(arrowSpeed(1) > arrowSpeed(0));
  assert.equal(arrowSpeed(9), arrowSpeed(1));
});
test('weapon types are blade and bow', () => {
  assert.deepEqual([...WEAPON_TYPES].sort(), ['blade', 'bow']);
});
test('armor reduces monster damage, minimum 1', () => {
  assert.ok(monsterDamage(20, 2) < monsterDamage(20, 0));
  assert.equal(monsterDamage(1, ARMORS.length - 1), 1);
});
test('lightning telegraph: full inside, none outside', () => {
  assert.equal(lightningDamage(0, 60, 24), 24);
  assert.equal(lightningDamage(60, 60, 24), 24);
  assert.equal(lightningDamage(61, 60, 24), 0);
  assert.equal(lightningDamage(500, 60, 24), 0);
});
test('stamina spend succeeds only when affordable', () => {
  assert.deepEqual(spendStamina(50, 20), { stamina: 30, ok: true });
  assert.deepEqual(spendStamina(10, 20), { stamina: 10, ok: false });
});
test('stamina regen caps at max and waits during delay', () => {
  assert.equal(regenStamina(90, 100, 1, 0), 100);
  assert.equal(regenStamina(50, 100, 1, 0.5), 50);
  assert.ok(regenStamina(50, 100, 0.5, 0) > 50);
});
test('dodge i-frame window', () => {
  assert.equal(isInvulnerable(0.1, 0.35), true);
  assert.equal(isInvulnerable(0.4, 0.35), false);
  assert.equal(isInvulnerable(-1, 0.35), false);
});
test('potion heals, consumes, caps at max HP', () => {
  assert.deepEqual(usePotion(40, 100, 3), { hp: 80, potions: 2, ok: true });
  assert.deepEqual(usePotion(90, 100, 3), { hp: 100, potions: 2, ok: true });
});
test('potion fails at full HP or empty', () => {
  assert.equal(usePotion(100, 100, 3).ok, false);
  assert.equal(usePotion(10, 100, 0).ok, false);
});
test('loot per monster is positive materials', () => {
  for (const m of MONSTERS) { const l = lootFor(m.id); assert.ok(l.materials > 0); assert.ok(l.parts.length >= 2); }
});
test('upgrade costs rise and max tier is null (blade/bow/armor)', () => {
  for (const kind of ['blade', 'bow', 'armor']) assert.ok(upgradeCost(kind, 1) > upgradeCost(kind, 0));
  assert.equal(upgradeCost('blade', BLADES.length - 1), null);
  assert.equal(upgradeCost('bow', BOWS.length - 1), null);
  assert.equal(upgradeCost('armor', ARMORS.length - 1), null);
});
test('canAfford and applyUpgrade deduct materials per track', () => {
  const s = { ...defaultSave(), materials: 200 };
  assert.equal(canAfford(s, 'bow'), true);
  const cost = upgradeCost('bow', 0);
  const next = applyUpgrade(s, 'bow');
  assert.equal(next.bowTier, 1); assert.equal(next.bladeTier, 0);
  assert.equal(next.materials, 200 - cost);
  assert.equal(s.bowTier, 0); // immutable
});
test('applyUpgrade refuses when broke or maxed', () => {
  assert.equal(applyUpgrade(defaultSave(), 'blade'), null);
  const maxed = { ...defaultSave(), materials: 999, bowTier: BOWS.length - 1 };
  assert.equal(applyUpgrade(maxed, 'bow'), null);
});
test('score rewards speed, remaining HP, later hunts', () => {
  assert.ok(scoreFor(0, 60, 100) > scoreFor(0, 300, 100));
  assert.ok(scoreFor(0, 60, 100) > scoreFor(0, 60, 10));
  assert.ok(scoreFor(3, 60, 100) > scoreFor(0, 60, 100));
});
test('win/lose outcome thresholds', () => {
  assert.equal(checkOutcome(50, 0), 'win');
  assert.equal(checkOutcome(0, 50), 'lose');
  assert.equal(checkOutcome(50, 50), 'fighting');
  assert.equal(checkOutcome(0, 0), 'lose');
});
test('enrage threshold at 40% HP (wyvern + serpent)', () => {
  for (const i of [2, 3]) {
    const max = MONSTERS[i].hp;
    assert.equal(isEnraged(max * 0.41, max), false);
    assert.equal(isEnraged(max * 0.4, max), true);
    assert.equal(isEnraged(0, max), false);
  }
});
test('swing arc hits in front, misses behind and out of range', () => {
  const h = { x: 0, y: 0, angle: 0 };
  assert.equal(inSwingArc(h, { x: 50, y: 0 }, 80, Math.PI / 2), true);
  assert.equal(inSwingArc(h, { x: -50, y: 0 }, 80, Math.PI / 2), false);
  assert.equal(inSwingArc(h, { x: 200, y: 0 }, 80, Math.PI / 2), false);
});
test('save merge: defaults, clamped tiers/hunt, weapon choice kept', () => {
  const s = mergeSave({ bestScore: 500, bowTier: 99, unlockedHunt: 99, weaponType: 'bow', junk: 1 });
  assert.equal(s.bestScore, 500);
  assert.equal(s.bowTier, BOWS.length - 1);
  assert.equal(s.unlockedHunt, 3);
  assert.equal(s.weaponType, 'bow');
  assert.equal(s.materials, 0); assert.equal('junk' in s, false);
  assert.equal(mergeSave({ weaponType: 'laser' }).weaponType, 'blade');
  assert.deepEqual(mergeSave(null), defaultSave());
});

console.log(`\n${passed} tests passed${process.exitCode ? ' (with failures above)' : ''}`);
