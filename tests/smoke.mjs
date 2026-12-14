// Smoke tests for pure game logic. Run: node tests/smoke.mjs
import assert from 'node:assert/strict';
import {
  MONSTERS, BLADES, BOWS, ARMORS, WEAPON_TYPES,
  clamp, calcDamage, monsterDamage, spendStamina, regenStamina,
  isInvulnerable, usePotion, lootFor, upgradeCost, canAfford, applyUpgrade,
  scoreFor, checkOutcome, isEnraged, inSwingArc, defaultSave, mergeSave,
  lightningDamage, nextHunt, isCampaignComplete, arrowSpeed,
  ELEMENT_TYPES, ELEMENTS, elementalBonus, partMaxHp, partHitZone, damagePart,
  tailAttackFactor, PART_BONUS_MATERIALS, isCapturable, isLimping, limpSpeedFactor,
  captureBonus, MEALS, mealBuff, SHARPNESS, sharpnessTier, sharpnessMultiplier,
  depleteSharpness, flashStunDuration, COMPANION, shouldCompanionHeal,
  enragePhase, zoneSlowFactor, zoneTickDamage,
  HAIR_STYLES, HAIR_COLORS, ARMOR_COLORS, SCARF_COLORS, MISO_FURS, DEFAULT_LOOK,
  mergeLook, lookOption, nextLookOption,
  VILLAGE, FAINT_LIMIT, questInfo, questTimeRemaining, isQuestTimedOut,
  faintOutcome, faintScorePenalty, questRewardBreakdown,
  WIREBUG, createWirebugState, spendWirebug, tickWirebug, wirebugNextCooldown,
  canWirefall, silkbindDamage, DOG, DOG_FURS, mountedSpeed,
  SPIRIBIRDS, SPIRIBIRD_CAP, spiribirdBuff, collectSpiribird,
  RIDE, rideGaugeGain, addRideGauge, isRideable, rideSlamDamage,
  MENU_TABS, isMenuTab, nextMenuTab, CAMERA_DISTANCES, DEFAULT_OPTIONS,
  mergeOptions, cameraFactor, nextCameraDistance, RADIAL_SLOTS, radialSlot,
  UI_STATES, isUiState, uiTransition, visibleUi, SETTINGS_CATEGORIES,
  isSettingsCategory, nextSettingsCategory, QUALITY_PRESETS, qualityPreset,
  nextQuality, fovFactor,
  joystickVector, cooldownFraction, SKILL_ARC, arcLayout, QUICK_SLOTS,
  isPortraitViewport, isPortraitGate, showLandscapeHint, hudVisibility, controlOpacity,
} from '../game-logic.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`ok - ${name}`); }
  catch (e) { console.error(`FAIL - ${name}: ${e.message}`); process.exitCode = 1; }
}

test('eight hunts in order, HP rising, distinct biomes', () => {
  assert.deepEqual(MONSTERS.map(m => m.name),
    ['Bristleback', 'Venomloom', 'Cindermaw', 'Stormcoil', 'Frosthorn', 'Mirejaw', 'Duneveil', 'Ashlord']);
  for (let i = 1; i < MONSTERS.length; i++) assert.ok(MONSTERS[i].hp > MONSTERS[i - 1].hp);
  assert.equal(new Set(MONSTERS.map(m => m.biome)).size, 8);
});
test('8-hunt progression and victory', () => {
  assert.equal(nextHunt(0), 1); assert.equal(nextHunt(3), 4); assert.equal(nextHunt(6), 7);
  assert.equal(nextHunt(7), null); // clearing Ashlord = campaign victory
  assert.equal(isCampaignComplete(7), false);
  assert.equal(isCampaignComplete(8), true);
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
  assert.equal(s.unlockedHunt, 7);
  assert.equal(s.weaponType, 'bow');
  assert.equal(s.materials, 0); assert.equal('junk' in s, false);
  assert.equal(mergeSave({ weaponType: 'laser' }).weaponType, 'blade');
  assert.deepEqual(mergeSave(null), defaultSave());
});

