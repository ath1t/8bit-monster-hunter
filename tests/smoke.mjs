// Smoke tests for the Shadebloom hunt. Run: node tests/smoke.mjs
import assert from 'node:assert/strict';
import {
  SAVE_KEY, OLD_SAVE_KEY, VILLAGE, QUESTS, MONSTERS, WEAPON_IDS, WEAPONS,
  clamp, joystickVector, cooldownFraction, portraitBlocked,
  terrainHeight, terrainGradient, areaAt, inTallGrass,
  flowTier, chargeLevel, sharpnessMul, sharpnessTier, swingDamage, mitigate,
  partZone, partMul, mealMods, enrageLevel, isCapturable, shouldFlee,
  defaultSave, mergeSave, migrateOldSave, loadSave, persistSave,
  applyCraft, buyItem, equipWeapon, questUnlocked, pullKit, refundKit,
  computeRewards, grantRewards, collectEndemic, endemicBuff, craftDraught,
  silkbindDamage, TIER_NAMES,
} from '../js/logic.js';
import {
  createHunt, stepHunt, huntStatus, interactPrompt, slayNow, fillRide, tryBeginRide,
} from '../js/hunt.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`ok - ${name}`); }
  catch (e) { console.error(`FAIL - ${name}: ${e.stack || e.message}`); process.exitCode = 1; }
}

const face = (h) => {
  const p = h.player, m = h.monster;
  p.x = m.x;
  p.z = m.z + mRadiusPad(m);
  p.y = terrainHeight(p.x, p.z);
  p.yaw = Math.atan2(m.x - p.x, m.z - p.z);
  p.grounded = true;
};
function mRadiusPad(m) {
  return (MONSTERS[m.id]?.radius ?? 1.3) + 1.15;
}

test('village, quests, and four original monsters', () => {
  assert.equal(VILLAGE.name, 'Shadebloom Hamlet');
  assert.equal(QUESTS.length, 4);
  assert.deepEqual(QUESTS.map(q => q.target), ['tuskbane', 'silkreaver', 'embercrest', 'stormspine']);
  for (const id of QUESTS.map(q => q.target)) {
    const m = MONSTERS[id];
    assert.ok(m.hp > 1000, m.name);
    assert.ok(m.moves.length >= 3, m.name);
    assert.ok(m.weakness === 'fire' || m.weakness === 'thunder');
    assert.equal(new Set(m.moves.map(x => x.id)).size, m.moves.length);
  }
  assert.deepEqual(WEAPON_IDS, ['longblade', 'cleaver', 'fangs']);
  assert.ok(WEAPONS.longblade.blurb.includes('Flow'));
});

test('save key is mhw-save-v2 and legacy key is remembered', () => {
  assert.equal(SAVE_KEY, 'mhw-save-v2');
  assert.equal(OLD_SAVE_KEY, '8bit-monster-hunter-save-v1');
});

test('terrain: camp is low, summit is high, cliff is steep, path around is walkable', () => {
  const camp = terrainHeight(0, 42);
  const summit = terrainHeight(-16, -34);
  assert.ok(summit > camp + 4, `summit ${summit} camp ${camp}`);
  const cliff = terrainGradient(0.1, 0);
  const meadow = terrainGradient(-28, 18);
  assert.ok(cliff.slope > 1.6, `cliff slope ${cliff.slope}`);
  assert.ok(meadow.slope < 0.8, `meadow slope ${meadow.slope}`);
  // North of the cliff face the rise fades so a hunter can walk to the ridge.
  const path = terrainGradient(1.2, 10);
  assert.ok(path.slope < 1.1, `path slope ${path.slope}`);
  assert.equal(areaAt(0, 42).id, 'camp');
  assert.equal(areaAt(-28, 18).name, 'Thorn Meadow');
  assert.equal(inTallGrass(-20, 24), true);
  assert.equal(inTallGrass(0, 42), false);
});

