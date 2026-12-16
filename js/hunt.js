// Shadebloom Hollow — hunt simulation. Pure: no DOM, no rendering.
// stepHunt(hunt, input, dt) advances one frame.

import {
  MONSTERS, QUESTS, questById, WEAPON_IDS, MEALS, mealMods, endemicBuff, collectEndemic,
  GATHER_NODES, ENDEMIC_SPAWNS, SMALL_SPAWNS, AREAS,
  terrainHeight, terrainGradient, resolveCircle, inTallGrass, areaAt,
  makeRng, clamp, wrapAngle, lookYaw, dist2d,
  swingDamage, silkbindDamage, mitigate, partZone, partMul,
  chargeLevel, flowTier, isCapturable, shouldFlee, enrageLevel,
  ITEMS, sharpnessMul,
} from './logic.js';

const SILK_MAX = 2;
const SILK_CD = 8;
const ROLL_STAM = 20;
const IFRAMES = 0.3;
const ROLL_TIME = 0.46;
const RIDE_TIME = 7.2;
const RIDE_NEED = 100;
const TRANQ_TIME = 14;

function emptyInput(raw = {}) {
  return {
    moveX: clamp(raw.moveX || 0, -1, 1),
    moveY: clamp(raw.moveY || 0, -1, 1),
    camYaw: Number.isFinite(raw.camYaw) ? raw.camYaw : 0,
    attack: !!raw.attack,
    attackHeld: !!raw.attackHeld,
    special: !!raw.special,
    dodge: !!raw.dodge,
    silk: !!raw.silk,
    interact: !!raw.interact,
    crouch: !!raw.crouch,
    lockToggle: !!raw.lockToggle,
    mountToggle: !!raw.mountToggle,
    scout: !!raw.scout,
    finish: !!raw.finish,
    item: raw.item || null,
  };
}

function toast(h, text) {
  h.toast = { text, t: 2.4 };
}

function sfx(h, id) { h.fx.push({ sfx: id }); }

function floatNum(h, x, z, y, text, kind) {
  h.floats.push({ x, z, y, text: String(text), kind, t: 0.85 });
  if (h.floats.length > 18) h.floats.shift();
}

export function createHunt({ questId = 'q1', save = {}, kit = null, seed = 1 } = {}) {
  const quest = questById(questId);
  const def = MONSTERS[quest.target];
  const meal = mealMods(MEALS.some(m => m.id === save.meal) ? save.meal : 'hearty');
  const weapon = WEAPON_IDS.includes(save.weapon) ? save.weapon : 'longblade';
  const tier = clamp(save.weaponTier?.[weapon] | 0, 0, 4);
  const armor = clamp(save.armorTier | 0, 0, 4);
  const rng = makeRng(seed);
  const maxHp = 100 + meal.hp;
  const maxStam = 100 + meal.stam;
  const home = def.home;
  const mon = {
    id: def.id,
    name: def.name,
    x: home.x, z: home.z, y: terrainHeight(home.x, home.z),
    yaw: rng() * Math.PI * 2,
    hp: def.hp, maxHp: def.hp,
    parts: {
      head: { hp: Math.round(def.hp * def.parts.head), max: Math.round(def.hp * def.parts.head), broken: false },
      tail: { hp: Math.round(def.hp * def.parts.tail), max: Math.round(def.hp * def.parts.tail), broken: false },
    },
    state: 'wander',
    move: null,
    moveT: 0,
    didHit: false,
    aimYaw: 0,
    mark: null,
    strikes: [],
    cd: 0.6,
    fled: false,
    sleep: false,
    trapped: 0,
    tranq: 0,
    tranqT: 0,
    ride: 0,
    rideable: false,
    enrage: 0,
    enrageAnnounced: 0,
    discovered: false,
    topple: 0,
    hitFlash: 0,
    alive: true,
    wanderT: 1,
    wander: { ...home },
  };
  return {
    seed,
    rng,
    quest,
    time: 0,
    phase: 'play',
    outcome: null,
    areaId: 'camp',
    areaName: 'Lantern Camp',
    scout: 0,
    shake: 0,
    toast: { text: quest.name, t: 2.8 },
    fx: [],
    floats: [],
    telegraphs: [],
    projectiles: [],
    zones: [],
    trap: null,
    carvesLeft: 0,
    carveTime: 0,
    breaks: { head: false, tail: false },
    endemic: ENDEMIC_SPAWNS.map(e => ({ ...e, used: false })),
    nodes: GATHER_NODES.map(n => ({ ...n, used: false, respawn: 0 })),
    endemicCounts: {},
    gathered: {},
    meal,
    weapon,
    tier,
    armor,
    cat: { x: -2.4, z: 39.2, yaw: 0, cd: 1.5, healCd: 4 },
    dog: { x: 2.6, z: 38.4, yaw: 0 },
    smalls: SMALL_SPAWNS.map((s, i) => ({
      id: i, kind: s.kind, x: s.x, z: s.z, yaw: 0,
      hp: s.kind === 'pebblit' ? 36 : 26,
      maxHp: s.kind === 'pebblit' ? 36 : 26,
      alive: true, cd: 0.8, respawn: 0,
    })),
    player: {
      x: 0, z: 42, y: terrainHeight(0, 42),
      yaw: lookYaw(0, 42, 0, 20),
      vy: 0,
      grounded: true,
      hp: maxHp, maxHp,
      stam: maxStam, maxStam,
      stamDelay: 0,
      sharp: 100,
      weapon, tier,
      combo: 0, comboT: 0,
      flow: 0, flowIdle: 0,
      charge: 0, charging: false,
      frenzy: false, afterglow: 0,
      iFrame: 0,
      action: 'idle', actionTime: 0,
      anim: 'idle',
      swing: null,
      buffer: null,
      silk: SILK_MAX,
      silkCd: [],
      dashT: 0, dashYaw: 0,
      wallrun: false, wallT: 0,
      lock: false,
      mountedDog: false,
      ridingMonster: false,
      rideT: 0,
      crouch: false,
      invuln: 1.2,
      faints: 0,
      hyper: 0,
      items: {
        draught: kit?.draught ?? 5,
        strong: kit?.strong ?? 2,
        trap: kit?.trap ?? 1,
        tranq: kit?.tranq ?? 4,
        ration: kit?.ration ?? 2,
      },
      moving: false,
    },
    monster: mon,
  };
}

export function interactPrompt(h) {
  if (!h || h.outcome) return null;
  const p = h.player;
  const m = h.monster;
  if (p.ridingMonster) return { type: 'slam', label: 'Slam' };
  if (h.phase === 'carve' && m && dist2d(p.x, p.z, m.x, m.z) < mRadius(m) + 1.6 && h.carvesLeft > 0) {
    return { type: 'carve', label: `Carve (${h.carvesLeft})` };
  }
  if (m?.alive && m.rideable && !p.mountedDog && dist2d(p.x, p.z, m.x, m.z) < mRadius(m) + 1.8) {
    return { type: 'ride', label: 'Thread the beast' };
  }
  for (const n of h.nodes) {
    if (!n.used && dist2d(p.x, p.z, n.x, n.z) < 1.7) return { type: 'gather', id: n.id, label: 'Gather' };
  }
  for (const e of h.endemic) {
    if (!e.used && dist2d(p.x, p.z, e.x, e.z) < 1.55) return { type: 'endemic', label: 'Collect wisp' };
  }
  if (dist2d(p.x, p.z, 0, 42) < 3.4) return { type: 'camp', label: 'Field camp' };
  return null;
}

function mRadius(m) {
  return MONSTERS[m.id]?.radius ?? 1.4;
}

function silkReady(p) {
  return p.silk > 0 && !p.ridingMonster;
}

function spendSilk(p) {
  if (p.silk <= 0) return false;
  p.silk -= 1;
  p.silkCd.push(SILK_CD);
  return true;
}

function tickSilk(p, dt) {
  const next = [];
  for (const c of p.silkCd) {
    const t = c - dt;
    if (t <= 0) p.silk = Math.min(SILK_MAX, p.silk + 1);
    else next.push(t);
  }
  p.silkCd = next;
}