// ---------- v0.3 systems ----------
test('every monster has an elemental weakness', () => {
  for (const m of MONSTERS) assert.ok(ELEMENT_TYPES.includes(m.weakness), m.name);
});
test('elemental bonus: full vs weakness, partial otherwise, zero at tier 0', () => {
  assert.equal(elementalBonus('fire', 0, 'fire'), 0);
  assert.equal(elementalBonus('fire', 2, 'fire'), ELEMENTS[2].power);
  assert.ok(elementalBonus('ice', 2, 'fire') > 0);
  assert.ok(elementalBonus('ice', 2, 'fire') < elementalBonus('fire', 2, 'fire'));
  assert.equal(elementalBonus('laser', 2, 'fire'), 0);
  assert.ok(elementalBonus('fire', 4, 'fire') > elementalBonus('fire', 1, 'fire'));
});
test('element upgrade track costs and applies', () => {
  assert.ok(upgradeCost('element', 1) > upgradeCost('element', 0));
  assert.equal(upgradeCost('element', ELEMENTS.length - 1), null);
  const s = { ...defaultSave(), materials: 50 };
  const next = applyUpgrade(s, 'element');
  assert.equal(next.elementTier, 1);
  assert.equal(next.materials, 50 - upgradeCost('element', 0));
});
test('part break thresholds scale with monster HP', () => {
  assert.equal(partMaxHp(200, 'head'), 50);
  assert.equal(partMaxHp(200, 'tail'), 40);
  assert.ok(partMaxHp(MONSTERS[3].hp, 'head') > partMaxHp(MONSTERS[0].hp, 'head'));
  assert.ok(PART_BONUS_MATERIALS.tail > PART_BONUS_MATERIALS.head);
});
test('part hit zone: front=head, back=tail, side=body', () => {
  assert.equal(partHitZone(0, 0), 'head');
  assert.equal(partHitZone(0, Math.PI), 'tail');
  assert.equal(partHitZone(0, Math.PI / 2), 'body');
  assert.equal(partHitZone(Math.PI / 2, Math.PI / 2), 'head');
  assert.equal(partHitZone(Math.PI / 2, -Math.PI / 2), 'tail');
});
test('damagePart breaks exactly at zero, justBroken only once', () => {
  assert.deepEqual(damagePart(30, 10), { hp: 20, broken: false, justBroken: false });
  assert.deepEqual(damagePart(30, 30), { hp: 0, broken: true, justBroken: true });
  assert.deepEqual(damagePart(0, 10), { hp: 0, broken: true, justBroken: false });
  assert.equal(tailAttackFactor(true), 0.5);
  assert.equal(tailAttackFactor(false), 1);
});
test('capture window opens below 15% HP, not at zero', () => {
  assert.equal(isCapturable(16, 100), false);
  assert.equal(isCapturable(15, 100), true);
  assert.equal(isCapturable(1, 100), true);
  assert.equal(isCapturable(0, 100), false);
  assert.equal(isLimping(10, 100), true);
  assert.ok(limpSpeedFactor(10, 100) < 1);
  assert.equal(limpSpeedFactor(90, 100), 1);
});
test('capture bonus beats slaying and scales with hunt', () => {
  assert.ok(captureBonus(0).score > 0 && captureBonus(0).materials > 0);
  assert.ok(captureBonus(3).score > captureBonus(0).score);
});
test('meal buffs: hp / attack / stamina, unknown = none', () => {
  assert.equal(MEALS.length, 3);
  assert.ok(mealBuff('hp').maxHpBonus > 0);
  assert.ok(mealBuff('attack').attackMul > 1);
  assert.ok(mealBuff('stamina').staminaBonus > 0);
  assert.deepEqual(mealBuff('nope'), { maxHpBonus: 0, attackMul: 1, staminaBonus: 0 });
  for (const m of MEALS) assert.ok(mealBuff(m.id).maxHpBonus + mealBuff(m.id).staminaBonus + (mealBuff(m.id).attackMul - 1) > 0);
});
test('sharpness tiers and damage falloff', () => {
  assert.equal(sharpnessTier(100), 'sharp');
  assert.equal(sharpnessTier(45), 'dull');
  assert.equal(sharpnessTier(10), 'blunt');
  assert.equal(sharpnessMultiplier(100), 1);
  assert.ok(sharpnessMultiplier(45) < 1);
  assert.ok(sharpnessMultiplier(0) < sharpnessMultiplier(45));
});
test('sharpness depletes per hit, heavy wears faster, floors at 0', () => {
  assert.equal(depleteSharpness(100, false), 100 - SHARPNESS.perHit);
  assert.ok(depleteSharpness(100, true) < depleteSharpness(100, false));
  assert.equal(depleteSharpness(2, true), 0);
  let v = SHARPNESS.max, hits = 0;
  while (sharpnessTier(v) === 'sharp' && hits < 100) { v = depleteSharpness(v, false); hits++; }
  assert.ok(hits >= 8 && hits <= 14, `sharp lasts ${hits} light hits`);
});
test('flash stun: facing beats not facing, enrage shrugs it off faster', () => {
  assert.ok(flashStunDuration(true, false) > flashStunDuration(false, false));
  assert.ok(flashStunDuration(true, true) < flashStunDuration(true, false));
  assert.ok(flashStunDuration(false, true) > 0);
});
test('companion heal triggers only when hurt and off cooldown', () => {
  assert.equal(shouldCompanionHeal(40, 100, 0), true);
  assert.equal(shouldCompanionHeal(90, 100, 0), false);
  assert.equal(shouldCompanionHeal(40, 100, 5), false);
  assert.equal(shouldCompanionHeal(0, 100, 0), false);
  assert.ok(COMPANION.pokeDamage > 0 && COMPANION.healAmount > 0);
});
test('save merge: element choice kept, invalid element falls back', () => {
  const s = mergeSave({ elementType: 'ice', elementTier: 99 });
  assert.equal(s.elementType, 'ice');
  assert.equal(s.elementTier, ELEMENTS.length - 1);
  assert.equal(mergeSave({ elementType: 'plasma' }).elementType, 'fire');
  assert.equal(mergeSave({}).elementTier, 0); // old saves migrate cleanly
});