test('joystick deadzone, clamp, and cooldown sweep', () => {
  assert.equal(joystickVector(0, 0, 70).active, false);
  assert.equal(joystickVector(4, 0, 70).active, false);
  const full = joystickVector(200, 0, 70);
  assert.equal(full.active, true);
  assert.ok(Math.abs(full.x - 1) < 1e-9);
  assert.equal(cooldownFraction(4, 8), 0.5);
  assert.equal(cooldownFraction(0, 8), 0);
  assert.equal(cooldownFraction(3, 0), 0);
});

test('portrait gate only during a hunt', () => {
  assert.equal(portraitBlocked(390, 844, 'hunt'), true);
  assert.equal(portraitBlocked(844, 390, 'hunt'), false);
  assert.equal(portraitBlocked(390, 844, 'village'), false);
  assert.equal(portraitBlocked(390, 844, 'title'), false);
});

test('weapon math: tiers, cleaver charge, flow, sharpness, weakness', () => {
  const a = swingDamage({ weapon: 'longblade', tier: 0 });
  const b = swingDamage({ weapon: 'longblade', tier: 4 });
  assert.ok(b.amount > a.amount);
  const tap = swingDamage({ weapon: 'cleaver', tier: 0, charge: 0 });
  const big = swingDamage({ weapon: 'cleaver', tier: 0, charge: 2 });
  assert.ok(big.amount > tap.amount * 2);
  assert.equal(chargeLevel(0.1), 0);
  assert.equal(chargeLevel(0.5), 1);
  assert.equal(chargeLevel(1.2), 2);
  const still = swingDamage({ weapon: 'longblade', tier: 0, flow: 0, combo: 2 });
  const crest = swingDamage({ weapon: 'longblade', tier: 0, flow: 80, combo: 2 });
  assert.ok(crest.amount > still.amount);
  assert.equal(flowTier(80), 2);
  assert.ok(crest.flowSpend > 0);
  assert.ok(sharpnessMul(10) < sharpnessMul(80));
  assert.equal(sharpnessTier(10), 'blunt');
  const weak = swingDamage({ weapon: 'longblade', tier: 3, weakness: 'fire' });
  const resist = swingDamage({ weapon: 'longblade', tier: 3, weakness: 'thunder' });
  assert.ok(weak.amount > resist.amount);
  assert.equal(weak.weak, true);
  const frenzy = swingDamage({ weapon: 'fangs', frenzy: true });
  const calm = swingDamage({ weapon: 'fangs', frenzy: false });
  assert.ok(frenzy.amount > calm.amount);
  assert.ok(silkbindDamage('fangs', 0, 100, 1, null) > 0);
});

test('hitzones and armor', () => {
  assert.equal(partZone(0, 0, 0, 0, 2), 'head');
  assert.equal(partZone(0, 0, 0, 0, -2), 'tail');
  assert.equal(partZone(0, 0, 0, 2, 0), 'body');
  assert.ok(partMul('head', false) > partMul('body', false));
  assert.ok(partMul('head', true) > partMul('head', false));
  assert.ok(mitigate(30, 4) < mitigate(30, 0));
  assert.equal(mitigate(1, 4), 1);
  assert.equal(mealMods('keen').atk, 1.12);
  assert.equal(mealMods('hearty').hp, 30);
  assert.equal(mealMods('nope').atk, 1);
});

test('enrage, capture window, flee once', () => {
  assert.equal(enrageLevel('tuskbane', 2200, 2200), 0);
  assert.equal(enrageLevel('tuskbane', 1000, 2200), 1);
  assert.equal(enrageLevel('stormspine', 4800 * 0.5, 4800), 1);
  assert.equal(enrageLevel('stormspine', 4800 * 0.2, 4800), 2);
  assert.equal(enrageLevel('stormspine', 0, 4800), 0);
  assert.equal(isCapturable(400, 2000, 0.22), true);
  assert.equal(isCapturable(0, 2000, 0.22), false);
  assert.equal(shouldFlee(500, 2000, 0.3, false), true);
  assert.equal(shouldFlee(500, 2000, 0.3, true), false);
});