function facingInput(input, fallbackYaw) {
  const mag = Math.hypot(input.moveX, input.moveY);
  if (mag < 0.25) return fallbackYaw;
  const yaw = input.camYaw;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const vx = rx * input.moveX + fx * input.moveY;
  const vz = rz * input.moveX + fz * input.moveY;
  return Math.atan2(vx, vz);
}

function canAct(p) {
  if (p.ridingMonster) return false;
  if (p.actionTime > 0 && ['attack', 'special', 'dodge', 'item', 'sharpen', 'stun', 'faint', 'silk', 'counter'].includes(p.action)) {
    return false;
  }
  return true;
}

function startSwing(h, spec) {
  const p = h.player;
  p.action = spec.action || 'attack';
  p.actionTime = spec.time;
  p.swing = spec;
  p.charging = false;
  p.buffer = null;
  p.swingId = (p.swingId || 0) + 1;
  p.stamDelay = Math.max(p.stamDelay, 0.35);
  sfx(h, 'swing');
}

function tryAttack(h) {
  const p = h.player;
  if (p.mountedDog) { dismountHop(h); return; }
  if (!canAct(p) || p.charging) return;
  const w = p.weapon;
  if (w === 'cleaver') return; // cleaver fires on release
  const chain = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
  p.combo = chain;
  p.comboT = 0.9;
  const fast = w === 'fangs' && (p.frenzy || p.afterglow > 0);
  const time = (w === 'fangs' ? 0.2 : 0.42) * (fast ? (p.frenzy ? 0.62 : 0.8) : 1);
  startSwing(h, {
    action: 'attack',
    time,
    hitIn: time * 0.42,
    combo: chain,
    charge: 0,
    kind: 'swing',
    range: w === 'fangs' ? 2.7 : 3.15,
    arc: w === 'fangs' ? 1.5 : 1.9,
  });
}

function releaseCleaver(h) {
  const p = h.player;
  if (!p.charging) return;
  const lv = chargeLevel(p.charge);
  p.charge = 0;
  p.charging = false;
  const time = 0.34 + lv * 0.12;
  startSwing(h, {
    action: 'attack',
    time,
    hitIn: time * 0.45,
    combo: lv,
    charge: lv,
    kind: 'swing',
    range: 3.55 + lv * 0.15,
    arc: 1.7,
  });
}

function trySpecial(h) {
  const p = h.player;
  const m = h.monster;
  if (p.ridingMonster) { slamRide(h); return; }
  if (p.mountedDog) return;
  if (p.weapon === 'cleaver' && p.charging) {
    // Shoulder tackle: hyper armor, keep the charge, small hit.
    p.hyper = 0.48;
    p.action = 'special';
    p.actionTime = 0.38;
    p.swing = { action: 'special', time: 0.38, hitIn: 0.16, combo: 0, charge: 0, kind: 'tackle', range: 2.8, arc: 1.2, fixed: 14 };
    sfx(h, 'swing');
    return;
  }
  if (!canAct(p)) return;
  if (p.weapon === 'longblade') {
    if (p.flow >= 70 && m?.alive && !(m.state === 'windup')) {
      const snap = p.flow;
      p.flow = Math.max(0, p.flow - 34);
      startSwing(h, {
        action: 'special', time: 0.55, hitIn: 0.28, combo: 2, charge: 0, kind: 'reap',
        range: 3.6, arc: 2.4, flowMul: 1.2, flowSnapshot: snap,
      });
      return;
    }
    // Counter stance.
    p.action = 'counter';
    p.actionTime = 0.55;
    p.swing = null;
    p.counter = 0.55;
    p.stam = Math.max(0, p.stam - 8);
    sfx(h, 'silk');
    return;
  }
  if (p.weapon === 'fangs') {
    if (p.afterglow >= 100) {
      p.afterglow = 0;
      startSwing(h, {
        action: 'special', time: 0.72, hitIn: 0.12, combo: 0, charge: 0, kind: 'dance',
        range: 3.1, arc: 2.6, hits: 5, hitGap: 0.1,
      });
      return;
    }
    p.frenzy = !p.frenzy;
    toast(h, p.frenzy ? 'Frenzy' : 'Frenzy faded');
    sfx(h, 'silk');
    return;
  }
  // Cleaver, not charging: brace, adding charge and a short hyper-armor.
  if (!canAct(p)) return;
  p.charging = true;
  p.charge = Math.min(1.2, p.charge + 0.5);
  p.hyper = 0.35;
  p.action = 'charge';
  p.actionTime = 0.2;
}

function tryDodge(h, input) {
  const p = h.player;
  if (p.ridingMonster || p.mountedDog) return;
  if (p.action === 'faint' || p.action === 'dodge') return;
  if (p.stam < ROLL_STAM) { toast(h, 'Out of stamina'); return; }
  p.stam -= ROLL_STAM;
  p.stamDelay = 0.7;
  p.action = 'dodge';
  p.actionTime = ROLL_TIME;
  p.iFrame = IFRAMES;
  p.swing = null;
  p.charging = false;
  p.dashYaw = facingInput(input, p.yaw);
  p.yaw = p.dashYaw;
  sfx(h, 'swing');
}

function trySilk(h, input) {
  const p = h.player;
  if (p.ridingMonster) { slamRide(h); return; }
  if (p.action === 'faint') return;
  if (!spendSilk(p)) { toast(h, 'Threadling is gathering silk'); return; }
  p.action = 'silk';
  p.actionTime = 0.42;
  p.swing = null;
  p.charging = false;
  p.dashT = 0.4;
  p.dashYaw = facingInput(input, p.yaw);
  p.yaw = p.dashYaw;
  p.vy = p.grounded ? 6.4 : 3.4;
  p.grounded = false;
  p.mountedDog = false;
  p.iFrame = 0.12;
  sfx(h, 'silk');
}

function dismountHop(h) {
  const p = h.player;
  p.mountedDog = false;
  p.action = 'attack';
  p.actionTime = 0.35;
  p.dashT = 0.22;
  p.dashYaw = p.yaw;
  p.vy = 4.2;
  p.swing = { action: 'attack', time: 0.35, hitIn: 0.18, combo: 0, charge: 0, kind: 'swing', range: 3.2, arc: 1.4 };
}

function tryBeginRide(h) {
  const p = h.player;
  const m = h.monster;
  if (!m?.alive || !m.rideable || p.ridingMonster) return false;
  if (dist2d(p.x, p.z, m.x, m.z) > mRadius(m) + 1.9) return false;
  p.ridingMonster = true;
  p.mountedDog = false;
  p.rideT = RIDE_TIME;
  p.action = 'ride';
  p.actionTime = 0;
  p.charging = false;
  p.swing = null;
  m.state = 'ridden';
  m.rideable = false;
  m.ride = 0;
  toast(h, 'Threaded — steer, then slam');
  sfx(h, 'ride');
  return true;
}

function endRide(h, slammed) {
  const p = h.player;
  const m = h.monster;
  p.ridingMonster = false;
  p.rideT = 0;
  if (!m?.alive) return;
  m.state = 'topple';
  m.topple = slammed ? 2.6 : 1.6;
  m.move = null;
  if (slammed) {
    const bonus = terrainGradient(m.x, m.z).slope > 1.05 ? 1.55 : 1;
    const dmg = Math.round((180 + p.tier * 40) * bonus);
    hurtMonster(h, dmg, 'head', { ride: true, slam: true });
    h.shake = Math.min(1, h.shake + 0.7);
    toast(h, bonus > 1 ? 'Slammed into the rock' : 'Slam');
  }
}

function slamRide(h) {
  if (!h.player.ridingMonster) return;
  endRide(h, true);
}