// ---------- v0.5: more levels, character details ----------
test('new monsters: weaknesses and loot as designed', () => {
  const byId = Object.fromEntries(MONSTERS.map(m => [m.id, m]));
  assert.equal(byId.frosthorn.weakness, 'fire');
  assert.equal(byId.mirejaw.weakness, 'thunder');
  assert.equal(byId.duneveil.weakness, 'ice');
  assert.equal(byId.ashlord.weakness, 'ice');
  for (const id of ['frosthorn', 'mirejaw', 'duneveil', 'ashlord']) {
    assert.ok(byId[id].enrages);
    assert.ok(lootFor(id).materials >= 10);
    assert.ok(lootFor(id).parts.length >= 3);
  }
  assert.ok(lootFor('ashlord').materials > lootFor('stormcoil').materials);
});
test('late-game gear tiers extend scaling', () => {
  assert.ok(BLADES.length >= 8 && BOWS.length >= 8 && ARMORS.length >= 8 && ELEMENTS.length >= 8);
  assert.ok(calcDamage('blade', BLADES.length - 1, false) > calcDamage('blade', 4, false));
  assert.ok(monsterDamage(40, ARMORS.length - 1) < monsterDamage(40, 4));
  assert.ok(elementalBonus('ice', ELEMENTS.length - 1, 'ice') > elementalBonus('ice', 4, 'ice'));
  assert.equal(upgradeCost('blade', BLADES.length - 1), null);
});
test('Ashlord two-phase enrage thresholds', () => {
  const max = MONSTERS[7].hp;
  assert.equal(enragePhase(max, max, true), 0);
  assert.equal(enragePhase(max * 0.66, max, true), 0);
  assert.equal(enragePhase(max * 0.65, max, true), 1);
  assert.equal(enragePhase(max * 0.36, max, true), 1);
  assert.equal(enragePhase(max * 0.35, max, true), 2);
  assert.equal(enragePhase(0, max, true), 0);
  assert.equal(enragePhase(max * 0.4, max, false), 1);
  assert.equal(enragePhase(max * 0.5, max, false), 0);
});
test('capture and part breaks work on new monsters', () => {
  for (const i of [4, 5, 6, 7]) {
    const m = MONSTERS[i];
    assert.equal(isCapturable(m.hp * 0.15, m.hp), true);
    assert.equal(isCapturable(m.hp * 0.16, m.hp), false);
    assert.ok(partMaxHp(m.hp, 'head') > partMaxHp(m.hp, 'tail'));
    assert.equal(damagePart(partMaxHp(m.hp, 'tail'), partMaxHp(m.hp, 'tail')).justBroken, true);
    assert.ok(captureBonus(i).score > captureBonus(3).score);
    assert.ok(scoreFor(i, 120, 80) > scoreFor(3, 120, 80));
  }
});
test('hazard zones: murk/web/ice slow, lava/venom/ice damage', () => {
  assert.ok(zoneSlowFactor('murk') < 1 && zoneSlowFactor('web') < zoneSlowFactor('murk'));
  assert.ok(zoneSlowFactor('ice') < 1);
  assert.equal(zoneSlowFactor('lava'), 1);
  assert.ok(zoneTickDamage('lava') > zoneTickDamage('venom'));
  assert.ok(zoneTickDamage('ice') > 0);
  assert.equal(zoneTickDamage('murk'), 0);
});
test('customization options exist and cycle', () => {
  assert.equal(HAIR_STYLES.length, 3);
  for (const list of [HAIR_COLORS, ARMOR_COLORS, SCARF_COLORS, MISO_FURS]) assert.ok(list.length >= 4);
  assert.equal(nextLookOption('hairStyle', 'spiky'), 'long');
  assert.equal(nextLookOption('hairStyle', 'mohawk'), 'spiky');
  assert.equal(lookOption('hairColor', 'teal').color, '#1f7a7a');
  assert.ok(lookOption('misoFur', 'ginger').color2);
});
test('customization + stats save migration (old saves keep progress)', () => {
  const old = mergeSave({ bestScore: 900, unlockedHunt: 3, huntsCleared: 4, bladeTier: 4, materials: 12 });
  assert.equal(old.bestScore, 900); assert.equal(old.unlockedHunt, 3);
  assert.equal(old.huntsCleared, 4); assert.equal(old.bladeTier, 4);
  assert.deepEqual(old.look, DEFAULT_LOOK);
  assert.equal(old.captures, 0); assert.equal(old.partBreaks, 0);
  const s = mergeSave({ captures: 5, partBreaks: 9,
    look: { hairStyle: 'long', hairColor: 'crimson', armorColor: 'azure', scarfColor: 'teal', misoFur: 'grey', misoScarf: 'gold' } });
  assert.equal(s.captures, 5); assert.equal(s.partBreaks, 9);
  assert.equal(s.look.hairStyle, 'long'); assert.equal(s.look.misoFur, 'grey');
  const bad = mergeSave({ look: { hairStyle: 'afro', hairColor: 42 } });
  assert.equal(bad.look.hairStyle, DEFAULT_LOOK.hairStyle);
  assert.equal(bad.look.hairColor, DEFAULT_LOOK.hairColor);
  assert.deepEqual(mergeLook(null), DEFAULT_LOOK);
  assert.equal(mergeSave({ captures: -3 }).captures, 0);
});