test('save defaults, clamps, and legacy migration', () => {
  const d = defaultSave();
  assert.equal(d.version, 2);
  assert.equal(d.weapon, 'longblade');
  assert.equal(d.pouch.draught >= 5, true);
  const junk = mergeSave({ shards: -5, weapon: 'laser', armorTier: 99, questsCleared: ['q1', 'nope'], meal: 'pizza' });
  assert.equal(junk.shards, 0);
  assert.equal(junk.weapon, 'longblade');
  assert.equal(junk.armorTier, 4);
  assert.deepEqual(junk.questsCleared, ['q1']);
  assert.equal(junk.meal, 'hearty');
  const legacy = mergeSave({
    bestScore: 2000, materials: 10, huntsCleared: 4, bladeTier: 3, bowTier: 1,
    armorTier: 2, captures: 2, partBreaks: 5, faints: 1, weaponType: 'bow', muted: true,
  });
  assert.equal(legacy.version, 2);
  assert.ok(legacy.shards > 0);
  assert.equal(legacy.weaponTier.longblade, 3);
  assert.equal(legacy.weaponTier.fangs, 1);
  assert.equal(legacy.weapon, 'fangs');
  assert.equal(legacy.armorTier, 2);
  assert.ok(legacy.questsCleared.includes('q1') && legacy.questsCleared.includes('q3'));
  assert.equal(legacy.stats.captures, 2);
  assert.equal(legacy.settings.muted, true);
  assert.equal(migrateOldSave(null).version, 2);
  const mem = new Map();
  const store = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  store.setItem(OLD_SAVE_KEY, JSON.stringify({ huntsCleared: 1, materials: 4, bladeTier: 1 }));
  const loaded = loadSave(store);
  assert.equal(loaded.weaponTier.longblade, 1);
  assert.ok(loaded.questsCleared.includes('q1'));
  loaded.shards = 77;
  assert.equal(persistSave(loaded, store), true);
  const again = loadSave(store);
  assert.equal(again.shards, 77);
  assert.equal(again.version, 2);
  // Broken legacy JSON must not throw.
  store.setItem(SAVE_KEY, '{');
  store.setItem(OLD_SAVE_KEY, '{');
  assert.equal(loadSave(store).version, 2);
});

test('forge, shop, meals, quest locks, kit', () => {
  let s = defaultSave();
  s = { ...s, shards: 500, parts: { tuskHide: 6, tuskFang: 2 } };
  assert.equal(questUnlocked(s, 'q1'), true);
  assert.equal(questUnlocked(s, 'q2'), false);
  const forged = applyCraft(s, 'weapon', 'cleaver');
  assert.equal(forged.weaponTier.cleaver, 1);
  assert.equal(forged.weapon, 'cleaver');
  assert.ok(forged.shards < s.shards);
  assert.equal(applyCraft(defaultSave(), 'weapon', 'longblade'), null);
  const armored = applyCraft(forged, 'armor');
  assert.equal(armored.armorTier, 1);
  assert.equal(equipWeapon(armored, 'fangs').weapon, 'fangs');
  assert.equal(equipWeapon(armored, 'nope').weapon, 'cleaver');
  const bought = buyItem(armored, 'draught');
  assert.equal(bought.pouch.draught, armored.pouch.draught + 1);
  assert.equal(buyItem({ ...defaultSave(), shards: 0 }, 'trap'), null);
  const { save: pulled, kit } = pullKit(bought);
  assert.ok(kit.draught > 0 && kit.draught <= 5);
  assert.equal(pulled.pouch.draught, bought.pouch.draught - kit.draught);
  const back = refundKit(pulled, kit);
  assert.equal(back.pouch.draught, bought.pouch.draught);
  const cooked = craftDraught({ ...defaultSave(), parts: { herb: 2 }, shards: 0 });
  assert.equal(cooked.pouch.draught, defaultSave().pouch.draught + 1);
  assert.equal(cooked.parts.herb, 1);
  assert.equal(craftDraught(defaultSave()), null);
});