function hurtPlayer(h, raw, source) {
  const p = h.player;
  if (p.iFrame > 0 || p.invuln > 0 || p.hp <= 0 || p.ridingMonster) return false;
  if (p.counter > 0 && h.monster?.alive && source !== 'tick') {
    // Counter Thread: negate and riposte.
    p.counter = 0;
    p.actionTime = 0.05;
    p.flow = Math.min(100, p.flow + 36);
    p.iFrame = 0.25;
    const dmg = silkbindDamage(p.weapon, p.tier, p.sharp, h.meal.atk, MONSTERS[h.monster.id].weakness);
    hurtMonster(h, Math.round(dmg * 1.25), 'head', { counter: true, silk: true });
    toast(h, 'Counter Thread');
    sfx(h, 'hit');
    return false;
  }
  if (p.hyper > 0) {
    const dmg = mitigate(raw * 0.45, p.armor, h.meal.taken);
    p.hp = Math.max(1, p.hp - dmg);
    floatNum(h, p.x, p.z, p.y + 1.6, dmg, 'player');
    return true;
  }
  const dmg = mitigate(raw, p.armor, h.meal.taken);
  p.hp -= dmg;
  p.stamDelay = Math.max(p.stamDelay, 0.4);
  floatNum(h, p.x, p.z, p.y + 1.7, dmg, 'player');
  h.shake = Math.min(1, h.shake + 0.45);
  sfx(h, 'hurt');
  if (p.hp <= 0) {
    faint(h);
  } else if (source !== 'tick') {
    p.action = 'stun';
    p.actionTime = 0.22;
    p.swing = null;
    p.charging = false;
  }
  return true;
}

function faint(h) {
  const p = h.player;
  p.faints += 1;
  p.hp = 0;
  p.action = 'faint';
  p.actionTime = 1.15;
  p.mountedDog = false;
  p.ridingMonster = false;
  p.frenzy = false;
  sfx(h, 'cart');
  if (p.faints >= 3) {
    h.outcome = { result: 'lose', reason: 'faint' };
    toast(h, 'Three faints — the quest fails');
  } else {
    toast(h, `Faint ${p.faints} / 3`);
  }
}

function respawn(h) {
  const p = h.player;
  p.x = 0; p.z = 42; p.y = terrainHeight(0, 42);
  p.vy = 0;
  p.hp = p.maxHp;
  p.stam = p.maxStam;
  p.sharp = Math.max(p.sharp, 70);
  p.invuln = 2.4;
  p.action = 'idle';
  p.actionTime = 0;
  p.iFrame = 0;
  h.monster.discovered = true;
  if (h.monster.state !== 'dead' && h.monster.state !== 'sleep' && h.monster.state !== 'flee') {
    h.monster.state = 'wander';
    h.monster.move = null;
  }
}

function hurtMonster(h, amount, zone, flags = {}) {
  const m = h.monster;
  const p = h.player;
  if (!m.alive || amount <= 0) return;
  const brokenAlready = !!m.parts[zone]?.broken;
  const mul = partMul(zone || 'body', brokenAlready);
  const dmg = Math.max(1, Math.round(amount * (zone ? mul : 1)));
  // partMul already expects to scale the hit. If zone is provided, `amount` is pre-zone.
  // Callers pass pre-zone damage and a zone. If I both multiply here AND the caller multiplied, it'd double.
  // Convention: amount is RAW (pre hitzone). This function applies hitzone.
  m.hp -= dmg;
  m.hitFlash = 0.12;
  h.fx.push({ sfx: 'hit', weak: zone === 'head' });
  floatNum(h, m.x, m.z, m.y + 1.8, dmg, zone === 'head' ? 'weak' : 'hit');
  if (m.parts[zone] && !m.parts[zone].broken) {
    m.parts[zone].hp -= dmg;
    if (m.parts[zone].hp <= 0) {
      m.parts[zone].broken = true;
      h.breaks[zone] = true;
      m.topple = Math.max(m.topple, 1.25);
      if (m.state !== 'flee' && m.state !== 'ridden' && m.state !== 'dead') m.state = 'topple';
      toast(h, zone === 'head' ? 'Head broken' : 'Tail broken');
      sfx(h, 'break');
      m.ride += 30;
    }
  }
  if (!flags.noGauge) {
    let g = flags.silk || flags.counter ? 24 : flags.slam ? 0 : 5;
    if (flags.tackle) g = 8;
    m.ride += g;
  }
  if (m.ride >= RIDE_NEED && m.alive && m.hp > 0) m.rideable = true;
  if (m.state === 'sleep') {
    m.state = 'aggro';
    m.sleep = false;
    toast(h, `${m.name} wakes`);
  }
  const en = enrageLevel(m.id, Math.max(0, m.hp), m.maxHp);
  if (en > m.enrageAnnounced) {
    m.enrage = en;
    m.enrageAnnounced = en;
    toast(h, en >= 2 ? `${m.name} enters a second fury` : `${m.name} enrages`);
    sfx(h, 'roar');
  } else m.enrage = en;
  if (m.hp <= 0) {
    m.hp = 0;
    killMonster(h, 'slay');
  }
}

function killMonster(h, how) {
  const m = h.monster;
  m.alive = false;
  m.hp = 0;
  m.state = 'dead';
  m.rideable = false;
  h.player.ridingMonster = false;
  if (how === 'capture') {
    h.outcome = { result: 'capture', reason: 'capture' };
    h.phase = 'play';
    sfx(h, 'capture');
    toast(h, `${m.name} captured`);
    return;
  }
  h.phase = 'carve';
  h.carvesLeft = 3;
  h.carveTime = 26;
  sfx(h, 'win');
  toast(h, `${m.name} slain — carve`);
}

function carve(h) {
  if (h.phase !== 'carve' || h.carvesLeft <= 0) return;
  const p = h.player;
  const m = h.monster;
  if (dist2d(p.x, p.z, m.x, m.z) > mRadius(m) + 1.7) return;
  h.carvesLeft -= 1;
  sfx(h, 'gather');
  toast(h, h.carvesLeft ? `Carved — ${h.carvesLeft} left` : 'Last carve');
  if (h.carvesLeft <= 0) finishCarve(h);
}

function finishCarve(h) {
  if (h.outcome || h.phase !== 'carve') return;
  const carves = 3 - h.carvesLeft;
  h.outcome = { result: 'win', reason: 'slay', carves };
  h.phase = 'done';
}

function checkCapture(h) {
  const m = h.monster;
  if (!m.alive) return;
  const asleep = m.state === 'sleep';
  const held = m.trapped > 0 || asleep;
  if (held && m.tranq >= 2) killMonster(h, 'capture');
}

function useItem(h, id) {
  const p = h.player;
  if (p.ridingMonster || p.action === 'faint') return;
  if (!canAct(p) && id !== 'trap') return;
  if (id === 'whetstone') {
    p.action = 'sharpen';
    p.actionTime = 1.25;
    p.sharp = 100;
    p.charging = false;
    toast(h, 'Sharpened');
    sfx(h, 'item');
    return;
  }
  if ((p.items[id] | 0) <= 0) { toast(h, 'None left'); return; }
  const m = h.monster;
  if (id === 'draught' || id === 'strong') {
    if (p.hp >= p.maxHp) { toast(h, 'Health is full'); return; }
    p.items[id] -= 1;
    const heal = ITEMS[id].heal;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    p.action = 'item';
    p.actionTime = 0.45;
    floatNum(h, p.x, p.z, p.y + 1.5, `+${heal}`, 'heal');
    sfx(h, 'item');
    return;
  }
  if (id === 'ration') {
    p.items[id] -= 1;
    p.stam = Math.min(p.maxStam, p.stam + ITEMS.ration.stam);
    p.action = 'item';
    p.actionTime = 0.3;
    sfx(h, 'item');
    return;
  }
  if (id === 'trap') {
    p.items[id] -= 1;
    h.trap = { x: p.x, z: p.z, life: 22, sprung: false };
    toast(h, 'Snare armed');
    sfx(h, 'item');
    return;
  }
  if (id === 'tranq') {
    if (!m?.alive || dist2d(p.x, p.z, m.x, m.z) > 8) { toast(h, 'Too far to throw'); return; }
    p.items[id] -= 1;
    m.tranq += 1;
    m.tranqT = TRANQ_TIME;
    p.action = 'item';
    p.actionTime = 0.28;
    toast(h, m.tranq >= 2 ? 'Drowsy enough' : 'Drowsy vial');
    sfx(h, 'item');
    checkCapture(h);
  }
}