// ---------- v0.6: Rise-style pillars ----------
test('village hub + quest ranks: Village 1-4, Hub 5-8', () => {
  assert.ok(VILLAGE.name.length > 3);
  assert.deepEqual(VILLAGE.areas, ['Quest Board', 'Canteen', 'Smithy', 'Buddy Plaza', 'Hunter Record']);
  for (let i = 0; i < 4; i++) { assert.equal(questInfo(i).board, 'Village Quest'); assert.equal(questInfo(i).rank, i + 1); }
  for (let i = 4; i < 8; i++) { assert.equal(questInfo(i).board, 'Hub Quest'); assert.equal(questInfo(i).rank, i - 3); }
  assert.equal(questInfo(99).huntIndex, 7); // clamped
  assert.ok(questInfo(7).timeLimitSec >= questInfo(0).timeLimitSec);
  assert.equal(questTimeRemaining(0, 0), questInfo(0).timeLimitSec);
  assert.equal(questTimeRemaining(0, 99999), 0);
  assert.equal(isQuestTimedOut(0, questInfo(0).timeLimitSec), true);
  assert.equal(isQuestTimedOut(0, 10), false);
});
test('3-faint limit: revive twice, third faint fails the quest', () => {
  assert.equal(FAINT_LIMIT, 3);
  assert.equal(faintOutcome(1), 'revive');
  assert.equal(faintOutcome(2), 'revive');
  assert.equal(faintOutcome(3), 'quest-failed');
  assert.ok(faintScorePenalty(2) > faintScorePenalty(1));
  assert.equal(faintScorePenalty(0), 0);
});
test('quest reward breakdown sums and penalizes faints', () => {
  const r = questRewardBreakdown({ huntIndex: 4, seconds: 180, hpRemaining: 70,
    captured: true, partBreaks: 2, faints: 1, materials: 12 });
  assert.equal(r.total, r.base + r.capture + r.parts - r.penalty);
  assert.ok(r.capture > 0 && r.parts === 300 && r.penalty === 250);
  const clean = questRewardBreakdown({ huntIndex: 4, seconds: 180, hpRemaining: 70 });
  assert.ok(clean.total > 0 && clean.capture === 0 && clean.penalty === 0);
});
test('wirebug: 2 charges, spend, independent cooldowns, refill cap', () => {
  let w = createWirebugState();
  assert.equal(w.charges, 2); assert.equal(WIREBUG.maxCharges, 2);
  w = spendWirebug(w); assert.equal(w.charges, 1);
  assert.ok(wirebugNextCooldown(w) > 0);
  const w2 = spendWirebug(w); assert.equal(w2.charges, 0);
  assert.equal(spendWirebug(w2), null); // empty
  assert.equal(w.charges, 1); // immutable
  let t = tickWirebug(w2, WIREBUG.cooldownSec / 2);
  assert.equal(t.charges, 0);
  t = tickWirebug(t, WIREBUG.cooldownSec / 2 + 0.01);
  assert.equal(t.charges, 2); assert.equal(wirebugNextCooldown(t), 0);
  assert.equal(tickWirebug(t, 60).charges, 2); // capped
});
test('wirefall window + silkbind damage beats normal hits', () => {
  assert.equal(canWirefall(0.2, 1), true);
  assert.equal(canWirefall(WIREBUG.wirefallWindowSec, 2), true);
  assert.equal(canWirefall(WIREBUG.wirefallWindowSec + 0.1, 2), false);
  assert.equal(canWirefall(0.2, 0), false);
  assert.ok(silkbindDamage('blade', 0) > calcDamage('blade', 0, true));
  assert.ok(silkbindDamage('bow', 0) > calcDamage('bow', 0, false));
  assert.ok(silkbindDamage('blade', 4) > silkbindDamage('blade', 0));
});
test('dog buddy mount speed + fur options migrate in save', () => {
  assert.ok(DOG.mountSpeedFactor > 1.4);
  assert.equal(mountedSpeed(200, false), 200);
  assert.ok(mountedSpeed(200, true) > 300);
  assert.ok(DOG_FURS.length >= 4);
  assert.equal(nextLookOption('dogFur', 'cream'), 'rust');
  const old = mergeSave({ huntsCleared: 5, look: { hairStyle: 'long' } });
  assert.equal(old.huntsCleared, 5);
  assert.equal(old.look.dogFur, 'cream'); // new field defaults
  assert.equal(old.look.hairStyle, 'long');
  assert.equal(mergeSave({ look: { dogFur: 'indigo' } }).look.dogFur, 'indigo');
  assert.equal(mergeSave({ look: { dogFur: 'plaid' } }).look.dogFur, 'cream');
  assert.equal(mergeSave({ rides: 3, spiribirds: 40, faints: 2 }).rides, 3);
});
test('spiribird buffs stack with caps', () => {
  assert.equal(SPIRIBIRDS.length, 4);
  assert.deepEqual(spiribirdBuff({}), { maxHpBonus: 0, staminaBonus: 0, attackMul: 1, damageTakenMul: 1 });
  const b = spiribirdBuff({ hp: 2, stamina: 1, attack: 3, defense: 2 });
  assert.equal(b.maxHpBonus, 20); assert.equal(b.staminaBonus, 15);
  assert.ok(Math.abs(b.attackMul - 1.15) < 1e-9);
  assert.ok(Math.abs(b.damageTakenMul - 0.9) < 1e-9);
  assert.equal(spiribirdBuff({ hp: 99 }).maxHpBonus, SPIRIBIRD_CAP * 10);
  let counts = {};
  counts = collectSpiribird(counts, 'hp'); assert.equal(counts.hp, 1);
  assert.equal(collectSpiribird(counts, 'nope'), null);
  for (let i = 0; i < SPIRIBIRD_CAP; i++) counts = collectSpiribird(counts, 'attack') ?? counts;
  assert.equal(counts.attack, SPIRIBIRD_CAP);
  assert.equal(collectSpiribird(counts, 'attack'), null); // capped
});
test('monster riding: gauge builds from silkbind/parts, slam scales', () => {
  let g = 0;
  assert.equal(isRideable(g), false);
  g = addRideGauge(g, 'silkbind'); assert.ok(g >= 30);
  g = addRideGauge(g, 'partBreak');
  g = addRideGauge(g, 'silkbind');
  assert.ok(g < RIDE.threshold || isRideable(g));
  g = addRideGauge(g, 'silkbind');
  assert.equal(g, RIDE.threshold); assert.equal(isRideable(g), true);
  assert.equal(addRideGauge(999, 'light'), RIDE.threshold); // clamped
  assert.ok(rideGaugeGain('silkbind') > rideGaugeGain('light'));
  assert.ok(rideSlamDamage(7) > rideSlamDamage(0));
  assert.ok(RIDE.durationSec >= 4 && RIDE.lightHit > 0);
});