test('rewards: carves, capture bonus, quest credit', () => {
  const slay = computeRewards('tuskbane', { captured: false, breaks: { head: true }, carves: 3, seed: 3 });
  const cap = computeRewards('tuskbane', { captured: true, breaks: { head: true, tail: true }, carves: 0, seed: 3 });
  assert.ok(slay.shards > 0 && cap.shards > slay.shards);
  assert.ok((slay.parts.tuskHide || 0) + (slay.parts.tuskFang || 0) > 0);
  let s = grantRewards(defaultSave(), 'q1', slay, { time: 400, faints: 1, captured: false, breaks: 1 });
  assert.ok(s.questsCleared.includes('q1'));
  assert.equal(s.stats.slays, 1);
  assert.equal(s.stats.faints, 1);
  assert.equal(questUnlocked(s, 'q2'), true);
  s = grantRewards(s, 'q1', cap, { time: 200, captured: true });
  assert.equal(s.stats.captures, 1);
  assert.equal(s.stats.bestTime.q1, 200);
  const counts = collectEndemic(collectEndemic({}, 'verdant'), 'verdant');
  assert.equal(collectEndemic(counts, 'verdant'), null);
  assert.equal(endemicBuff(counts).hp, 30);
  assert.equal(TIER_NAMES[3], 'Ember');
});

test('hunt moves the hunter and locks the camera-relative forward axis', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 2 });
  const z0 = h.player.z;
  for (let i = 0; i < 20; i++) stepHunt(h, { moveY: 1, camYaw: 0 }, 0.05);
  assert.ok(h.player.z > z0 + 2, `z ${h.player.z}`);
  assert.equal(huntStatus(h).quest, 'q1');
  assert.equal(huntStatus(h).outcome, null);
});

test('melee connects, head breaks, and flow rises on the long blade', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  face(h);
  h.monster.yaw = Math.atan2(h.player.x - h.monster.x, h.player.z - h.monster.z);
  h.monster.parts.head.hp = 30;
  const before = h.monster.hp;
  for (let i = 0; i < 48; i++) {
    face(h);
    h.monster.yaw = Math.atan2(h.player.x - h.monster.x, h.player.z - h.monster.z);
    h.monster.state = 'topple';
    h.monster.topple = 3;
    h.monster.alive = true;
    stepHunt(h, { attack: i % 6 === 0 }, 0.05);
  }
  assert.ok(h.monster.hp < before, `hp ${h.monster.hp}`);
  assert.equal(h.breaks.head, true);
  assert.ok(h.player.flow > 0, `flow ${h.player.flow}`);
});

test('dodge i-frames ignore a point-blank stomp', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  face(h);
  h.monster.discovered = true;
  h.monster.state = 'active';
  h.monster.move = MONSTERS.tuskbane.moves.find(m => m.id === 'stomp');
  h.monster.moveT = 0.2;
  h.monster.didHit = false;
  h.monster.mark = { x: h.monster.x, z: h.monster.z };
  h.player.iFrame = 0.5;
  const hp = h.player.hp;
  stepHunt(h, {}, 0.05);
  assert.equal(h.player.hp, hp);
});

test('a stomp without i-frames hurts, and three faints fail the quest', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  face(h);
  h.player.invuln = 0;
  h.monster.discovered = true;
  h.monster.state = 'active';
  h.monster.move = { ...MONSTERS.tuskbane.moves.find(m => m.id === 'stomp') };
  h.monster.moveT = 0.2;
  h.monster.didHit = false;
  h.monster.mark = { x: h.monster.x, z: h.monster.z };
  stepHunt(h, {}, 0.05);
  assert.ok(h.player.hp < h.player.maxHp, `hp ${h.player.hp}`);
  h.player.hp = 1;
  h.player.maxHp = 1;
  h.player.faints = 2;
  h.player.invuln = 0;
  h.player.iFrame = 0;
  h.monster.state = 'active';
  h.monster.moveT = 0.2;
  h.monster.didHit = false;
  h.monster.alive = true;
  stepHunt(h, {}, 0.05);
  assert.equal(h.outcome.result, 'lose');
  assert.equal(h.outcome.reason, 'faint');
  assert.equal(h.player.faints, 3);
});