function doInteract(h) {
  const prompt = interactPrompt(h);
  if (!prompt) return;
  if (prompt.type === 'carve') { carve(h); return; }
  if (prompt.type === 'ride') { tryBeginRide(h); return; }
  if (prompt.type === 'slam') { slamRide(h); return; }
  if (prompt.type === 'gather') {
    const n = h.nodes.find(x => x.id === prompt.id);
    if (n && !n.used) {
      n.used = true;
      n.respawn = 45;
      h.gathered[n.kind] = (h.gathered[n.kind] || 0) + 1;
      toast(h, n.kind === 'herb' ? 'Bitter herb' : n.kind === 'honey' ? 'Hollow honey' : 'Rift ore');
      sfx(h, 'gather');
    }
    return;
  }
  if (prompt.type === 'endemic') {
    const e = h.endemic.find(x => !x.used && dist2d(h.player.x, h.player.z, x.x, x.z) < 1.55);
    if (!e) return;
    const next = collectEndemic(h.endemicCounts, e.kind);
    if (!next) { toast(h, 'That wisp will not stack further'); return; }
    e.used = true;
    h.endemicCounts = next;
    const buff = endemicBuff(next);
    const meal = h.meal;
    h.player.maxHp = 100 + meal.hp + buff.hp;
    h.player.hp = Math.min(h.player.maxHp, h.player.hp + (e.kind === 'verdant' ? 15 : 0));
    h.player.maxStam = 100 + meal.stam + buff.stam;
    toast(h, e.kind === 'verdant' ? 'Verdant wisp' : e.kind === 'amber' ? 'Amber wisp' : 'Crimson wisp');
    sfx(h, 'gather');
    return;
  }
  if (prompt.type === 'camp') {
    h.player.hp = h.player.maxHp;
    h.player.stam = h.player.maxStam;
    h.player.sharp = 100;
    // Herbs gathered this hunt can be cooked once each at camp.
    const herbs = h.gathered.herb || 0;
    if (herbs > 0) {
      h.player.items.draught += herbs;
      h.gathered.herb = 0;
      toast(h, `Rested — cooked ${herbs} draught${herbs > 1 ? 's' : ''}`);
    } else toast(h, 'Rested at camp');
    sfx(h, 'item');
  }
}

function resolveSwing(h) {
  const p = h.player;
  const spec = p.swing;
  if (!spec) return;
  const hits = spec.hits || 1;
  const idx = spec.hitIndex || 0;
  const flowNow = spec.flowSnapshot != null ? spec.flowSnapshot : p.flow;
  const dmgBase = spec.fixed != null
    ? spec.fixed
    : swingDamage({
      weapon: p.weapon, tier: p.tier, combo: spec.combo, charge: spec.charge,
      frenzy: p.frenzy, flow: flowNow, sharpness: p.sharp, mealAtk: attackMul(h),
      weakness: h.monster?.id ? MONSTERS[h.monster.id].weakness : null,
    }).amount;
  let amount = dmgBase;
  if (spec.kind === 'dance') amount = Math.max(1, Math.round(dmgBase * 0.85));
  if (spec.kind === 'reap') amount = Math.round(amount * (spec.flowMul || 1.2));
  if (spec.kind === 'tackle') amount = spec.fixed;
  const meta = swingDamage({
    weapon: p.weapon, tier: p.tier, combo: spec.combo, charge: spec.charge,
    frenzy: p.frenzy, flow: flowNow, sharpness: p.sharp, mealAtk: 1,
    weakness: null,
  });
  let connected = false;
  const m = h.monster;
  if (m?.alive && hitArc(p, m.x, m.z, spec.range + mRadius(m) * 0.25, spec.arc)) {
    const zone = partZone(m.yaw, m.x, m.z, p.x, p.z);
    hurtMonster(h, amount, zone, { tackle: spec.kind === 'tackle', silk: spec.kind === 'silk' });
    connected = true;
    if (p.weapon === 'longblade' && idx === 0 && spec.kind !== 'reap') {
      p.flow = Math.min(100, Math.max(0, p.flow + meta.flowGain - meta.flowSpend));
      p.flowIdle = 0;
    }
    if (p.weapon === 'fangs' && p.frenzy) p.afterglow = Math.min(100, p.afterglow + meta.afterglow);
  }
  for (const s of h.smalls) {
    if (!s.alive) continue;
    if (hitArc(p, s.x, s.z, spec.range, spec.arc)) {
      s.hp -= Math.max(1, Math.round(amount * 0.7));
      connected = true;
      floatNum(h, s.x, s.z, terrainHeight(s.x, s.z) + 0.8, Math.round(amount * 0.7), 'hit');
      if (s.hp <= 0) killSmall(h, s);
    }
  }
  if (idx === 0) p.sharp = Math.max(0, p.sharp - (connected ? meta.sharpLoss : 1));
  if (hits > 1 && idx + 1 < hits) {
    spec.hitIndex = idx + 1;
    spec.hitIn = spec.hitGap || 0.1;
    p.swing = spec;
  } else {
    p.swing = null;
  }
}

function attackMul(h) {
  return h.meal.atk * (endemicBuff(h.endemicCounts).atk);
}

function hitArc(p, tx, tz, range, arc) {
  const d = dist2d(p.x, p.z, tx, tz);
  if (d > range) return false;
  const diff = Math.abs(wrapAngle(Math.atan2(tx - p.x, tz - p.z) - p.yaw));
  return diff <= arc / 2;
}

function killSmall(h, s) {
  s.alive = false;
  s.respawn = 40;
  const id = s.kind === 'pebblit' ? 'pebble' : 'wisp';
  h.gathered[id] = (h.gathered[id] || 0) + 1;
  toast(h, s.kind === 'pebblit' ? 'Pebble scale' : 'Wisp fang');
}

function silkStrike(h) {
  const p = h.player;
  const m = h.monster;
  if (!m?.alive) return;
  if (dist2d(p.x, p.z, m.x, m.z) > mRadius(m) + 1.5) return;
  const zone = partZone(m.yaw, m.x, m.z, p.x, p.z);
  const dmg = silkbindDamage(p.weapon, p.tier, p.sharp, attackMul(h), MONSTERS[m.id].weakness);
  // Multi-hit for fangs.
  const n = p.weapon === 'fangs' ? 3 : 1;
  for (let i = 0; i < n; i++) hurtMonster(h, Math.round(dmg / n), zone, { silk: true });
  toast(h, p.weapon === 'longblade' ? 'Thread cut' : p.weapon === 'cleaver' ? 'Anchor cleave' : 'Spiral rend');
}