test('v0.7 start menu tabs cycle with wrap', () => {
  assert.deepEqual(MENU_TABS.map(t => t.id),
    ['pouch', 'equipment', 'status', 'map', 'quest', 'options']);
  assert.equal(isMenuTab('map'), true); assert.equal(isMenuTab('nope'), false);
  assert.equal(nextMenuTab('pouch', 1), 'equipment');
  assert.equal(nextMenuTab('options', 1), 'pouch'); // wraps
  assert.equal(nextMenuTab('pouch', -1), 'options');
  assert.equal(nextMenuTab('bogus', 1), 'pouch');
  assert.equal(nextMenuTab('bogus', -1), 'options');
});
test('v0.7 options validate, persist in save, camera factor scales', () => {
  assert.deepEqual(mergeOptions(null), DEFAULT_OPTIONS);
  assert.deepEqual(mergeOptions({ camera: 'far', hud: false }), { ...DEFAULT_OPTIONS, camera: 'far', hud: false });
  assert.deepEqual(mergeOptions({ camera: 'orbit', hud: 'yes' }), DEFAULT_OPTIONS);
  assert.ok(cameraFactor({ camera: 'near' }) < 1);
  assert.equal(cameraFactor({ camera: 'normal' }), 1);
  assert.ok(cameraFactor({ camera: 'far' }) > 1);
  assert.equal(cameraFactor(null), 1);
  assert.equal(nextCameraDistance('near'), 'normal');
  assert.equal(nextCameraDistance('far'), 'near'); // wraps
  const old = mergeSave({ huntsCleared: 3 }); // pre-v0.7 save migrates
  assert.equal(old.huntsCleared, 3);
  assert.deepEqual(old.options, DEFAULT_OPTIONS);
  assert.deepEqual(mergeSave({ options: { camera: 'near', hud: false } }).options,
    { ...DEFAULT_OPTIONS, camera: 'near', hud: false });
});
test('v0.7 radial wheel has 8 slots: 4 items + 4 shortcuts', () => {
  assert.equal(RADIAL_SLOTS.length, 8);
  assert.deepEqual(RADIAL_SLOTS.filter(x => x.kind === 'item').map(x => x.id),
    ['potion', 'flash', 'capture', 'whetstone']);
  assert.deepEqual(RADIAL_SLOTS.filter(x => x.kind === 'action').map(x => x.id),
    ['swap', 'mount', 'silk', 'menu']);
  assert.equal(radialSlot(0).id, 'potion');
  assert.equal(radialSlot(8).id, 'potion'); // wraps
  assert.equal(radialSlot(-1).id, 'menu');
});