test('silk spends a charge and climbs the cliff face', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  assert.equal(h.player.silk, 2);
  h.player.x = -0.4;
  h.player.z = -6;
  h.player.y = terrainHeight(h.player.x, h.player.z);
  const y0 = h.player.y;
  stepHunt(h, { silk: true, camYaw: Math.PI / 2, moveY: 1 }, 0.05);
  assert.equal(h.player.silk, 1);
  for (let i = 0; i < 30; i++) stepHunt(h, { camYaw: Math.PI / 2, moveY: 1 }, 0.05);
  assert.ok(h.player.y > y0 + 1.5 || h.player.x > 2, `y ${h.player.y} x ${h.player.x} from ${y0}`);
  // Recharge.
  h.player.silkCd = [0.05];
  h.player.silk = 1;
  stepHunt(h, {}, 0.05);
  assert.equal(h.player.silk, 2);
});

test('low health sends the monster fleeing toward its nest', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  h.monster.hp = Math.floor(h.monster.maxHp * 0.25);
  h.monster.discovered = true;
  h.monster.state = 'aggro';
  stepHunt(h, {}, 0.05);
  assert.equal(h.monster.fled, true);
  assert.equal(h.monster.state, 'flee');
  const nest = MONSTERS.tuskbane.nest;
  for (let i = 0; i < 400; i++) stepHunt(h, {}, 0.05);
  const d = Math.hypot(h.monster.x - nest.x, h.monster.z - nest.z);
  assert.ok(d < 3 || h.monster.state === 'sleep', `state ${h.monster.state} d ${d}`);
});

test('two drowsy vials on a sleeping monster capture it', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  h.monster.state = 'sleep';
  h.monster.sleep = true;
  h.monster.hp = 200;
  h.player.x = h.monster.x + 2;
  h.player.z = h.monster.z;
  h.player.items.tranq = 2;
  stepHunt(h, { item: 'tranq' }, 0.05);
  assert.equal(h.monster.tranq, 1);
  assert.equal(h.outcome, null);
  for (let i = 0; i < 10; i++) stepHunt(h, {}, 0.05);
  stepHunt(h, { item: 'tranq' }, 0.05);
  assert.equal(h.outcome && h.outcome.result, 'capture');
});

test('snare plus vials captures an awake monster', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  face(h);
  h.monster.state = 'aggro';
  h.monster.discovered = true;
  h.player.items.trap = 1;
  h.player.items.tranq = 2;
  stepHunt(h, { item: 'trap' }, 0.05);
  assert.ok(h.trap);
  // Drag the monster onto the trap.
  h.monster.x = h.trap.x;
  h.monster.z = h.trap.z;
  stepHunt(h, {}, 0.05);
  assert.ok(h.monster.trapped > 0, 'snared');
  h.player.x = h.monster.x + 1;
  h.player.z = h.monster.z;
  stepHunt(h, { item: 'tranq' }, 0.05);
  for (let i = 0; i < 10; i++) stepHunt(h, {}, 0.05);
  h.player.x = h.monster.x + 1;
  h.player.z = h.monster.z;
  stepHunt(h, { item: 'tranq' }, 0.05);
  assert.equal(h.outcome && h.outcome.result, 'capture');
});

test('thread the beast, steer, and slam', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  fillRide(h);
  assert.equal(interactPrompt(h).type, 'ride');
  assert.equal(tryBeginRide(h), true);
  assert.equal(h.player.ridingMonster, true);
  const yaw0 = h.monster.yaw;
  stepHunt(h, { moveX: 1, moveY: 1 }, 0.1);
  assert.notEqual(h.monster.yaw, yaw0);
  const hp = h.monster.hp;
  stepHunt(h, { silk: true }, 0.05);
  assert.equal(h.player.ridingMonster, false);
  assert.ok(h.monster.hp < hp);
  assert.equal(h.monster.state, 'topple');
});