function stepPlayer(h, input, dt) {
  const p = h.player;
  tickSilk(p, dt);
  if (p.iFrame > 0) p.iFrame = Math.max(0, p.iFrame - dt);
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.hyper > 0) p.hyper = Math.max(0, p.hyper - dt);
  if (p.counter > 0) p.counter = Math.max(0, p.counter - dt);
  if (p.comboT > 0) p.comboT = Math.max(0, p.comboT - dt);
  if (p.buffer) {
    p.buffer.t -= dt;
    if (p.buffer.t <= 0) p.buffer = null;
  }
  if (p.flow > 0) {
    p.flowIdle += dt;
    if (p.flowIdle > 6.5) {
      p.flow = Math.max(0, p.flow - 10);
      p.flowIdle = 4.5;
    }
  }
  if (p.frenzy) {
    p.stam = Math.max(0, p.stam - 11 * dt);
    p.stamDelay = 0.4;
    if (p.stam <= 0) { p.frenzy = false; toast(h, 'Frenzy burned out'); }
  } else if (p.afterglow > 0 && p.weapon === 'fangs') {
    p.afterglow = Math.max(0, p.afterglow - 5 * dt);
  }
  if (p.stamDelay > 0) p.stamDelay -= dt;
  else if (!p.frenzy) p.stam = Math.min(p.maxStam, p.stam + 20 * dt);

  if (p.action === 'faint') {
    p.actionTime -= dt;
    if (p.actionTime <= 0) {
      if (h.outcome) return;
      respawn(h);
    }
    p.anim = 'dead';
    return;
  }

  if (input.lockToggle) p.lock = !p.lock;
  if (input.scout) { h.scout = 18; toast(h, 'Lumenmoths scatter ahead'); sfx(h, 'ui'); }
  if (input.mountToggle && !p.ridingMonster && p.action !== 'faint') {
    p.mountedDog = !p.mountedDog;
    if (p.mountedDog) { p.charging = false; p.crouch = false; toast(h, 'Mounted Bramble'); }
    else toast(h, 'Dismounted');
  }
  if (input.crouch && !p.mountedDog && !p.ridingMonster) p.crouch = !p.crouch;
  if (p.mountedDog) p.crouch = false;

  if (input.attack) p.buffer = { kind: 'attack', t: 0.24 };
  if (input.special) p.buffer = { kind: 'special', t: 0.24 };
  if (input.dodge) tryDodge(h, input);
  if (input.silk) trySilk(h, input);
  if (input.item) useItem(h, input.item);
  if (input.interact) doInteract(h);
  if (input.finish && h.phase === 'carve') finishCarve(h);

  // Cleaver hold / release.
  if (p.weapon === 'cleaver' && !p.mountedDog && !p.ridingMonster && p.action !== 'dodge' && p.action !== 'silk' && p.action !== 'stun') {
    if (input.attackHeld && canAct(p)) {
      p.charging = true;
      p.charge = Math.min(1.45, p.charge + dt);
      p.action = 'charge';
    } else if (p.charging && !input.attackHeld) {
      releaseCleaver(h);
    }
  }

  if (p.buffer?.kind === 'special' && p.weapon === 'cleaver' && p.charging) {
    trySpecial(h);
  } else if (p.buffer && canAct(p) && !p.charging) {
    if (p.buffer.kind === 'attack') tryAttack(h);
    else if (p.buffer.kind === 'special') trySpecial(h);
  }

  if (p.swing && p.swing.hitIn != null) {
    p.swing.hitIn -= dt;
    if (p.swing.hitIn <= 0) resolveSwing(h);
  }

  if (p.actionTime > 0) p.actionTime = Math.max(0, p.actionTime - dt);

  if (p.ridingMonster) {
    stepRide(h, input, dt);
    p.anim = 'ride';
    return;
  }

  const locked = ['dodge', 'stun', 'item', 'sharpen'].includes(p.action) && p.actionTime > 0;
  const speedScale = p.action === 'dodge' ? 0
    : p.charging ? 0.42
    : p.action === 'sharpen' || p.action === 'item' ? 0.25
    : p.action === 'attack' || p.action === 'special' ? 0.35
    : p.action === 'silk' ? 0
    : 1;
  let speed = (p.mountedDog ? 12.4 : 6.15) * speedScale;
  if (p.crouch) speed *= 0.55;
  if (p.frenzy && !p.mountedDog) speed *= 1.12;
  // Web slow.
  for (const z of h.zones) {
    if (z.life > 0 && dist2d(p.x, p.z, z.x, z.z) < z.r) speed *= z.slow;
  }

  const mag = Math.hypot(input.moveX, input.moveY);
  p.moving = mag > 0.2 && speedScale > 0;
  if (!locked && p.action !== 'silk' && speedScale > 0 && mag > 0.08) {
    const yaw = input.camYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let mx = input.moveX, my = input.moveY;
    const l = Math.hypot(mx, my) || 1;
    if (l > 1) { mx /= l; my /= l; }
    const vx = (rx * mx + fx * my) * speed;
    const vz = (rz * mx + fz * my) * speed;
    p.x += vx * dt;
    p.z += vz * dt;
    if (!p.lock || !h.monster?.alive) p.yaw = Math.atan2(vx, vz);
  }
  if (p.action === 'dodge' && p.actionTime > 0) {
    p.x += Math.sin(p.dashYaw) * 9.5 * dt;
    p.z += Math.cos(p.dashYaw) * 9.5 * dt;
  }
  if (p.dashT > 0) {
    p.dashT -= dt;
    const dashSpeed = p.action === 'silk' ? 15 : 11;
    p.x += Math.sin(p.dashYaw) * dashSpeed * dt;
    p.z += Math.cos(p.dashYaw) * dashSpeed * dt;
    if (p.dashT <= 0 && p.action === 'silk') silkStrike(h);
  }

  if (p.lock && h.monster?.alive && !p.mountedDog) {
    p.yaw = lookYaw(p.x, p.z, h.monster.x, h.monster.z);
  }

  // Terrain, slide, silk-climb.
  const g = terrainGradient(p.x, p.z);
  const glen = Math.hypot(g.dx, g.dz) || 1;
  if (g.slope > 1.25 && p.grounded && !p.wallrun && p.action !== 'silk') {
    const slide = (g.slope - 0.9) * 5.5;
    p.x -= (g.dx / glen) * slide * dt;
    p.z -= (g.dz / glen) * slide * dt;
  }
  if ((p.dashT > 0 || p.wallrun) && g.slope > 1.12 && p.wallT < 1.65) {
    p.wallrun = true;
    p.wallT += dt;
    if (p.vy < 2) p.vy = 2;
    p.x += (g.dx / glen) * 4.2 * dt;
    p.z += (g.dz / glen) * 4.2 * dt;
  } else if (p.grounded && p.dashT <= 0) {
    p.wallrun = false;
    p.wallT = 0;
  }

  if (!p.grounded && !p.wallrun) p.vy -= 28 * dt;
  else if (p.wallrun) p.vy = Math.max(p.vy, 1.4);
  p.y += p.vy * dt;
  const ground = terrainHeight(p.x, p.z);
  if (p.y <= ground) {
    p.y = ground;
    p.vy = 0;
    p.grounded = true;
    if (p.dashT <= 0) p.wallrun = false;
  } else p.grounded = false;

  const solved = resolveCircle(p.x, p.z, 0.4);
  p.x = solved.x; p.z = solved.z;
  p.y = p.grounded ? terrainHeight(p.x, p.z) : Math.max(p.y, terrainHeight(p.x, p.z));

  // Hide in tall grass.
  const hidden = p.crouch && inTallGrass(p.x, p.z) && p.action !== 'attack' && !p.charging;
  p.hidden = hidden;

  if (p.wallrun) p.anim = 'silk';
  else if (p.mountedDog && p.action === 'silk') p.anim = 'silk';
  else if (p.mountedDog) p.anim = 'ride';
  else if (p.actionTime > 0 && p.action === 'counter') p.anim = 'silk';
  else if (p.charging) p.anim = 'charge';
  else if (p.actionTime > 0) p.anim = p.action === 'special' ? 'attack' : p.action === 'sharpen' ? 'sharpen' : p.action === 'item' ? 'item' : p.action;
  else if (p.crouch) p.anim = 'crouch';
  else if (p.moving) p.anim = 'run';
  else p.anim = 'idle';
}

function stepRide(h, input, dt) {
  const p = h.player;
  const m = h.monster;
  p.rideT -= dt;
  const turn = clamp(input.moveX, -1, 1);
  m.yaw = wrapAngle(m.yaw + turn * 1.8 * dt);
  const forward = clamp(input.moveY, -0.2, 1);
  const sp = 7.5 * Math.max(0, forward);
  m.x += Math.sin(m.yaw) * sp * dt;
  m.z += Math.cos(m.yaw) * sp * dt;
  const solved = resolveCircle(m.x, m.z, mRadius(m) * 0.6);
  m.x = solved.x; m.z = solved.z;
  m.y = terrainHeight(m.x, m.z);
  p.x = m.x; p.z = m.z; p.y = m.y; p.yaw = m.yaw;
  p.grounded = true;
  // Light ram ticks.
  p._ram = (p._ram || 0) - dt;
  if (forward > 0.4 && p._ram <= 0) {
    p._ram = 0.45;
    // Riding damage is the slam; the ram just adds a little so steering matters.
    hurtMonster(h, 12 + p.tier * 3, 'body', { noGauge: true });
  }
  if (p.rideT <= 0) endRide(h, false);
}

