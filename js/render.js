// Three.js view for Shadebloom. Models come from the Blender pipeline.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import {
  terrainHeight, terrainGradient, TREES, ROCKS, GRASS, qualityOf, AREAS,
} from './logic.js';

const FILES = {
  hunter: 'assets/models/hunter.glb',
  soot: 'assets/models/soot.glb',
  bramble: 'assets/models/bramble.glb',
  tuskbane: 'assets/models/tuskbane.glb',
  silkreaver: 'assets/models/silkreaver.glb',
  embercrest: 'assets/models/embercrest.glb',
  stormspine: 'assets/models/stormspine.glb',
  pebblit: 'assets/models/pebblit.glb',
  wispwyrm: 'assets/models/wispwyrm.glb',
  smith: 'assets/models/npc_smith.glb',
  clerk: 'assets/models/npc_clerk.glb',
};

const RIDE_LIFT = { tuskbane: 0.95, silkreaver: 0.85, embercrest: 1.45, stormspine: 0.7 };
const ONCE = new Set(['Attack', 'Dodge', 'Silk', 'Death', 'Cast', 'Sharpen', 'Charge']);

function bone(root, name) {
  let found = null;
  root.traverse(o => { if (o.name === name && (o.isBone || o.type === 'Bone')) found = o; });
  return found;
}

function prepMaterials(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = mats.filter(Boolean).map(m => {
      const c = m.clone();
      c.userData.baseEmissive = c.emissive ? c.emissive.clone() : new THREE.Color(0);
      return c;
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
  });
}

function makeActor(gltf) {
  const root = cloneSkinned(gltf.scene);
  root.updateMatrixWorld(true);
  prepMaterials(root);
  const mixer = new THREE.AnimationMixer(root);
  const clips = {};
  for (const clip of gltf.animations) clips[clip.name] = clip;
  const actor = { root, mixer, clips, action: null, current: '', swingId: -1 };
  const handR = bone(root, 'ForeR');
  const handL = bone(root, 'ForeL');
  const grab = (name, hand) => {
    const w = root.getObjectByName(name);
    if (w && hand) hand.attach(w);
    return w;
  };
  actor.weapons = {
    longblade: [grab('WeaponLong', handR), grab('WeaponLongHilt', handR)].filter(Boolean),
    cleaver: [grab('WeaponCleaver', handR)].filter(Boolean),
    fangs: [grab('WeaponFangR', handR), grab('WeaponFangL', handL)].filter(Boolean),
  };
  return actor;
}

function play(actor, name, restart) {
  if (!actor?.mixer) return;
  const clip = actor.clips[name] || actor.clips.Idle || actor.clips.Run;
  if (!clip) return;
  if (actor.current === name && !restart) return;
  const next = actor.mixer.clipAction(clip);
  next.reset();
  next.enabled = true;
  next.clampWhenFinished = true;
  next.setLoop(ONCE.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, ONCE.has(name) ? 1 : Infinity);
  next.fadeIn(0.1).play();
  if (actor.action && actor.action !== next) actor.action.fadeOut(0.1);
  actor.action = next;
  actor.current = name;
}

function setWeapons(actor, id) {
  if (!actor?.weapons) return;
  for (const [key, list] of Object.entries(actor.weapons)) {
    const on = key === id;
    for (const w of list) w.visible = on;
  }
}

function glow(root, color, amount) {
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m.emissive) continue;
      m.emissive.copy(m.userData.baseEmissive || new THREE.Color(0));
      if (amount > 0) m.emissive.lerp(new THREE.Color(color), amount);
    }
  });
}

function fallbackActor(color, tall) {
  const root = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, tall, 3, 6), mat);
  body.position.y = tall * 0.6;
  body.castShadow = true;
  root.add(body);
  return { root, mixer: null, clips: {}, weapons: null, action: null, current: '' };
}

