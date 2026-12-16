import {
  SAVE_KEY, loadSave, persistSave, mergeSave, QUESTS, questUnlocked, questById,
  WEAPONS, WEAPON_IDS, TIER_NAMES, ARMOR_NAMES, MATERIALS, ITEMS, MEALS,
  pullKit, refundKit, applyCraft, equipWeapon, buyItem, setMeal, craftCost,
  computeRewards, grantRewards, addParts, portraitBlocked, joystickVector,
  cooldownFraction, sharpnessTier, flowTier, FLOW_NAMES, chargeLevel,
  MONSTERS, qualityOf, terrainHeight,
} from './logic.js';
import {
  createHunt, stepHunt, interactPrompt, huntStatus, slayNow, fillRide, tryBeginRide, SILK_CD,
} from './hunt.js';
import { createView } from './render.js';
import { createAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const audio = createAudio();

let save = loadSave();
let mode = 'title';
let returnTo = 'title';
let hunt = null;
let mouseHeld = false;
let kitSave = null;
let paused = false;
let rewardShown = false;
let camYaw = 0;
let installEvent = null;
const held = new Set();
const edges = {
  attack: false, attackHeld: false, special: false, dodge: false, silk: false,
  interact: false, lockToggle: false, mountToggle: false, scout: false,
  finish: false, item: null,
};
let crouch = false;
let stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
let camDrag = null;
const sens = () => save.settings?.sensitivity || 1;

window.__MHW = {
  ready: false,
  get mode() { return mode; },
  startQuest: (id) => startQuest(id || 'q1'),
  open: (name) => setMode(name),
  status: () => (hunt ? huntStatus(hunt) : { mode }),
  slay() { if (hunt) slayNow(hunt); },
  finish() { if (hunt) stepHunt(hunt, { finish: true }, 0.05); },
  ride() {
    if (!hunt) return;
    fillRide(hunt);
    const m = hunt.monster;
    if (Math.hypot(hunt.player.x - m.x, hunt.player.z - m.z) > 2.2) {
      hunt.player.x = m.x + Math.sin(m.yaw) * 1.4;
      hunt.player.z = m.z + Math.cos(m.yaw) * 1.4;
      hunt.player.y = terrainHeight(hunt.player.x, hunt.player.z);
    }
    tryBeginRide(hunt);
  },
  near() {
    if (!hunt) return;
    const m = hunt.monster;
    const face = m.yaw || 0;
    // Stand off the camera line so a close view of the beast is not a view of the hunter's back.
    hunt.player.x = m.x + Math.cos(face) * 7;
    hunt.player.z = m.z - Math.sin(face) * 7;
    hunt.player.y = terrainHeight(hunt.player.x, hunt.player.z);
    hunt.player.yaw = Math.atan2(m.x - hunt.player.x, m.z - hunt.player.z);
    hunt.player.anim = 'idle';
    hunt.player.action = 'idle';
    hunt.player.mountedDog = false;
    hunt.player.ridingMonster = false;
    m.discovered = true;
    m.anim = 'idle';
  },
  frame(modeName) { view?.setFrame(modeName || null); },
};

function setMode(next) {
  if ((next === 'howto' || next === 'settings') && (mode === 'title' || mode === 'village' || mode === 'pause')) {
    returnTo = mode;
  }
  mode = next;
  const villageModes = new Set(['village', 'quests', 'forge', 'shop', 'kitchen', 'chest', 'howto', 'settings']);
  $('title').hidden = next !== 'title';
  $('village').hidden = !villageModes.has(next);
  $('hud').hidden = next !== 'hunt';
  $('touch').hidden = next !== 'hunt';
  $('panel-quests').hidden = next !== 'quests';
  $('panel-forge').hidden = next !== 'forge';
  $('panel-shop').hidden = next !== 'shop';
  $('panel-kitchen').hidden = next !== 'kitchen';
  $('panel-howto').hidden = next !== 'howto';
  $('panel-settings').hidden = next !== 'settings';
  $('panel-chest').hidden = next !== 'chest';
  $('panel-pause').hidden = next !== 'pause';
  $('panel-reward').hidden = next !== 'reward';
  if (next === 'village' || next === 'title') paintVillage();
  if (next === 'quests') paintQuests();
  if (next === 'forge') paintForge();
  if (next === 'shop') paintShop();
  if (next === 'kitchen') paintKitchen();
  if (next === 'chest') paintChest();
  if (next === 'settings') paintSettings();
  audio.play('ui');
}

function paintVillage() {
  const w = WEAPONS[save.weapon];
  $('v-weapon').textContent = `${w.name} · ${TIER_NAMES[save.weaponTier[save.weapon]]}`;
  $('v-shards').textContent = `${save.shards} shards`;
  $('btn-continue').hidden = !(save.stats.hunts > 0 || save.questsCleared.length);
}

function paintQuests() {
  const root = $('quest-cards');
  root.replaceChildren();
  for (const q of QUESTS) {
    const open = questUnlocked(save, q.id);
    const mon = MONSTERS[q.target];
    const btn = document.createElement('button');
    btn.className = 'card' + (open ? '' : ' lock');
    btn.disabled = !open;
    const done = save.questsCleared.includes(q.id) ? ' · cleared' : '';
    btn.innerHTML = `<img alt="" src="assets/ui/icon_${q.target}.png"><div><b>${q.name}</b><small>${q.rank} · ${'●'.repeat(q.stars)}${done}</small><small>${mon.name}, ${mon.title}</small><small>${Math.round(q.time / 60)} min · 3 faints</small></div>`;
    btn.addEventListener('click', () => startQuest(q.id));
    root.append(btn);
  }
}

function costText(cost) {
  if (!cost) return 'Max tier';
  const parts = Object.entries(cost.parts || {}).map(([id, n]) => `${n} ${MATERIALS[id]?.name || id}`).join(', ');
  return `${cost.shards} shards${parts ? ' · ' + parts : ''}`;
}

function paintForge() {
  const root = $('forge-list');
  root.replaceChildren();
  for (const id of WEAPON_IDS) {
    const tier = save.weaponTier[id];
    const row = document.createElement('div');
    row.className = 'line';
    const cost = craftCost('weapon', tier);
    row.innerHTML = `<img alt="" src="assets/ui/icon_${id}.png"><div class="meta"><b>${WEAPONS[id].name}</b><span>${TIER_NAMES[tier]} · ${WEAPONS[id].blurb}</span><span>${costText(cost)}</span></div>`;
    const equip = document.createElement('button');
    equip.className = 'btn';
    equip.textContent = save.weapon === id ? 'Equipped' : 'Equip';
    equip.disabled = save.weapon === id;
    equip.addEventListener('click', () => { save = equipWeapon(save, id); persistSave(save); paintForge(); paintVillage(); });
    const forge = document.createElement('button');
    forge.className = 'btn primary';
    forge.textContent = 'Forge';
    forge.disabled = !cost;
    forge.addEventListener('click', () => {
      const next = applyCraft(save, 'weapon', id);
      if (!next) return;
      save = next;
      persistSave(save);
      audio.play('item');
      paintForge();
      paintVillage();
    });
    row.append(equip, forge);
    root.append(row);
  }
  const tier = save.armorTier;
  const row = document.createElement('div');
  row.className = 'line';
  const cost = craftCost('armor', tier);
  row.innerHTML = `<img alt="" src="assets/ui/icon_armor.png"><div class="meta"><b>${ARMOR_NAMES[tier]}</b><span>Defense tier ${tier}. ${costText(cost)}</span></div>`;
  const forge = document.createElement('button');
  forge.className = 'btn primary';
  forge.textContent = 'Forge';
  forge.disabled = !cost;
  forge.addEventListener('click', () => {
    const next = applyCraft(save, 'armor');
    if (!next) return;
    save = next;
    persistSave(save);
    audio.play('item');
    paintForge();
  });
  row.append(forge);
  root.append(row);
}

function paintShop() {
  const root = $('shop-list');
  root.replaceChildren();
  for (const id of ['draught', 'strong', 'trap', 'tranq', 'ration']) {
    const item = ITEMS[id];
    const row = document.createElement('div');
    row.className = 'line';
    row.innerHTML = `<img alt="" src="assets/ui/icon_${id}.png"><div class="meta"><b>${item.name}</b><span>${item.desc}</span><span>Held ${save.pouch[id] | 0} · ${item.price} shards</span></div>`;
    const buy = document.createElement('button');
    buy.className = 'btn';
    buy.textContent = 'Buy';
    buy.addEventListener('click', () => {
      const next = buyItem(save, id);
      if (!next) return;
      save = next;
      persistSave(save);
      audio.play('ui');
      paintShop();
      paintVillage();
    });
    row.append(buy);
    root.append(row);
  }
}

function paintKitchen() {
  const root = $('meal-list');
  root.replaceChildren();
  for (const meal of MEALS) {
    const row = document.createElement('div');
    row.className = 'line';
    row.innerHTML = `<div class="meta"><b>${meal.name}</b><span>${meal.desc}</span></div>`;
    const btn = document.createElement('button');
    btn.className = 'btn' + (save.meal === meal.id ? ' primary' : '');
    btn.textContent = save.meal === meal.id ? 'Chosen' : 'Eat';
    btn.addEventListener('click', () => { save = setMeal(save, meal.id); persistSave(save); paintKitchen(); });
    row.append(btn);
    root.append(row);
  }
}

function paintChest() {
  const bits = Object.entries(save.parts).filter(([, n]) => n > 0);
  $('chest-sub').textContent = bits.length ? 'Parts and field supplies waiting at home.' : 'The chest is empty. Hunts fill it.';
  const root = $('chest-list');
  root.replaceChildren();
  const pouch = document.createElement('div');
  pouch.className = 'line';
  pouch.innerHTML = `<div class="meta"><b>Pouch</b><span>${Object.entries(save.pouch).map(([k, n]) => `${ITEMS[k]?.name || k} ${n}`).join(' · ')}</span></div>`;
  root.append(pouch);
  for (const [id, n] of bits) {
    const row = document.createElement('div');
    row.className = 'line';
    const icon = MATERIALS[id]?.monster ? `assets/ui/icon_${MATERIALS[id].monster}.png` : 'assets/ui/icon_herb.png';
    row.innerHTML = `<img alt="" src="${icon}"><div class="meta"><b>${MATERIALS[id]?.name || id}</b><span>× ${n}</span></div>`;
    root.append(row);
  }
  if ((save.parts.herb | 0) > 0) {
    const cook = document.createElement('button');
    cook.className = 'btn';
    cook.textContent = 'Cook a draught from bitter herb';
    cook.addEventListener('click', () => {
      // craftDraught lives in logic; import would cycle if I forgot it. Inline the trade.
      if ((save.parts.herb | 0) < 1) return;
      const next = buyItem({ ...save, shards: save.shards + ITEMS.draught.price, parts: { ...save.parts, herb: save.parts.herb - 1 } }, 'draught');
      if (!next) return;
      save = next;
      persistSave(save);
      paintChest();
      paintVillage();
    });
    root.append(cook);
  }
}

function paintSettings() {
  $('set-quality-label').textContent = qualityOf(save.settings.quality).id || save.settings.quality;
  $('set-quality-label').textContent = save.settings.quality;
  $('set-volume').value = Math.round(save.settings.volume * 100);
  $('set-mute').textContent = save.settings.muted ? 'Muted' : 'On';
  $('set-sens').value = Math.round((save.settings.sensitivity || 1) * 100);
}

function startQuest(id) {
  if (!questUnlocked(save, id)) return;
  const pulled = pullKit(save);
  save = pulled.save;
  persistSave(save);
  kitSave = pulled.kit;
  hunt = createHunt({ questId: id, save, kit: pulled.kit, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  camYaw = hunt.player.yaw;
  paused = false;
  rewardShown = false;
  crouch = false;
  setMode('hunt');
  // Phones that allow it rotate into landscape. The promise rejects everywhere
// else (desktop, iOS); the portrait overlay is the fallback.
const lock = screen.orientation?.lock?.('landscape');
if (lock && typeof lock.catch === 'function') lock.catch(() => {});
  audio.play('roar');
}

function endHunt(backToVillage) {
  if (hunt && !rewardShown) {
    if (hunt.outcome) {
      applyOutcome();
      return;
    }
    save = refundKit(save, hunt.player.items);
    persistSave(save);
  }
  hunt = null;
  kitSave = null;
  rewardShown = false;
  if (document.pointerLockElement) document.exitPointerLock();
  setMode(backToVillage ? 'village' : 'title');
}

function applyOutcome() {
  if (!hunt || rewardShown) return;
  rewardShown = true;
  const outcome = hunt.outcome;
  const win = outcome.result === 'win' || outcome.result === 'capture';
  let rewards = { parts: {}, shards: 0 };
  if (win) {
    rewards = computeRewards(hunt.monster.id, {
      captured: outcome.result === 'capture',
      breaks: hunt.breaks,
      carves: outcome.carves || 0,
      seed: hunt.seed + (outcome.carves || 0),
    });
    save = grantRewards(save, hunt.quest.id, rewards, {
      time: hunt.time, faints: hunt.player.faints,
      captured: outcome.result === 'capture',
      breaks: (hunt.breaks.head ? 1 : 0) + (hunt.breaks.tail ? 1 : 0),
    });
  } else {
    save = mergeSave({ ...save, shards: (save.shards | 0) + 15 });
    rewards = { parts: {}, shards: 15 };
  }
  const gathered = {};
  for (const [k, n] of Object.entries(hunt.gathered || {})) {
    if (k === 'herb' || k === 'honey' || k === 'ore' || k === 'pebble' || k === 'wisp') gathered[k] = n;
  }
  save = mergeSave({ ...save, parts: addParts(save.parts, gathered) });
  save = refundKit(save, hunt.player.items);
  persistSave(save);
  const title = outcome.result === 'capture' ? 'Captured' : outcome.result === 'win' ? 'Slain' : 'Quest failed';
  $('reward-title').textContent = title;
  const clock = formatTime(hunt.quest.time - hunt.time);
  $('reward-sub').textContent = win
    ? `${hunt.quest.name} · time left ${clock} · faints ${hunt.player.faints}`
    : (outcome.reason === 'time' ? 'The clock ran out.' : 'Three faints. The hamlet brings you home.') + ' A small travel stipend is waiting.';
  const root = $('reward-list');
  root.replaceChildren();
  const shard = document.createElement('div');
  shard.className = 'line';
  shard.innerHTML = `<img alt="" src="assets/ui/icon_shard.png"><div class="meta"><b>${rewards.shards} shards</b></div>`;
  root.append(shard);
  for (const [id, n] of Object.entries(rewards.parts)) {
    const row = document.createElement('div');
    row.className = 'line';
    const icon = MATERIALS[id]?.monster ? `assets/ui/icon_${MATERIALS[id].monster}.png` : 'assets/ui/icon_herb.png';
    row.innerHTML = `<img alt="" src="${icon}"><div class="meta"><b>${MATERIALS[id]?.name || id}</b><span>× ${n}</span></div>`;
    root.append(row);
  }
  for (const [id, n] of Object.entries(gathered)) {
    if (!n) continue;
    const row = document.createElement('div');
    row.className = 'line';
    row.innerHTML = `<img alt="" src="assets/ui/icon_herb.png"><div class="meta"><b>${MATERIALS[id]?.name || id}</b><span>gathered × ${n}</span></div>`;
    root.append(row);
  }
  audio.play(win ? (outcome.result === 'capture' ? 'capture' : 'win') : 'lose');
  setMode('reward');
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function sampleInput() {
  let mx = 0;
  let my = 0;
  if (held.has('KeyA') || held.has('ArrowLeft')) mx -= 1;
  if (held.has('KeyD') || held.has('ArrowRight')) mx += 1;
  if (held.has('KeyW') || held.has('ArrowUp')) my += 1;
  if (held.has('KeyS') || held.has('ArrowDown')) my -= 1;
  if (stick.active) { mx = stick.x; my = stick.y; }
  const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }
  const input = {
    moveX: mx, moveY: my, camYaw,
    attack: edges.attack, attackHeld: edges.attackHeld || held.has('KeyJ') || mouseHeld,
    special: edges.special, dodge: edges.dodge, silk: edges.silk,
    interact: edges.interact, crouch: false, lockToggle: edges.lockToggle,
    mountToggle: edges.mountToggle, scout: edges.scout, finish: edges.finish,
    item: edges.item,
  };
  edges.attack = edges.special = edges.dodge = edges.silk = false;
  edges.interact = edges.lockToggle = edges.mountToggle = edges.scout = edges.finish = false;
  edges.item = null;
  if (crouch) input.crouch = true;
  // crouch is a toggle consumed once
  crouch = false;
  return input;
}

function onKey(e, down) {
  if (e.repeat) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (down) held.add(e.code);
  else held.delete(e.code);
  if (!down || mode === 'title' && e.code !== 'Enter') {
    if (!down) {
      if (e.code === 'KeyJ') edges.attackHeld = false;
    }
    if (!down) return;
  }
  if (e.code === 'Escape') {
    if (mode === 'hunt') { paused = true; setMode('pause'); $('pause-sub').textContent = hunt ? hunt.quest.name : ''; }
    else if (mode === 'pause') { paused = false; setMode('hunt'); }
    else if (mode !== 'title' && mode !== 'village' && mode !== 'reward') setMode(mode === 'settings' && hunt ? 'pause' : 'village');
    return;
  }
  if (mode !== 'hunt') return;
  if (e.code === 'KeyJ') { edges.attack = true; edges.attackHeld = true; }
  else if (e.code === 'KeyK') edges.special = true;
  else if (e.code === 'Space') edges.dodge = true;
  else if (e.code === 'KeyF') edges.silk = true;
  else if (e.code === 'KeyE') edges.interact = true;
  else if (e.code === 'KeyG') edges.mountToggle = true;
  else if (e.code === 'Tab') { e.preventDefault(); edges.lockToggle = true; }
  else if (e.code === 'KeyC') crouch = true;
  else if (e.code === 'KeyV') edges.scout = true;
  else if (e.code === 'KeyR') edges.item = 'whetstone';
  else if (e.code === 'Digit1') edges.item = 'draught';
  else if (e.code === 'Digit2') edges.item = 'strong';
  else if (e.code === 'Digit3') edges.item = 'trap';
  else if (e.code === 'Digit4') edges.item = 'tranq';
  else if (e.code === 'Digit5') edges.item = 'ration';
  else if (e.code === 'Digit6') edges.item = 'whetstone';
  else if (e.code === 'KeyQ') $('wheel').hidden = !$('wheel').hidden;
}
window.addEventListener('keydown', (e) => onKey(e, true));
window.addEventListener('keyup', (e) => onKey(e, false));

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'hunt') return;
  if (e.button === 0 && !e.target.closest?.('#touch')) {
    // Left click on the canvas looks only when pointer is locked; otherwise it asks for the lock.
  }
  if (e.pointerType === 'touch') {
    document.body.classList.add('touching');
    if (e.clientX < window.innerWidth * 0.46) {
      stick = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      const el = $('stick');
      el.style.left = `${e.clientX - 58}px`;
      el.style.bottom = 'auto';
      el.style.top = `${e.clientY - 58}px`;
    } else {
      camDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  } else if (e.button === 2 || e.button === 0) {
    camDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, look: e.button === 2 };
    if (e.button === 0) canvas.requestPointerLock?.();
  }
});
window.addEventListener('pointermove', (e) => {
  if (document.pointerLockElement === canvas) {
    camYaw -= e.movementX * 0.0032 * sens();
    return;
  }
  if (stick.active && e.pointerId === stick.id) {
    const j = joystickVector(e.clientX - stick.ox, e.clientY - stick.oy, 56);
    stick.x = j.x;
    stick.y = -j.y;
    const knob = $('knob');
    const travel = 34;
    knob.style.marginLeft = `${-24 + stick.x * travel}px`;
    knob.style.marginTop = `${-24 + (j.y) * travel}px`;
  } else if (camDrag && e.pointerId === camDrag.id && (e.buttons > 0)) {
    camYaw -= (e.clientX - camDrag.x) * 0.005 * sens();
    camDrag.x = e.clientX;
    camDrag.y = e.clientY;
  }
});
window.addEventListener('pointerup', (e) => {
  if (stick.active && e.pointerId === stick.id) {
    stick.active = false;
    $('knob').style.marginLeft = '-24px';
    $('knob').style.marginTop = '-24px';
  }
  if (camDrag && e.pointerId === camDrag.id) camDrag = null;
});
window.addEventListener('mousedown', (e) => {
  if (mode === 'hunt' && e.button === 0 && e.target === canvas) {
    edges.attack = true;
    mouseHeld = true;
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseHeld = false;
});

$('touch').addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  e.stopPropagation();
  e.preventDefault();
  const act = btn.dataset.act;
  if (act === 'attack') { edges.attack = true; edges.attackHeld = true; }
  else if (act === 'special') edges.special = true;
  else if (act === 'dodge') edges.dodge = true;
  else if (act === 'silk') edges.silk = true;
  else if (act === 'lock') edges.lockToggle = true;
  else if (act === 'mount') edges.mountToggle = true;
  else if (act === 'crouch') crouch = true;
  else if (act === 'scout') edges.scout = true;
  else if (act === 'wheel') $('wheel').hidden = !$('wheel').hidden;
});
$('touch').addEventListener('pointerup', (e) => {
  const btn = e.target.closest('button');
  if (btn?.dataset.act === 'attack') edges.attackHeld = false;
});
$('touch').addEventListener('pointercancel', () => { edges.attackHeld = false; });