function stepMonster(h, dt) {
  const m = h.monster;
  const p = h.player;
  const def = MONSTERS[m.id];
  if (!m.alive) {
    m.anim = 'death';
    return;
  }
  m.hitFlash = Math.max(0, m.hitFlash - dt);
  if (m.tranqT > 0) {
    m.tranqT -= dt;
    if (m.tranqT <= 0) m.tranq = 0;
  }
  if (m.trapped > 0) m.trapped = Math.max(0, m.trapped - dt);
  m.y = terrainHeight(m.x, m.z);

  if (m.state === 'ridden') { m.anim = 'run'; return; }

  if (m.topple > 0 && m.state === 'topple') {
    m.topple -= dt;
    m.anim = 'hit';
    if (m.topple <= 0) m.state = 'aggro';
    return;
  }

  if (shouldFlee(m.hp, m.maxHp, def.fleeAt, m.fled) && ['wander', 'aggro', 'recover', 'topple'].includes(m.state) && !h.player.ridingMonster) {
    m.fled = true;
    m.state = 'flee';
    toast(h, `${m.name} flees toward its nest`);
    sfx(h, 'roar');
  }

  if (m.state === 'sleep') {
    m.anim = 'idle';
    m.sleep = true;
    return;
  }

  if (m.trapped > 0) {
    m.state = 'trapped';
    m.anim = 'hit';
    return;
  }
  if (m.state === 'trapped') m.state = 'aggro';

  const d = dist2d(m.x, m.z, p.x, p.z);
  const detect = p.hidden ? 6.2 : def.detect;
  if (!m.discovered && d < detect) {
    m.discovered = true;
    m.state = 'windup';
    m.move = { id: 'roar', name: 'Roar', windup: 0.7, active: 0.2, recover: 0.45, damage: 0, shape: 'roar', range: 3.2 };
    m.moveT = 0.7;
    m.didHit = false;
    toast(h, `${m.name} — ${def.title}`);
    sfx(h, 'roar');
  }

  if (m.state === 'flee') {
    const nest = def.nest;
    m.yaw = approach(m, nest.x, nest.z, dt, def.speed * 1.45);
    m.anim = 'run';
    if (dist2d(m.x, m.z, nest.x, nest.z) < 1.6) {
      m.state = 'sleep';
      m.sleep = true;
      toast(h, `${m.name} sleeps at the nest`);
    }
    return;
  }

  if (m.state === 'wander') {
    m.wanderT -= dt;
    if (m.wanderT <= 0) {
      const ang = h.rng() * Math.PI * 2;
      const rad = 3 + h.rng() * 6;
      m.wander = { x: def.home.x + Math.sin(ang) * rad, z: def.home.z + Math.cos(ang) * rad };
      m.wanderT = 2 + h.rng() * 2.5;
    }
    if (dist2d(m.x, m.z, m.wander.x, m.wander.z) > 1.2) {
      m.yaw = approach(m, m.wander.x, m.wander.z, dt, def.speed * 0.65);
      m.anim = 'run';
    } else m.anim = 'idle';
    if (m.discovered && d < detect + 4) m.state = 'aggro';
    return;
  }

  // Committed attack states.
  if (m.state === 'windup' || m.state === 'active' || m.state === 'recover') {
    stepAttack(h, dt);
    return;
  }

  // Aggro.
  if (!m.discovered) { m.state = 'wander'; return; }
  if (d > def.detect + 16 && m.hp > m.maxHp * 0.85) {
    m.state = 'wander';
    return;
  }
  if (p.hidden && d > 7.2) { m.state = 'wander'; m.anim = 'idle'; return; }
  m.cd = Math.max(0, m.cd - dt);
  const [prefMin, prefMax] = def.prefer;
  const enrage = 1 + m.enrage * 0.12;
  if (d > prefMax) {
    m.yaw = approach(m, p.x, p.z, dt, def.speed * enrage);
    m.anim = 'run';
  } else if (d < prefMin) {
    // Back off.
    const away = lookYaw(p.x, p.z, m.x, m.z);
    m.yaw = steer(m.yaw, away, dt, 2.2);
    m.x += Math.sin(m.yaw) * def.speed * 0.8 * dt;
    m.z += Math.cos(m.yaw) * def.speed * 0.8 * dt;
    m.anim = 'run';
  } else {
    m.yaw = steer(m.yaw, lookYaw(m.x, m.z, p.x, p.z), dt, 2.4);
    m.anim = 'idle';
  }
  const solved = resolveCircle(m.x, m.z, def.radius * 0.55);
  m.x = solved.x; m.z = solved.z;

  if (m.cd <= 0 && d < def.detect + 2) {
    const move = pickMove(h, d);
    if (move) beginMove(h, move);
  }
}

function steer(yaw, target, dt, rate) {
  const diff = wrapAngle(target - yaw);
  const step = clamp(diff, -rate * dt, rate * dt);
  return yaw + step;
}

function approach(m, tx, tz, dt, speed) {
  const yaw = lookYaw(m.x, m.z, tx, tz);
  m.yaw = steer(m.yaw, yaw, dt, 3);
  m.x += Math.sin(m.yaw) * speed * dt;
  m.z += Math.cos(m.yaw) * speed * dt;
  const solved = resolveCircle(m.x, m.z, 0.8);
  m.x = solved.x; m.z = solved.z;
  return m.yaw;
}

function pickMove(h, dist) {
  const def = MONSTERS[h.monster.id];
  const pool = def.moves.filter(mv => dist >= mv.min && dist <= mv.max);
  const list = pool.length ? pool : def.moves;
  let total = 0;
  for (const mv of list) total += mv.weight || 1;
  let r = h.rng() * total;
  for (const mv of list) {
    r -= mv.weight || 1;
    if (r <= 0) return mv;
  }
  return list[0];
}

function beginMove(h, move) {
  const m = h.monster;
  const en = m.enrage;
  m.state = 'windup';
  m.move = move;
  m.moveT = move.windup * (en ? 0.82 : 1);
  m.didHit = false;
  m.aimYaw = lookYaw(m.x, m.z, h.player.x, h.player.z);
  m.mark = { x: h.player.x, z: h.player.z };
  m.strikes = [];
  m.anim = move.shape === 'bolt' || move.shape === 'zone' || move.shape === 'strike' || move.shape === 'orbs' ? 'cast' : 'attack';
}

function stepAttack(h, dt) {
  const m = h.monster;
  const move = m.move;
  const p = h.player;
  if (!move) { m.state = 'aggro'; return; }
  const enrageMul = 1 + m.enrage * 0.18;
  m.moveT -= dt;
  if (m.state === 'windup') {
    // Track the hunter during most tells so they have to commit a dodge.
    if (move.shape !== 'line') {
      m.aimYaw = steer(m.aimYaw, lookYaw(m.x, m.z, p.x, p.z), dt, move.shape === 'leap' ? 0.6 : 1.4);
      m.yaw = m.aimYaw;
      m.mark = { x: p.x, z: p.z };
    }
    m.anim = move.shape === 'bolt' || move.shape === 'zone' || move.shape === 'strike' || move.shape === 'orbs' ? 'cast' : 'attack';
    if (m.moveT <= 0) {
      m.state = 'active';
      m.moveT = move.active;
      m.didHit = false;
      launchActive(h, move);
    }
    return;
  }
  if (m.state === 'active') {
    if (move.lunge) {
      m.x += Math.sin(m.aimYaw) * move.lunge * dt;
      m.z += Math.cos(m.aimYaw) * move.lunge * dt;
      const solved = resolveCircle(m.x, m.z, 0.7);
      m.x = solved.x; m.z = solved.z;
    }
    if (move.shape === 'leap' && m.mark) {
      m.x += (m.mark.x - m.x) * Math.min(1, dt * 6);
      m.z += (m.mark.z - m.z) * Math.min(1, dt * 6);
    }
    if (move.shape === 'strike') {
      for (const s of m.strikes) {
        s.fuse -= dt;
        if (s.fuse <= 0 && !s.done) {
          s.done = true;
          if (dist2d(p.x, p.z, s.x, s.z) <= move.range + 0.3) hurtPlayer(h, Math.round(move.damage * enrageMul));
        }
      }
    } else if (!m.didHit && move.damage > 0 && move.shape !== 'bolt' && move.shape !== 'orbs' && move.shape !== 'zone') {
      if (attackConnects(h, move)) {
        m.didHit = true;
        hurtPlayer(h, Math.round(move.damage * enrageMul));
      }
    }
    m.anim = 'attack';
    if (m.moveT <= 0) {
      m.state = 'recover';
      m.moveT = move.recover;
    }
    return;
  }
  // recover
  m.anim = 'idle';
  if (m.moveT <= 0) {
    m.state = 'aggro';
    m.move = null;
    m.cd = 0.38 + h.rng() * 0.45;
    if (isCapturable(m.hp, m.maxHp, MONSTERS[m.id].captureAt)) m.rideable = m.rideable || m.ride >= RIDE_NEED;
  }
}