function groundColor(x, z, h, slope) {
  if (h < 0.02) return [0.16, 0.28, 0.27];
  if (slope > 1.05) return [0.38, 0.32, 0.26];
  if (h > 5.2) return [0.42, 0.44, 0.40];
  if (h > 2.4) return [0.45, 0.36, 0.26];
  if (x > 12 && z < 22 && z > -8) return [0.20, 0.38, 0.22];
  return [0.36, 0.52, 0.28];
}

export async function createView(canvas, { onProgress } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0xc5d2c2, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc5d2c2, 22, 62);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 140);

  const hemi = new THREE.HemisphereLight(0xd5e2ee, 0x3d4a32, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3df, 1.2);
  sun.position.set(14, 22, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 48;
  const extent = 16;
  sun.shadow.camera.left = -extent;
  sun.shadow.camera.right = extent;
  sun.shadow.camera.top = extent;
  sun.shadow.camera.bottom = -extent;
  scene.add(sun);
  scene.add(sun.target);

  const rift = new THREE.Group();
  const village = new THREE.Group();
  scene.add(rift, village);

  buildTerrain(rift);
  buildScatter(rift);
  buildCamp(rift);
  buildVillage(village);

  const markers = new THREE.Group();
  rift.add(markers);
  const nodeMeshes = new Map();
  const endemicMeshes = [];

  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.82, 1, 28);
  for (let i = 0; i < 10; i++) {
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0xe15a3a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    rift.add(mesh);
    rings.push(mesh);
  }
  const lanes = [];
  const laneGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(laneGeo, new THREE.MeshBasicMaterial({
      color: 0xe15a3a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    rift.add(mesh);
    lanes.push(mesh);
  }
  const shots = [];
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff8844 }));
    mesh.visible = false;
    rift.add(mesh);
    shots.push(mesh);
  }
  const scouts = [];
  for (let i = 0; i < 5; i++) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd6ecff }));
    mesh.visible = false;
    rift.add(mesh);
    scouts.push(mesh);
  }

  const loader = new GLTFLoader();
  const library = {};
  const names = Object.keys(FILES);
  let loaded = 0;
  await Promise.all(names.map(async (name) => {
    try {
      library[name] = await loader.loadAsync(FILES[name]);
    } catch (err) {
      console.warn('model failed', name, err);
      library[name] = null;
    }
    loaded += 1;
    if (onProgress) onProgress(loaded, names.length);
  }));

  const actors = {};
  const spawn = (key, color, tall) => library[key] ? makeActor(library[key]) : fallbackActor(color, tall);
  actors.player = spawn('hunter', 0x2c3a55, 1.6);
  setWeapons(actors.player, 'longblade');
  actors.cat = spawn('soot', 0x222226, 0.4);
  actors.dog = spawn('bramble', 0x8a4e28, 0.7);
  actors.smith = spawn('smith', 0x6a3a28, 1.6);
  actors.clerk = spawn('clerk', 0x4a4060, 1.6);
  for (const id of ['tuskbane', 'silkreaver', 'embercrest', 'stormspine']) {
    actors[id] = spawn(id, 0x886644, 1.2);
    actors[id].root.visible = false;
    rift.add(actors[id].root);
  }
  rift.add(actors.player.root, actors.cat.root, actors.dog.root);
  actors.smith.root.position.set(-1.6, 0, 1.2);
  actors.smith.root.rotation.y = 0.4;
  actors.clerk.root.position.set(1.8, 0, 0.4);
  actors.clerk.root.rotation.y = -0.6;
  village.add(actors.smith.root, actors.clerk.root);
  play(actors.smith, 'Idle');
  play(actors.clerk, 'Idle');

  actors.smalls = [];

  const dummy = new THREE.Vector3();
  let quality = qualityOf('medium');
  let villageYaw = 0.4;
  let mode = 'village';
  let camReady = false;

  function applyQuality(id) {
    quality = qualityOf(id);
    const pr = Math.min(window.devicePixelRatio || 1, quality.pixelRatio);
    renderer.setPixelRatio(pr);
    renderer.shadowMap.enabled = quality.shadows;
    sun.castShadow = quality.shadows;
    resize();
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, quality.pixelRatio);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function place(actor, x, y, z, yaw, anim, restart) {
    actor.root.visible = true;
    actor.root.position.set(x, y, z);
    actor.root.rotation.y = yaw || 0;
    if (anim) play(actor, anim, restart);
  }

  function update(state, dt) {
    mode = state.mode === 'hunt' ? 'hunt' : 'village';
    rift.visible = mode === 'hunt';
    village.visible = mode !== 'hunt';
    const hunt = state.hunt;
    const shakeOn = state.shake !== false;
    if (mode !== 'hunt') camReady = false;
    if (mode === 'village') {
      villageYaw += dt * 0.12;
      const dist = 9.5;
      const look = new THREE.Vector3(0, 1.1, 0.2);
      camera.position.set(Math.sin(villageYaw) * dist, 4.2, Math.cos(villageYaw) * dist);
      camera.lookAt(look);
      scene.background = new THREE.Color(0x1b2433);
      scene.fog.color.set(0x1b2433);
      scene.fog.near = 12;
      scene.fog.far = 28;
      if (actors.smith.mixer) actors.smith.mixer.update(dt);
      if (actors.clerk.mixer) actors.clerk.mixer.update(dt);
      renderer.render(scene, camera);
      return;
    }
    if (!hunt) { renderer.render(scene, camera); return; }
    scene.background = new THREE.Color(0xc5d2c2);
    scene.fog.color.set(0xc5d2c2);
    scene.fog.near = 24;
    scene.fog.far = 64;

    const p = hunt.player;
    const m = hunt.monster;
    const monActor = actors[m.id];
    for (const id of ['tuskbane', 'silkreaver', 'embercrest', 'stormspine']) {
      if (actors[id]) actors[id].root.visible = id === m.id;
    }
    const monAnim = m.anim === 'death' ? 'Death'
      : m.anim === 'attack' ? 'Attack'
      : m.anim === 'cast' ? 'Cast'
      : m.anim === 'run' ? 'Run' : 'Idle';
    if (monActor) {
      place(monActor, m.x, m.y, m.z, m.yaw, monAnim, false);
      const hot = m.hitFlash > 0 ? 0.65 : m.enrage > 0 ? 0.28 : 0;
      glow(monActor.root, m.enrage > 1 ? 0x66ccff : 0xff5a2a, hot);
      if (monActor.mixer) monActor.mixer.update(dt);
    }

    let py = p.y;
    let anim = 'Idle';
    if (p.anim === 'run') anim = 'Run';
    else if (p.anim === 'attack' || p.anim === 'special') anim = 'Attack';
    else if (p.anim === 'dodge') anim = 'Dodge';
    else if (p.anim === 'silk' || p.anim === 'counter') anim = 'Silk';
    else if (p.anim === 'charge') anim = 'Charge';
    else if (p.anim === 'sharpen') anim = 'Sharpen';
    else if (p.anim === 'ride') anim = 'Ride';
    else if (p.anim === 'dead' || p.anim === 'faint') anim = 'Death';
    else if (p.anim === 'crouch') anim = 'Idle';
    if (p.mountedDog) py += 0.62;
    if (p.ridingMonster) py += RIDE_LIFT[m.id] || 0.8;
    setWeapons(actors.player, p.weapon);
    const restart = p.swingId !== actors.player.swingId && (anim === 'Attack' || anim === 'Dodge' || anim === 'Silk');
    actors.player.swingId = p.swingId || 0;
    place(actors.player, p.x, py, p.z, p.yaw, anim, restart);
    if (actors.player.mixer) actors.player.mixer.update(dt);

    const catAnim = hunt.cat.anim === 'run' ? 'Run' : hunt.cat.anim === 'attack' ? 'Attack' : 'Idle';
    place(actors.cat, hunt.cat.x, hunt.cat.y, hunt.cat.z, hunt.cat.yaw, catAnim, false);
    if (actors.cat.mixer) actors.cat.mixer.update(dt);
    const dogAnim = hunt.dog.anim === 'run' ? 'Run' : 'Idle';
    place(actors.dog, hunt.dog.x, hunt.dog.y, hunt.dog.z, hunt.dog.yaw, dogAnim, false);
    if (actors.dog.mixer) actors.dog.mixer.update(dt);

    syncSmalls(hunt, dt);
    syncMarkers(hunt);
    syncFx(hunt);

    const look = new THREE.Vector3(p.x, py + 1.35, p.z);
    if (p.lock && m.alive) look.lerp(new THREE.Vector3(m.x, m.y + 1.2, m.z), 0.22);
    const yaw = state.camYaw || 0;
    const dist = p.lock ? 10.2 : 9.4;
    const pitch = 0.52;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    dummy.set(
      look.x - fx * dist * Math.cos(pitch),
      look.y + dist * Math.sin(pitch),
      look.z - fz * dist * Math.cos(pitch),
    );
    const floor = terrainHeight(dummy.x, dummy.z) + 0.45;
    if (dummy.y < floor) dummy.y = floor;
    if (shakeOn && hunt.shake > 0) {
      dummy.x += (Math.random() - 0.5) * hunt.shake * 0.35;
      dummy.y += (Math.random() - 0.5) * hunt.shake * 0.2;
    }
    if (!camReady) {
      camera.position.copy(dummy);
      camReady = true;
    } else {
      const k = 1 - Math.pow(0.0012, Math.max(0.001, dt));
      camera.position.lerp(dummy, Math.min(1, k));
    }
    camera.lookAt(look);
    sun.position.set(look.x + 12, look.y + 18, look.z + 8);
    sun.target.position.copy(look);
    renderer.render(scene, camera);
  }

  function syncSmalls(hunt, dt) {
    while (actors.smalls.length < hunt.smalls.length) {
      const src = hunt.smalls[actors.smalls.length];
      const key = src.kind === 'wispwyrm' ? 'wispwyrm' : 'pebblit';
      const actor = library[key] ? makeActor(library[key]) : fallbackActor(0x889988, 0.3);
      rift.add(actor.root);
      actors.smalls.push(actor);
    }
    hunt.smalls.forEach((s, i) => {
      const actor = actors.smalls[i];
      actor.root.visible = s.alive;
      if (!s.alive) return;
      const anim = s.anim === 'run' ? 'Run' : s.anim === 'attack' ? 'Attack' : s.anim === 'death' ? 'Death' : 'Idle';
      place(actor, s.x, s.y, s.z, s.yaw, anim, false);
      if (actor.mixer) actor.mixer.update(dt);
    });
  }

  function syncMarkers(hunt) {
    for (const n of hunt.nodes) {
      let mesh = nodeMeshes.get(n.id);
      if (!mesh) {
        const color = n.kind === 'herb' ? 0x6ea85a : n.kind === 'honey' ? 0xe2b15c : 0x8aa0b5;
        mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshLambertMaterial({ color }));
        mesh.castShadow = true;
        markers.add(mesh);
        nodeMeshes.set(n.id, mesh);
      }
      mesh.visible = !n.used;
      mesh.position.set(n.x, terrainHeight(n.x, n.z) + 0.45, n.z);
      mesh.rotation.y += 0.01;
    }
    hunt.endemic.forEach((e, i) => {
      if (!endemicMeshes[i]) {
        const color = e.kind === 'verdant' ? 0x7dcc6a : e.kind === 'amber' ? 0xf0c14a : 0xef5d6a;
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color }));
        markers.add(mesh);
        endemicMeshes[i] = mesh;
      }
      const mesh = endemicMeshes[i];
      mesh.visible = !e.used;
      mesh.position.set(e.x, terrainHeight(e.x, e.z) + 0.7 + Math.sin(performance.now() / 400 + i) * 0.08, e.z);
    });
  }

  function syncFx(hunt) {
    const tels = hunt.telegraphs || [];
    rings.forEach(r => { r.visible = false; });
    lanes.forEach(l => { l.visible = false; });
    let ri = 0;
    let li = 0;
    for (const t of tels) {
      const y = terrainHeight(t.x, t.z) + 0.08;
      if (t.shape === 'circle' || t.shape === 'arc') {
        const mesh = rings[ri++];
        if (!mesh) continue;
        mesh.visible = true;
        mesh.position.set(t.x, y, t.z);
        const rad = t.r || t.range || 2;
        mesh.scale.set(rad, rad, rad);
        const mat = mesh.material;
        mat.color.set(t.kind === 'web' ? 0x8fd18a : t.kind === 'trap' ? 0xe2b15c : t.hot ? 0xff3b2f : 0xffb15a);
        mat.opacity = t.hot ? 0.55 : 0.38;
      } else if (t.shape === 'line') {
        const mesh = lanes[li++];
        if (!mesh) continue;
        mesh.visible = true;
        const len = t.len || 6;
        const wid = t.width || 1.4;
        mesh.scale.set(wid, len, 1);
        mesh.position.set(
          t.x + Math.sin(t.yaw) * len * 0.5,
          y,
          t.z + Math.cos(t.yaw) * len * 0.5,
        );
        mesh.rotation.z = -(t.yaw || 0);
        mesh.material.color.set(t.hot ? 0xff3b2f : 0xffb15a);
        mesh.material.opacity = t.hot ? 0.5 : 0.32;
      }
    }
    shots.forEach(s => { s.visible = false; });
    (hunt.projectiles || []).forEach((b, i) => {
      const mesh = shots[i];
      if (!mesh) return;
      mesh.visible = true;
      mesh.position.set(b.x, b.y || terrainHeight(b.x, b.z) + 1, b.z);
      mesh.material.color.set(b.kind === 'spark' ? 0x9ad7ff : 0xff6a32);
    });
    const m = hunt.monster;
    const p = hunt.player;
    scouts.forEach((s, i) => {
      if (!(hunt.scout > 0) || !m) { s.visible = false; return; }
      s.visible = true;
      const t = ((performance.now() / 900) + i / 5) % 1;
      s.position.set(
        p.x + (m.x - p.x) * t,
        terrainHeight(p.x, p.z) + 1.2 + Math.sin(t * 6) * 0.2,
        p.z + (m.z - p.z) * t,
      );
    });
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      behind: v.z < 0 || v.z > 1,
    };
  }

  applyQuality('medium');
  resize();
  // First picture so the title isn't a blank canvas if the splash is slow.
  update({ mode: 'village', hunt: null, camYaw: 0, shake: false }, 0.016);

  return { resize, applyQuality, update, project, areas: AREAS };
}