test('v0.8 UI state machine transitions', () => {
  assert.deepEqual(UI_STATES, ['title','village','playing','paused','settings','howto','loot','end']);
  assert.equal(isUiState('paused'), true); assert.equal(isUiState('bogus'), false);
  assert.equal(uiTransition('title','questBoard'), 'village');
  assert.equal(uiTransition('title','settings'), 'settings');
  assert.equal(uiTransition('village','startQuest'), 'playing');
  assert.equal(uiTransition('playing','pause'), 'paused');
  assert.equal(uiTransition('paused','resume'), 'playing');
  assert.equal(uiTransition('paused','settings'), 'settings');
  assert.equal(uiTransition('paused','returnVillage'), 'village');
  assert.equal(uiTransition('playing','questComplete'), 'loot');
  assert.equal(uiTransition('loot','nextQuest'), 'playing');
  assert.equal(uiTransition('playing','bogus-event'), 'playing'); // unknown = stay
  assert.equal(uiTransition('bogus-state','pause'), 'title');    // unknown = title
});
test('v0.8 controls only while playing; pause shows settings buttons', () => {
  for (const st of UI_STATES) {
    const v = visibleUi(st);
    assert.equal(v.controls, st === 'playing', `${st} controls`);
    assert.equal(v.hud, st === 'playing', `${st} hud`);
    assert.equal(v.headerClutter, false, `${st} clutter`);
  }
  assert.equal(visibleUi('title').titleButtons, true);
  assert.equal(visibleUi('paused').pauseMenu, true);
  assert.equal(visibleUi('paused').controls, false);
  assert.equal(visibleUi('settings').settings, true);
  assert.equal(visibleUi('village').villageHub, true);
});
test('v0.8 settings categories cycle', () => {
  assert.deepEqual(SETTINGS_CATEGORIES.map(c => c.id),
    ['graphics','audio','controls','gameplay','interface']);
  assert.equal(isSettingsCategory('audio'), true);
  assert.equal(nextSettingsCategory('graphics', 1), 'audio');
  assert.equal(nextSettingsCategory('interface', 1), 'graphics');
  assert.equal(nextSettingsCategory('graphics', -1), 'interface');
});
test('v0.8 quality presets scale pixel ratio/shadow/particles', () => {
  const [low, med, high] = QUALITY_PRESETS;
  assert.ok(low.pixelRatio < med.pixelRatio && med.pixelRatio < high.pixelRatio);
  assert.ok(low.shadowMap < med.shadowMap && med.shadowMap < high.shadowMap);
  assert.ok(low.particles < med.particles && med.particles < high.particles);
  assert.equal(qualityPreset('bogus').id, 'medium');
  assert.equal(nextQuality('low'), 'medium');
  assert.equal(nextQuality('high'), 'low');
});
test('v0.8 settings merge clamps and migrates old saves', () => {
  const o = mergeOptions({ quality:'high', fov:999, sfxVolume:-5, touchSize:200,
    touchOpacity:1, hudScale:10, damageNumbers:false, minimap:false,
    monsterBar:false, fps:true });
  assert.equal(o.quality, 'high'); assert.equal(o.fov, 120);
  assert.equal(o.sfxVolume, 0); assert.equal(o.touchSize, 130);
  assert.equal(o.touchOpacity, 40); assert.equal(o.hudScale, 80);
  assert.equal(o.damageNumbers, false); assert.equal(o.minimap, false);
  assert.equal(o.monsterBar, false); assert.equal(o.fps, true);
  assert.equal(mergeOptions({ quality:'ultra' }).quality, 'medium');
  assert.equal(fovFactor({ fov: 100 }), 1);
  assert.ok(Math.abs(fovFactor({ fov: 120 }) - 1.2) < 1e-9);
  assert.equal(fovFactor(null), 1);
  const old = mergeSave({ huntsCleared: 2, options: { camera: 'far' } }); // pre-v0.8
  assert.equal(old.options.camera, 'far');
  assert.equal(old.options.quality, 'medium');
  assert.equal(old.options.fps, false);
});