function launchActive(h, move) {
  const m = h.monster;
  const p = h.player;
  if (move.shape === 'bolt') {
    const yaw = lookYaw(m.x, m.z, p.x, p.z);
    h.projectiles.push({
      x: m.x, z: m.z, y: m.y + 1.4,
      vx: Math.sin(yaw) * move.speed, vz: Math.cos(yaw) * move.speed,
      r: move.radius, damage: Math.round(move.damage * (1 + m.enrage * 0.18)), life: 2.4, kind: 'fire',
    });
  } else if (move.shape === 'orbs') {
    for (let i = -1; i <= 1; i++) {
      const yaw = wrapAngle(m.aimYaw + i * 0.38);
      h.projectiles.push({
        x: m.x, z: m.z, y: m.y + 1.2,
        vx: Math.sin(yaw) * move.speed, vz: Math.cos(yaw) * move.speed,
        r: move.radius, damage: Math.round(move.damage * (1 + m.enrage * 0.15)), life: 2.8, kind: 'spark',
      });
    }
  } else if (move.shape === 'zone') {
    h.zones.push({ x: p.x, z: p.z, r: move.range, life: move.life, slow: move.slow, kind: 'web' });
    if (dist2d(p.x, p.z, p.x, p.z) <= move.range) hurtPlayer(h, Math.round(move.damage * (1 + m.enrage * 0.1)));
  } else if (move.shape === 'leap') {
    m.mark = { x: p.x, z: p.z };
  } else if (move.shape === 'strike') {
    const n = m.enrage >= 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      h.monster.strikes.push({ x: p.x + (i - 1) * 1.4, z: p.z + (i === 1 ? 1.2 : 0), fuse: 0.28 + i * 0.18, done: false, r: move.range });
    }
  } else if (move.shape === 'circle' || move.shape === 'roar') {
    m.mark = { x: m.x, z: m.z };
  }
}

function attackConnects(h, move) {
  const m = h.monster;
  const p = h.player;
  const d = dist2d(m.x, m.z, p.x, p.z);
  if (move.shape === 'circle' || move.shape === 'roar' || move.shape === 'leap') {
    return d <= (move.range || 2.5) + 0.35;
  }
  if (move.shape === 'arc') {
    const ang = Math.atan2(p.x - m.x, p.z - m.z);
    let diff = Math.abs(wrapAngle(ang - (move.behind ? wrapAngle(m.aimYaw + Math.PI) : m.aimYaw)));
    return d <= move.range + 0.3 && diff <= move.arc / 2;
  }
  if (move.shape === 'line') {
    const dx = p.x - m.x, dz = p.z - m.z;
    const fx = Math.sin(m.aimYaw), fz = Math.cos(m.aimYaw);
    const rx = Math.cos(m.aimYaw), rz = -Math.sin(m.aimYaw);
    const forward = dx * fx + dz * fz;
    const side = dx * rx + dz * rz;
    return forward > -0.4 && forward < move.length + 0.4 && Math.abs(side) < move.width;
  }
  return false;
}

function stepProjectiles(h, dt) {
  const p = h.player;
  const next = [];
  for (const b of h.projectiles) {
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.life -= dt;
    if (b.life <= 0) continue;
    if (dist2d(b.x, b.z, p.x, p.z) < b.r + 0.45) {
      hurtPlayer(h, b.damage);
      continue;
    }
    if (Math.hypot(b.x, b.z) > WORLD_SOFT) continue;
    next.push(b);
  }
  h.projectiles = next;
  h.zones = h.zones.filter(z => (z.life -= dt) > 0);
}

const WORLD_SOFT = 60;

function stepTrap(h, dt) {
  const m = h.monster;
  if (!h.trap) return;
  h.trap.life -= dt;
  if (h.trap.life <= 0) { h.trap = null; return; }
  if (!h.trap.sprung && m.alive && m.state !== 'ridden' && dist2d(m.x, m.z, h.trap.x, h.trap.z) < 2.15) {
    h.trap.sprung = true;
    m.trapped = 8;
    m.state = 'trapped';
    m.move = null;
    if (m.state === 'sleep') m.sleep = false;
    toast(h, `${m.name} is snared`);
    sfx(h, 'item');
    checkCapture(h);
  }
}

function stepCompanions(h, dt) {
  const p = h.player;
  const m = h.monster;
  // Dog follows or is the mount (rendered on the player).
  if (!p.mountedDog) {
    const slotX = p.x - Math.sin(p.yaw) * 1.5 + Math.cos(p.yaw) * 0.8;
    const slotZ = p.z - Math.cos(p.yaw) * 1.5 - Math.sin(p.yaw) * 0.8;
    h.dog.yaw = lookYaw(h.dog.x, h.dog.z, slotX, slotZ);
    const dd = dist2d(h.dog.x, h.dog.z, slotX, slotZ);
    if (dd > 0.3) {
      const sp = Math.min(dd, 8 * dt);
      h.dog.x += Math.sin(h.dog.yaw) * sp;
      h.dog.z += Math.cos(h.dog.yaw) * sp;
    }
    h.dog.anim = dd > 0.6 ? 'run' : 'idle';
  } else {
    h.dog.x = p.x; h.dog.z = p.z; h.dog.yaw = p.yaw; h.dog.anim = p.moving || p.dashT > 0 ? 'run' : 'idle';
  }
  h.dog.y = terrainHeight(h.dog.x, h.dog.z);

  const catSlotX = p.x - Math.sin(p.yaw) * 1.3 - Math.cos(p.yaw) * 0.7;
  const catSlotZ = p.z - Math.cos(p.yaw) * 1.3 + Math.sin(p.yaw) * 0.7;
  h.cat.yaw = lookYaw(h.cat.x, h.cat.z, catSlotX, catSlotZ);
  const cd = dist2d(h.cat.x, h.cat.z, catSlotX, catSlotZ);
  if (cd > 0.25 && !p.ridingMonster) {
    const sp = Math.min(cd, 7.5 * dt);
    h.cat.x += Math.sin(h.cat.yaw) * sp;
    h.cat.z += Math.cos(h.cat.yaw) * sp;
  }
  h.cat.y = terrainHeight(h.cat.x, h.cat.z);
  h.cat.cd -= dt;
  h.cat.healCd -= dt;
  h.cat.anim = cd > 0.5 ? 'run' : 'idle';
  if (m?.alive && !p.ridingMonster && dist2d(h.cat.x, h.cat.z, m.x, m.z) < mRadius(m) + 1.2 && h.cat.cd <= 0) {
    h.cat.cd = 2.3;
    h.cat.anim = 'attack';
    hurtMonster(h, 7, 'body', { noGauge: true });
  }
  if (h.cat.healCd <= 0 && p.hp > 0 && p.hp < p.maxHp * 0.6 && !p.ridingMonster) {
    h.cat.healCd = 16;
    const heal = 16;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    floatNum(h, p.x, p.z, p.y + 1.4, `+${heal}`, 'heal');
    toast(h, 'Soot drops a powder');
    sfx(h, 'item');
  }
}