function buildTerrain(rift) {
  const n = 70;
  const span = 116;
  const geo = new THREE.PlaneGeometry(span, span, n, n);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const slope = terrainGradient(x, z).slope;
    const c = groundColor(x, z, h, slope);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  rift.add(mesh);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 20),
    new THREE.MeshLambertMaterial({ color: 0x2c6a66, transparent: true, opacity: 0.72 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(34, 0.08, 14);
  rift.add(water);
}

function buildScatter(rift) {
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4632 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x3f6b3a });
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x6d675f });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 5), trunkMat, TREES.length);
  const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(0.72, 1.7, 6), leafMat, TREES.length);
  trunks.castShadow = true;
  leaves.castShadow = true;
  const d = new THREE.Object3D();
  TREES.forEach((t, i) => {
    const y = terrainHeight(t.x, t.z);
    d.position.set(t.x, y + 0.55 * t.s, t.z);
    d.scale.setScalar(t.s);
    d.rotation.set(0, t.rot, 0);
    d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix);
    d.position.set(t.x, y + 1.45 * t.s, t.z);
    d.updateMatrix();
    leaves.setMatrixAt(i, d.matrix);
  });
  rift.add(trunks, leaves);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, ROCKS.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  ROCKS.forEach((r, i) => {
    const y = terrainHeight(r.x, r.z);
    d.position.set(r.x, y + r.r * 0.35, r.z);
    d.scale.set(r.r, r.r * 0.7, r.r);
    d.rotation.set(0, i, 0);
    d.updateMatrix();
    rocks.setMatrixAt(i, d.matrix);
  });
  rift.add(rocks);
  // Tall-grass cards. Cheap, and they mark the crouch spots.
  const grass = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.45, 0.7),
    new THREE.MeshLambertMaterial({ color: 0x6a9a48, side: THREE.DoubleSide }),
    160,
  );
  let gi = 0;
  for (const g of GRASS) {
    for (let k = 0; k < 28 && gi < 160; k++, gi++) {
      const a = Math.random() * Math.PI * 2;
      const rad = Math.random() * g.r;
      const x = g.x + Math.cos(a) * rad;
      const z = g.z + Math.sin(a) * rad;
      d.position.set(x, terrainHeight(x, z) + 0.28, z);
      d.scale.set(0.45, 0.7 + Math.random() * 0.4, 1);
      d.rotation.set(0, Math.random() * Math.PI, 0);
      d.updateMatrix();
      grass.setMatrixAt(gi, d.matrix);
    }
  }
  grass.count = gi;
  rift.add(grass);
}