test('v0.9 floating joystick vector: deadzone, clamp, rescale', () => {
  assert.deepEqual(joystickVector(0, 0, 60), { x: 0, y: 0, magnitude: 0, active: false });
  assert.equal(joystickVector(5, 0, 60).active, false); // inside deadzone
  const full = joystickVector(120, 0, 60); // beyond radius clamps
  assert.equal(full.active, true); assert.ok(Math.abs(full.x - 1) < 1e-9);
  assert.equal(full.y, 0); assert.equal(full.magnitude, 1);
  const diag = joystickVector(60, 60, 60);
  assert.ok(Math.hypot(diag.x, diag.y) <= 1 + 1e-9);
  assert.ok(diag.x > 0 && diag.y > 0);
  const half = joystickVector(30, 0, 60);
  assert.ok(half.magnitude > 0 && half.magnitude < 0.5); // rescaled past deadzone
  assert.equal(joystickVector(10, 0, 0).active, true); // bad radius never throws
});
test('v0.9 cooldown fraction for radial sweeps', () => {
  assert.equal(cooldownFraction(0, 6), 0);
  assert.equal(cooldownFraction(6, 6), 1);
  assert.equal(cooldownFraction(3, 6), 0.5);
  assert.equal(cooldownFraction(99, 6), 1); // clamped
  assert.equal(cooldownFraction(-1, 6), 0);
  assert.equal(cooldownFraction(3, 0), 0); // no total = ready
});
test('v0.9 skill arc layout arcs up/left of attack, quick slots', () => {
  assert.deepEqual(SKILL_ARC.map(x => x.id),
    ['heavy', 'roll', 'silk', 'silkAtk', 'mount', 'item']);
  const pts = arcLayout(SKILL_ARC.length, 124);
  assert.equal(pts.length, 6);
  assert.ok(pts[0].x < -100 && Math.abs(pts[0].y) < 20); // starts left of attack
  assert.ok(pts[5].y < -120); // ends above attack
  for (let i = 1; i < pts.length; i++)
    assert.ok(pts[i].angleDeg < pts[i - 1].angleDeg); // sweeps left -> up
  for (const pt of pts) assert.ok(pt.radius >= 124 && pt.radius <= 152);
  assert.deepEqual(arcLayout(0), []);
  assert.equal(arcLayout(1)[0].angleDeg, 130); // single = mid-arc
  assert.deepEqual(QUICK_SLOTS, ['potion', 'flash', 'capture']);
});