test('frenzy toggles, cleaver charge releases, timer can fail the quest', () => {
  const save = equipWeapon(defaultSave(), 'fangs');
  const h = createHunt({ questId: 'q1', save, seed: 1 });
  stepHunt(h, { special: true }, 0.05);
  assert.equal(h.player.frenzy, true);
  const stam = h.player.stam;
  for (let i = 0; i < 10; i++) stepHunt(h, {}, 0.05);
  assert.ok(h.player.stam < stam);
  const c = createHunt({ questId: 'q1', save: equipWeapon(defaultSave(), 'cleaver'), seed: 1 });
  face(c);
  c.monster.state = 'sleep';
  c.monster.sleep = true;
  // Hold for a full third-level charge, then release.
  for (let i = 0; i < 26; i++) stepHunt(c, { attackHeld: true }, 0.05);
  assert.ok(c.player.charge >= 1.15 || c.player.charging || c.player.action === 'charge', `charge ${c.player.charge}`);
  const hp = c.monster.hp;
  stepHunt(c, { attackHeld: false }, 0.05);
  for (let i = 0; i < 20; i++) stepHunt(c, {}, 0.05);
  assert.ok(c.monster.hp < hp, 'charged cut landed');
  c.time = c.quest.time - 0.02;
  c.outcome = null;
  c.monster.alive = true;
  stepHunt(c, {}, 0.05);
  assert.equal(c.outcome.reason, 'time');
});

test('gathering, endemic wisps, camp rest, and slay rewards path', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 4 });
  const herb = h.nodes.find(n => n.kind === 'herb');
  h.player.x = herb.x;
  h.player.z = herb.z;
  stepHunt(h, { interact: true }, 0.05);
  assert.equal(h.gathered.herb, 1);
  const wisp = h.endemic[0];
  h.player.x = wisp.x;
  h.player.z = wisp.z;
  const max0 = h.player.maxHp;
  stepHunt(h, { interact: true }, 0.05);
  assert.ok(h.player.maxHp > max0);
  h.player.x = 0;
  h.player.z = 42;
  h.player.hp = 10;
  stepHunt(h, { interact: true }, 0.05);
  assert.equal(h.player.hp, h.player.maxHp);
  assert.ok(h.player.items.draught >= 5);
  slayNow(h);
  assert.equal(h.phase, 'carve');
  h.player.x = h.monster.x + 1;
  h.player.z = h.monster.z;
  stepHunt(h, { interact: true }, 0.05);
  stepHunt(h, { interact: true }, 0.05);
  stepHunt(h, { interact: true }, 0.05);
  assert.equal(h.outcome.result, 'win');
  assert.equal(h.outcome.carves, 3);
});

test('counter thread negates a hit and bites back', () => {
  const h = createHunt({ questId: 'q1', save: defaultSave(), seed: 1 });
  face(h);
  h.player.invuln = 0;
  h.player.counter = 0.5;
  h.player.action = 'counter';
  h.player.actionTime = 0.5;
  h.monster.discovered = true;
  h.monster.state = 'active';
  h.monster.move = { ...MONSTERS.tuskbane.moves.find(m => m.id === 'stomp') };
  h.monster.moveT = 0.2;
  h.monster.didHit = false;
  const hp = h.player.hp;
  const mhp = h.monster.hp;
  stepHunt(h, {}, 0.05);
  assert.equal(h.player.hp, hp);
  assert.ok(h.monster.hp < mhp);
  assert.ok(h.player.flow >= 30);
});

test('clamp stays inside bounds', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
});

test('worker MIME map covers the static hunt', async () => {
  const { mimeFor } = await import('../cloudflare/worker.js');
  assert.equal(mimeFor('/index.html'), 'text/html; charset=utf-8');
  assert.equal(mimeFor('/js/main.js'), 'text/javascript; charset=utf-8');
  assert.equal(mimeFor('/assets/models/hunter.glb'), 'model/gltf-binary');
  assert.equal(mimeFor('/manifest.webmanifest'), 'application/manifest+json; charset=utf-8');
  assert.equal(mimeFor('/assets/ui/splash.png'), 'image/png');
  assert.equal(mimeFor('/assets/ui/splash.webp'), 'image/webp');
  assert.equal(mimeFor('/sw.js'), 'text/javascript; charset=utf-8');
});

console.log(`\n${passed} tests passed${process.exitCode ? ' (failures above)' : ''}`);