function stepSmalls(h, dt) {
  const p = h.player;
  for (const s of h.smalls) {
    s.y = terrainHeight(s.x, s.z);
    if (!s.alive) {
      s.respawn -= dt;
      if (s.respawn <= 0) {
        s.alive = true;
        s.hp = s.maxHp;
      }
      s.anim = 'death';
      continue;
    }
    const d = dist2d(s.x, s.z, p.x, p.z);
    s.cd -= dt;
    if (s.kind === 'pebblit') {
      if (d < 7) {
        const yaw = lookYaw(p.x, p.z, s.x, s.z);
        s.yaw = yaw;
        s.x += Math.sin(yaw) * 3.2 * dt;
        s.z += Math.cos(yaw) * 3.2 * dt;
        s.anim = 'run';
      } else s.anim = 'idle';
    } else if (d < 9 && !p.ridingMonster && !p.hidden) {
      s.yaw = lookYaw(s.x, s.z, p.x, p.z);
      if (d > 1.25) {
        s.x += Math.sin(s.yaw) * 3.6 * dt;
        s.z += Math.cos(s.yaw) * 3.6 * dt;
        s.anim = 'run';
      } else if (s.cd <= 0) {
        s.cd = 1.35;
        s.anim = 'attack';
        hurtPlayer(h, 7, 'tick');
      } else s.anim = 'idle';
    } else s.anim = 'idle';
    const solved = resolveCircle(s.x, s.z, 0.3);
    s.x = solved.x; s.z = solved.z;
  }
}

function rebuildTelegraphs(h) {
  const m = h.monster;
  const list = [];
  if (m?.alive && m.move && (m.state === 'windup' || m.state === 'active')) {
    const mv = m.move;
    const t = m.state === 'windup' ? 1 : 0.35;
    if (mv.shape === 'line') {
      list.push({ shape: 'line', x: m.x, z: m.z, yaw: m.aimYaw, len: (mv.length || 3) + (mv.lunge ? 2.2 : 0), width: mv.width || 1.4, hot: m.state === 'active' });
    } else if (mv.shape === 'arc') {
      list.push({ shape: 'arc', x: m.x, z: m.z, yaw: mv.behind ? m.aimYaw + Math.PI : m.aimYaw, range: mv.range, arc: mv.arc, hot: m.state === 'active' });
    } else if (mv.shape === 'circle' || mv.shape === 'roar' || mv.shape === 'leap') {
      const x = mv.shape === 'leap' && m.mark ? m.mark.x : m.x;
      const z = mv.shape === 'leap' && m.mark ? m.mark.z : m.z;
      list.push({ shape: 'circle', x, z, r: mv.range || 2.4, hot: m.state === 'active' });
    } else if (mv.shape === 'zone' && m.mark) {
      list.push({ shape: 'circle', x: m.mark.x, z: m.mark.z, r: mv.range, hot: false, kind: 'web' });
    } else if (mv.shape === 'strike') {
      const pts = m.strikes.length ? m.strikes : [{ x: h.player.x, z: h.player.z, r: mv.range }];
      for (const s of pts) list.push({ shape: 'circle', x: s.x, z: s.z, r: s.r || mv.range, hot: m.state === 'active' });
    } else if (mv.shape === 'bolt' || mv.shape === 'orbs') {
      list.push({ shape: 'line', x: m.x, z: m.z, yaw: m.aimYaw, len: 10, width: 0.7, hot: false });
    }
    void t;
  }
  for (const z of h.zones) list.push({ shape: 'circle', x: z.x, z: z.z, r: z.r, hot: false, kind: 'web' });
  if (h.trap && !h.trap.sprung) list.push({ shape: 'circle', x: h.trap.x, z: h.trap.z, r: 2.1, hot: false, kind: 'trap' });
  h.telegraphs = list;
}

function stepWorld(h, dt) {
  const area = areaAt(h.player.x, h.player.z);
  const id = area?.id || 'wilds';
  if (id !== h.areaId) {
    h.areaId = id;
    h.areaName = area?.name || 'The Rift';
    if (area) toast(h, area.name);
  }
  if (h.scout > 0) h.scout = Math.max(0, h.scout - dt);
  if (h.toast) {
    h.toast.t -= dt;
    if (h.toast.t <= 0) h.toast = null;
  }
  h.shake = Math.max(0, h.shake - dt * 1.8);
  for (const f of h.floats) f.t -= dt;
  h.floats = h.floats.filter(f => f.t > 0);
  for (const n of h.nodes) if (n.used && n.respawn > 0) {
    n.respawn -= dt;
    if (n.respawn <= 0) n.used = false;
  }
  if (h.phase === 'carve') {
    h.carveTime -= dt;
    if (h.carveTime <= 0) finishCarve(h);
  }
  h.time += dt;
  if (!h.outcome && h.time >= h.quest.time) {
    h.outcome = { result: 'lose', reason: 'time' };
    toast(h, 'Time ran out');
    sfx(h, 'lose');
  }
  // Capturable pulse once fleeing is done.
  const m = h.monster;
  if (m.alive && isCapturable(m.hp, m.maxHp, MONSTERS[m.id].captureAt) && !m._capNote && (m.state === 'sleep' || m.fled)) {
    m._capNote = true;
    toast(h, `${m.name} is weak enough to capture`);
  }
}

export function stepHunt(h, rawInput, dt) {
  if (!h || h.outcome && h.phase !== 'carve') {
    // Still allow nothing once the outcome is final. Carve phase has no outcome yet.
  }
  if (!h) return h;
  if (h.outcome) return h;
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  if (step <= 0) return h;
  const input = emptyInput(rawInput);
  h.fx = [];
  stepPlayer(h, input, step);
  if (!h.outcome) stepMonster(h, step);
  if (!h.outcome) stepProjectiles(h, step);
  if (!h.outcome) stepTrap(h, step);
  stepCompanions(h, step);
  stepSmalls(h, step);
  stepWorld(h, step);
  rebuildTelegraphs(h);
  return h;
}

export function huntStatus(h) {
  if (!h) return { mode: 'none' };
  const m = h.monster;
  const p = h.player;
  return {
    mode: 'hunt',
    quest: h.quest.id,
    outcome: h.outcome?.result ?? null,
    reason: h.outcome?.reason ?? null,
    phase: h.phase,
    time: h.time,
    area: h.areaName,
    playerHp: p.hp,
    playerMax: p.maxHp,
    faints: p.faints,
    monster: m.id,
    monsterHp: m.hp,
    monsterState: m.state,
    discovered: m.discovered,
    rideable: m.rideable,
    riding: p.ridingMonster,
    mounted: p.mountedDog,
    flow: p.flow,
    frenzy: p.frenzy,
    weapon: p.weapon,
    carvesLeft: h.carvesLeft,
  };
}

/** Used by the reward screen and by verification. Goes through the same death path as HP reaching 0. */
export function slayNow(h) {
  if (!h?.monster?.alive) return h;
  h.monster.hp = 0;
  killMonster(h, 'slay');
  return h;
}

export function fillRide(h) {
  if (!h?.monster) return h;
  h.monster.ride = RIDE_NEED;
  h.monster.rideable = true;
  h.monster.discovered = true;
  const p = h.player;
  const m = h.monster;
  // Stand just outside the body so the prompt is valid.
  const yaw = lookYaw(m.x, m.z, p.x, p.z);
  p.x = m.x + Math.sin(yaw) * (mRadius(m) + 1.2);
  p.z = m.z + Math.cos(yaw) * (mRadius(m) + 1.2);
  p.y = terrainHeight(p.x, p.z);
  p.mountedDog = false;
  return h;
}

export { tryBeginRide, RIDE_NEED, SILK_MAX, SILK_CD };