test('v0.9.1 portrait gate only for active quest on portrait touch/narrow', () => {
  const phone = { width: 393, height: 852, uiState: 'playing', mode: 'hunt', coarsePointer: true };
  assert.equal(isPortraitViewport(393, 852), true);
  assert.equal(isPortraitViewport(852, 393), false);
  assert.equal(isPortraitGate(phone), true); // portrait phone quest = gated/paused
  assert.equal(isPortraitGate({ ...phone, width: 852, height: 393 }), false); // landscape plays
  for (const uiState of ['title', 'village', 'paused', 'settings', 'howto', 'loot', 'end'])
    assert.equal(isPortraitGate({ ...phone, uiState }), false, `${uiState} usable in portrait`);
  assert.equal(isPortraitGate({ ...phone, mode: 'pause' }), false);
  assert.equal(isPortraitGate({ width: 500, height: 900, uiState: 'playing', mode: 'hunt' }), true); // narrow window
  assert.equal(isPortraitGate({ width: 900, height: 1200, uiState: 'playing', mode: 'hunt', coarsePointer: false }), false); // wide desktop
  assert.equal(isPortraitGate({ width: 820, height: 1180, uiState: 'playing', mode: 'hunt', coarsePointer: true }), true); // portrait tablet
  assert.equal(isPortraitGate(), false); assert.equal(isPortraitGate(null), false);
  assert.equal(showLandscapeHint({ width: 393, height: 852, uiState: 'village', coarsePointer: true }), true);
  assert.equal(showLandscapeHint({ width: 852, height: 393, uiState: 'village', coarsePointer: true }), false);
  assert.equal(showLandscapeHint({ ...phone }), false); // playing gets gate, not hint
});
test('v0.9.1 clean HUD visibility: no score/materials/meta, settings still win', () => {
  const v = hudVisibility('playing', { hud: true, minimap: true, monsterBar: true });
  assert.equal(v.controls, true); assert.equal(v.bars, true);
  assert.equal(v.minimap, true); assert.equal(v.timer, true);
  assert.equal(v.score, false); assert.equal(v.materials, false);
  assert.equal(v.title, false); assert.equal(v.meta, false); assert.equal(v.footer, false);
  assert.equal(v.buffRow, false); assert.equal(v.partRow, false);
  assert.deepEqual(v.nameplates, { hunter: true, monster: true, buddies: false });
  const noMap = hudVisibility('playing', { hud: true, minimap: false, monsterBar: false });
  assert.equal(noMap.minimap, false); assert.equal(noMap.nameplates.monster, false);
  assert.equal(noMap.nameplates.hunter, true); assert.equal(noMap.bars, true);
  const off = hudVisibility('playing', { hud: false, minimap: true, monsterBar: true });
  assert.equal(off.controls, true); // controls stay, HUD goes
  assert.equal(off.bars, false); assert.equal(off.minimap, false); assert.equal(off.timer, false);
  assert.deepEqual(off.nameplates, { hunter: false, monster: false, buddies: false });
  for (const st of ['title', 'village', 'paused', 'settings', 'loot', 'end']) {
    const x = hudVisibility(st, { hud: true, minimap: true, monsterBar: true });
    assert.equal(x.controls, false, st); assert.equal(x.bars, false, st);
    assert.equal(x.score, false, st); assert.equal(x.nameplates.hunter, false, st);
  }
});
test('v0.9.1 controls fade when idle, brighten on touch, respect user opacity', () => {
  assert.equal(controlOpacity({ idleFor: 0, base: 0.9 }), 0.9);
  assert.equal(controlOpacity({ idleFor: 2.5, base: 0.9 }), 0.9);
  assert.equal(controlOpacity({ idleFor: 99, base: 0.9, active: true }), 0.9);
  assert.ok(Math.abs(controlOpacity({ idleFor: 99, base: 0.9 }) - 0.32) < 1e-9);
  const mid = controlOpacity({ idleFor: 3.5, base: 0.9 });
  assert.ok(mid < 0.9 && mid > 0.32);
  assert.equal(controlOpacity({ idleFor: 99, base: 0.4 }), 0.32); // floor below base
  assert.ok(controlOpacity({ idleFor: 99, base: 0.2 }) <= 0.2); // never above user setting
  assert.equal(controlOpacity({ idleFor: 0, base: 5 }), 1); // clamped
  assert.equal(controlOpacity(), 0.9);
});


console.log(`\n${passed} tests passed${process.exitCode ? ' (with failures above)' : ''}`);