function buildWheel() {
  const wheel = $('wheel');
  const slots = [
    ['draught', 'Herb'], ['strong', 'Strong'], ['trap', 'Snare'],
    ['tranq', 'Drowsy'], ['ration', 'Ration'], ['whetstone', 'Whet'],
  ];
  for (const [id, label] of slots) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<img alt="" src="assets/ui/icon_${id}.png"><small>${label}</small><small data-count="${id}">0</small>`;
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      edges.item = id;
      wheel.hidden = true;
    });
    wheel.append(b);
  }
}
buildWheel();

function bind(id, fn) { $(id).addEventListener('click', fn); }
bind('btn-quests', () => setMode('quests'));
bind('btn-continue', () => setMode('village'));
bind('btn-howto', () => setMode('howto'));
bind('btn-settings', () => setMode('settings'));
bind('btn-title', () => setMode('title'));
bind('btn-scrolls', () => setMode('quests'));
bind('btn-forge', () => setMode('forge'));
bind('btn-shop', () => setMode('shop'));
bind('btn-kitchen', () => setMode('kitchen'));
bind('btn-chest', () => setMode('chest'));
for (const [id, back] of [
  ['quests-close', 'village'], ['forge-close', 'village'], ['shop-close', 'village'],
  ['kitchen-close', 'village'], ['chest-close', 'village'],
]) bind(id, () => setMode(back));
bind('howto-close', () => setMode(returnTo === 'pause' ? 'village' : returnTo));
bind('settings-close', () => setMode(returnTo));
bind('pause-resume', () => { paused = false; setMode('hunt'); });
bind('pause-settings', () => setMode('settings'));
bind('pause-abandon', () => endHunt(true));
bind('reward-back', () => endHunt(true));
bind('btn-pause', () => { paused = true; $('pause-sub').textContent = hunt?.quest.name || ''; setMode('pause'); });
bind('prompt', () => { edges.interact = true; });
bind('rotate-leave', () => endHunt(true));
bind('set-quality', () => {
  const order = ['low', 'medium', 'high'];
  const i = order.indexOf(save.settings.quality);
  save = mergeSave({ ...save, settings: { ...save.settings, quality: order[(i + 1) % 3] } });
  persistSave(save);
  view?.applyQuality(save.settings.quality);
  paintSettings();
});
$('set-volume').addEventListener('input', (e) => {
  save = mergeSave({ ...save, settings: { ...save.settings, volume: Number(e.target.value) / 100 } });
  persistSave(save);
  audio.setVolume(save.settings.volume);
});
bind('set-mute', () => {
  save = mergeSave({ ...save, settings: { ...save.settings, muted: !save.settings.muted } });
  persistSave(save);
  audio.setMuted(save.settings.muted);
  paintSettings();
});
$('set-sens').addEventListener('input', (e) => {
  save = mergeSave({ ...save, settings: { ...save.settings, sensitivity: Number(e.target.value) / 100 } });
  persistSave(save);
});
bind('btn-install', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  $('btn-install').hidden = true;
});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  $('btn-install').hidden = false;
});

const ua = navigator.userAgent || '';
if (/iPad|iPhone|iPod/.test(ua)) $('ios-hint').hidden = false;

function updateHud() {
  if (!hunt || mode !== 'hunt') return;
  const p = hunt.player;
  const m = hunt.monster;
  $('hp-fill').style.transform = `scaleX(${Math.max(0, p.hp / p.maxHp)})`;
  $('stam-fill').style.transform = `scaleX(${Math.max(0, p.stam / p.maxStam)})`;
  $('sharp-fill').style.transform = `scaleX(${p.sharp / 100})`;
  let g = 0;
  let label = sharpnessTier(p.sharp);
  if (p.weapon === 'longblade') {
    g = p.flow / 100;
    label = `Flow · ${FLOW_NAMES[flowTier(p.flow)]}`;
  } else if (p.weapon === 'cleaver') {
    g = Math.min(1, p.charge / 1.15);
    label = `Charge ${chargeLevel(p.charge) + (p.charging || p.charge > 0 ? 1 : 0) || (p.charging ? 1 : 0)}`;
    label = p.charging || p.action === 'attack' ? `Charge ${chargeLevel(p.charge) + 1}` : 'Cleaver';
  } else {
    g = p.afterglow / 100;
    label = p.frenzy ? 'Frenzy' : p.afterglow > 30 ? 'Afterglow' : 'Twin Fangs';
  }
  $('gauge-fill').style.width = `${Math.round(g * 100)}%`;
  $('gauge-label').textContent = label;
  $('timer').textContent = formatTime(hunt.quest.time - hunt.time);
  const lives = Math.max(0, 3 - p.faints);
  [...$('faints').children].forEach((el, i) => el.classList.toggle('on', i < lives));
  $('mon-icon').src = `assets/ui/icon_${m.id}.png`;
  $('mon-name').textContent = m.discovered ? m.name : 'Unknown';
  const bits = [];
  if (m.enrage >= 2) bits.push('raging');
  else if (m.enrage === 1) bits.push('enraged');
  if (m.state === 'sleep') bits.push('asleep');
  if (m.state === 'flee') bits.push('fleeing');
  if (m.trapped > 0) bits.push('snared');
  if (isSkull(m)) bits.push('capturable');
  if (m.rideable) bits.push('threadable');
  if (hunt.breaks.head) bits.push('head broken');
  if (hunt.breaks.tail) bits.push('tail broken');
  $('mon-status').textContent = bits.join(' · ');
  $('area-name').textContent = hunt.areaName || '';
  if (hunt.toast) $('toast').textContent = hunt.toast.text;
  else $('toast').textContent = '';
  const prompt = interactPrompt(hunt);
  const btn = $('prompt');
  if (prompt && mode === 'hunt') { btn.hidden = false; btn.textContent = prompt.label; }
  else btn.hidden = true;
  const cd = hunt.player.silkCd?.length ? Math.min(...hunt.player.silkCd) : 0;
  $('silk-sweep').style.setProperty('--p', `${cooldownFraction(cd, SILK_CD) * 100}%`);
  for (const el of document.querySelectorAll('#wheel [data-count]')) {
    const id = el.dataset.count;
    el.textContent = id === 'whetstone' ? '∞' : String(hunt.player.items[id] | 0);
  }
  if (p.lock && m.alive) {
    const want = Math.atan2(m.x - p.x, m.z - p.z);
    let diff = want - camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    camYaw += diff * 0.08;
  }
  drawMap();
  drawFloats();
}

function isSkull(m) {
  const def = MONSTERS[m.id];
  return m.alive && m.hp > 0 && m.hp <= m.maxHp * def.captureAt && (m.fled || m.state === 'sleep');
}

function drawMap() {
  const c = $('minimap');
  const g = c.getContext('2d');
  const w = c.width;
  g.clearRect(0, 0, w, w);
  g.fillStyle = 'rgba(18, 28, 22, 0.2)';
  g.beginPath();
  g.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2);
  g.fill();
  const s = w / 120;
  const xy = (x, z) => [w / 2 + x * s, w / 2 + z * s];
  g.strokeStyle = 'rgba(243,234,216,0.25)';
  g.beginPath();
  g.arc(w / 2, w / 2, 54 * s, 0, Math.PI * 2);
  g.stroke();
  for (const a of [['#c24b38', 0, 42], ['#6a8f4e', -28, 18], ['#2f6a4a', 30, 10], ['#a86a3a', 16, -24], ['#6a7ea8', -16, -34]]) {
    const [x, y] = xy(a[1], a[2]);
    g.fillStyle = a[0];
    g.fillRect(x - 2, y - 2, 4, 4);
  }
  const m = hunt.monster;
  if (m && (m.discovered || hunt.scout > 0)) {
    const [x, y] = xy(m.x, m.z);
    g.fillStyle = m.rideable ? '#e2b15c' : '#e15a3a';
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fill();
  }
  const [px, py] = xy(hunt.player.x, hunt.player.z);
  g.save();
  g.translate(px, py);
  g.rotate(-hunt.player.yaw);
  g.fillStyle = '#f3ead8';
  g.beginPath();
  g.moveTo(0, -6);
  g.lineTo(4, 5);
  g.lineTo(-4, 5);
  g.fill();
  g.restore();
}

const floatPool = [];
function drawFloats() {
  const layer = $('floats');
  const list = hunt.floats || [];
  while (floatPool.length < list.length) {
    const span = document.createElement('span');
    layer.append(span);
    floatPool.push(span);
  }
  floatPool.forEach((el, i) => {
    const f = list[i];
    if (!f || !view) { el.hidden = true; return; }
    const p = view.project(f.x, (f.y || 1) + (1 - f.t) * 0.8, f.z);
    if (p.behind) { el.hidden = true; return; }
    el.hidden = false;
    el.className = f.kind || 'hit';
    el.textContent = f.text;
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.opacity = String(Math.max(0, f.t));
  });
}

let view = null;
const portrait = () => portraitBlocked(window.innerWidth, window.innerHeight, mode === 'pause' ? 'hunt' : mode);

function loop(now) {
  requestAnimationFrame(loop);
  const t = now / 1000;
  if (!loop.prev) loop.prev = t;
  let dt = Math.min(0.05, t - loop.prev);
  loop.prev = t;
  const gated = portrait();
  $('rotate').hidden = !gated;
  if (mode === 'hunt' && hunt && !paused && !gated) {
    const input = sampleInput();
    stepHunt(hunt, input, dt);
    for (const fx of hunt.fx || []) if (fx.sfx) audio.play(fx.sfx);
    if (hunt.player.lock) { /* camera eased in updateHud */ }
    if (hunt.outcome && !rewardShown) applyOutcome();
    updateHud();
  } else if (mode === 'hunt') {
    // Keep the picture, drop the edges so they don't queue through a pause.
    sampleInput();
  }
  if (view) {
    view.update({
      mode: mode === 'hunt' || mode === 'pause' || mode === 'reward' ? 'hunt' : 'village',
      hunt, dt, camYaw, shake: save.settings.shake,
    }, dt);
  }
  audio.tick(t, mode === 'hunt' ? 'hunt' : 'village');
}

window.addEventListener('resize', () => view?.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'hunt') {
    paused = true;
    $('pause-sub').textContent = hunt?.quest.name || '';
    setMode('pause');
  }
});
window.addEventListener('pointerdown', () => audio.unlock(), { once: false });

async function boot() {
  audio.setVolume(save.settings.volume);
  audio.setMuted(save.settings.muted);
  try {
    view = await createView(canvas, {
      onProgress(done, total) {
        $('load-bar').style.width = `${Math.round(done / total * 100)}%`;
        $('load-label').textContent = `Waking the hamlet… ${done}/${total}`;
      },
    });
    view.applyQuality(save.settings.quality);
  } catch (err) {
    console.error(err);
    $('fallback').hidden = false;
    $('title').hidden = true;
    return;
  }
  $('load-label').textContent = 'Shadebloom is awake.';
  for (const id of ['btn-quests', 'btn-howto', 'btn-settings']) $(id).disabled = false;
  paintVillage();
  window.__MHW.ready = true;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => console.warn('sw', err));
  }
  requestAnimationFrame(loop);
}

boot();