function buildCamp(rift) {
  const cloth = new THREE.MeshLambertMaterial({ color: 0xc24b38 });
  const wood = new THREE.MeshLambertMaterial({ color: 0x6b4a30 });
  const tent = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.25, 4), cloth);
  tent.position.set(-3.4, terrainHeight(-3.4, 38.2) + 0.62, 38.2);
  tent.castShadow = true;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 5), wood);
  post.position.set(1.6, terrainHeight(1.6, 43.5) + 0.7, 43.5);
  const fire = new THREE.PointLight(0xff7a3a, 1.4, 8);
  fire.position.set(0.2, terrainHeight(0.2, 41) + 0.6, 41);
  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff5a2a }));
  coals.position.copy(fire.position);
  coals.position.y -= 0.25;
  rift.add(tent, post, fire, coals);
}

function buildVillage(village) {
  const wood = new THREE.MeshLambertMaterial({ color: 0x6d5136 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x241c18 });
  const cloth = new THREE.MeshLambertMaterial({ color: 0xc24b38 });
  const paper = new THREE.MeshLambertMaterial({ color: 0xe7dcc4 });
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.4, 0.35, 8), wood);
  deck.position.y = 0.15;
  deck.receiveShadow = true;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.28), dark);
  const postR = postL.clone();
  postL.position.set(-1.4, 1.5, -3.4);
  postR.position.set(1.4, 1.5, -3.4);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.45, 0.08), cloth);
  banner.position.set(0, 2.7, -3.4);
  const forge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1), dark);
  forge.position.set(-3.4, 0.7, 0.2);
  const glow = new THREE.PointLight(0xff6a32, 2.2, 7);
  glow.position.set(-3.4, 1.3, 0.2);
  const stall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.8), paper);
  stall.position.set(3.3, 0.8, -0.4);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 0.12), paper);
  board.position.set(0.2, 1.3, -1.6);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.5), dark);
  chest.position.set(-0.4, 0.5, 2.2);
  village.add(deck, postL, postR, banner, forge, glow, stall, board, chest);
}
