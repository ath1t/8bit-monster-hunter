// Three.js view for Shadebloom. Models come from the Blender pipeline.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

const RIDE_LIFT = { tuskbane: 0.62, silkreaver: 0.72, embercrest: 1.15, stormspine: 0.48 };
const ONCE = new Set(['Attack', 'Dodge', 'Silk', 'Death', 'Cast', 'Sharpen', 'Charge']);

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
  // Weapons are skinned to the hand bones in the GLB. Reparenting them
  // would pull the grip back out of the fist.
  const grab = (name) => root.getObjectByName(name);
  actor.weapons = {
    longblade: [grab('WeaponLong'), grab('WeaponLongHilt')].filter(Boolean),
    cleaver: [grab('WeaponCleaver')].filter(Boolean),
    fangs: [grab('WeaponFangR'), grab('WeaponFangL')].filter(Boolean),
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
  next.fadeIn(0.18).play();
  if (actor.action && actor.action !== next) actor.action.fadeOut(0.18);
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

function addContact(actor, radius) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 14),
    new THREE.MeshBasicMaterial({ color: 0x10140e, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.035;
  mesh.renderOrder = 2;
  actor.root.add(mesh);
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



export async function createView(canvas, { onProgress } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0xc5d2c2, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc9d2c2, 30, 74);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 28, 18), skyMaterial());
  sky.frustumCulled = false;
  scene.add(sky);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 160);

  const hemi = new THREE.HemisphereLight(0xc9d8ea, 0x3e5334, 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d2, 1.45);
  const rim = new THREE.DirectionalLight(0x7ea0c4, 0.38);
  rim.position.set(-12, 8, -6);
  scene.add(rim);
  sun.position.set(14, 22, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 64;
  const extent = 22;
  sun.shadow.camera.left = -extent;
  sun.shadow.camera.right = extent;
  sun.shadow.camera.top = extent;
  sun.shadow.camera.bottom = -extent;
  scene.add(sun);
  scene.add(sun.target);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.HemisphereLight(0xd5e2f2, 0x4d5c3a, 0.75));
  const envKey = new THREE.DirectionalLight(0xfff1d4, 2.5);
  envKey.position.set(6, 12, 5);
  envScene.add(envKey);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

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
  addContact(actors.player, 0.42);
  actors.cat = spawn('soot', 0x222226, 0.4);
  addContact(actors.cat, 0.18);
  actors.dog = spawn('bramble', 0x8a4e28, 0.7);
  addContact(actors.dog, 0.38);
  actors.smith = spawn('smith', 0x6a3a28, 1.6);
  actors.clerk = spawn('clerk', 0x4a4060, 1.6);
  for (const id of ['tuskbane', 'silkreaver', 'embercrest', 'stormspine']) {
    actors[id] = spawn(id, 0x886644, 1.2);
    addContact(actors[id], id === 'silkreaver' || id === 'tuskbane' ? 1.05 : 0.85);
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
  let frameMode = null;

  function applyQuality(id) {
    quality = qualityOf(id);
    const pr = Math.min(window.devicePixelRatio || 1, quality.pixelRatio);
    renderer.setPixelRatio(pr);
    renderer.shadowMap.enabled = quality.shadows;
    sun.castShadow = quality.shadows;
    const map = id === 'high' ? 2048 : 1024;
    sun.shadow.mapSize.set(map, map);
    if (grassMesh) grassMesh.count = Math.min(grassMesh.userData.full, quality.grass);
    for (const mesh of treeMeshes) mesh.count = Math.min(mesh.userData.full, quality.trees);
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
      const dist = 12.4;
      const look = new THREE.Vector3(0, 1.4, 0.15);
      camera.position.set(Math.sin(villageYaw) * dist, 5.6, Math.cos(villageYaw) * dist);
      camera.lookAt(look);
      scene.background = null;
      paintSky(sky, 'village');
      sun.intensity = 1.35;
      hemi.intensity = 0.72;
      scene.fog.color.set(0xc4b39a);
      scene.fog.near = 24;
      scene.fog.far = 52;
      if (actors.smith.mixer) actors.smith.mixer.update(dt);
      if (actors.clerk.mixer) actors.clerk.mixer.update(dt);
      sky.position.copy(camera.position);
      renderer.render(scene, camera);
      return;
    }
    if (!hunt) { sky.position.copy(camera.position); renderer.render(scene, camera); return; }
    scene.background = null;
    paintSky(sky, 'hunt');
    sun.intensity = 1.55;
    hemi.intensity = 0.58;
    scene.fog.color.set(0xc9d2c2);
    scene.fog.near = 30;
    scene.fog.far = 74;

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
    if (frameMode === 'hunter' || frameMode === 'monster') {
      const monsterShot = frameMode === 'monster';
      const target = monsterShot
        ? new THREE.Vector3(m.x, m.y + 0.72, m.z)
        : new THREE.Vector3(p.x, py + 1.2, p.z);
      const yaw = monsterShot ? m.yaw + 0.7 : p.yaw;
      const dist = monsterShot ? 4.2 : 2.5;
      camera.position.set(
        target.x + Math.sin(yaw) * dist,
        target.y + 0.2,
        target.z + Math.cos(yaw) * dist,
      );
      camera.lookAt(target);
    }
    sun.position.set(look.x + 12, look.y + 18, look.z + 8);
    sun.target.position.copy(look);
    if (waterMat?.normalMap) waterMat.normalMap.offset.x = (performance.now() * 0.00004) % 1;
    sky.position.copy(camera.position);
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

  return {
    resize, applyQuality, update, project, areas: AREAS,
    setFrame(next) { frameMode = next || null; camReady = false; },
  };
}

let grassMesh = null;
let treeMeshes = [];
let waterMat = null;

function skyMaterial() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      top: { value: new THREE.Color(0x7eadd4) },
      horizon: { value: new THREE.Color(0xc9d2c2) },
      bottom: { value: new THREE.Color(0x6d8a58) },
      sunColor: { value: new THREE.Color(0xfff3d2) },
      sunDir: { value: new THREE.Vector3(0.45, 0.72, 0.38).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 bottom;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(horizon, top, smoothstep(0.0, 0.45, h));
        col = mix(bottom, col, smoothstep(-0.2, 0.08, h));
        float sun = pow(max(dot(dir, sunDir), 0.0), 220.0);
        col += sunColor * sun;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return mat;
}

function paintSky(sky, mode) {
  const u = sky.material.uniforms;
  if (mode === 'village') {
    u.top.value.set(0x7f96b4);
    u.horizon.value.set(0xe2c39a);
    u.bottom.value.set(0x6a5340);
    u.sunColor.value.set(0xffe0b0);
    u.sunDir.value.set(0.35, 0.55, 0.25).normalize();
  } else {
    u.top.value.set(0x7eadd4);
    u.horizon.value.set(0xc9d2c2);
    u.bottom.value.set(0x6d8a58);
    u.sunColor.value.set(0xfff3d2);
    u.sunDir.value.set(0.45, 0.72, 0.38).normalize();
  }
}

function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(size, paint, colorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  if (colorSpace) tex.colorSpace = colorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function terrainTextures() {
  const size = 256;
  const height = new Float32Array(size * size);
  const rand = rng(7);
  const noise = new Float32Array(64 * 64);
  for (let i = 0; i < noise.length; i++) noise[i] = rand();
  const sample = (x, y) => {
    const ix = ((x % 64) + 64) % 64;
    const iy = ((y % 64) + 64) % 64;
    const x0 = Math.floor(ix);
    const y0 = Math.floor(iy);
    const fx = ix - x0;
    const fy = iy - y0;
    const at = (px, py) => noise[((py & 63) * 64) + (px & 63)];
    const a = at(x0, y0);
    const b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1);
    const d = at(x0 + 1, y0 + 1);
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / 8;
      const v = y / 8;
      height[y * size + x] = sample(u, v) * 0.65 + sample(u * 3.1, v * 3.1) * 0.35;
    }
  }
  const albedo = canvasTex(size, (g) => {
    const img = g.createImageData(size, size);
    for (let i = 0; i < height.length; i++) {
      const h = height[i];
      const grit = (i % 17) / 17;
      img.data[i * 4] = Math.min(255, (92 + h * 70 + grit * 12));
      img.data[i * 4 + 1] = Math.min(255, (78 + h * 48 + grit * 8));
      img.data[i * 4 + 2] = Math.min(255, (48 + h * 28));
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, THREE.SRGBColorSpace);
  const normal = canvasTex(size, (g) => {
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const hl = height[y * size + ((x - 1 + size) % size)];
        const hr = height[y * size + ((x + 1) % size)];
        const hd = height[((y - 1 + size) % size) * size + x];
        const hu = height[((y + 1) % size) * size + x];
        let nx = (hl - hr) * 3.2;
        let ny = (hd - hu) * 3.2;
        let nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx = nx / len * 0.5 + 0.5;
        ny = ny / len * 0.5 + 0.5;
        nz = nz / len * 0.5 + 0.5;
        const i = (y * size + x) * 4;
        img.data[i] = nx * 255;
        img.data[i + 1] = ny * 255;
        img.data[i + 2] = nz * 255;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  const rough = canvasTex(size, (g) => {
    const img = g.createImageData(size, size);
    for (let i = 0; i < height.length; i++) {
      const r = Math.min(255, 150 + height[i] * 90);
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = r;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  albedo.repeat.set(22, 22);
  normal.repeat.set(22, 22);
  rough.repeat.set(22, 22);
  return { albedo, normal, rough };
}

function groundColor(x, z, h, slope) {
  const speckle = Math.sin(x * 1.7) * Math.cos(z * 1.3) * 0.035 + Math.sin((x + z) * 0.45) * 0.025;
  const path = Math.abs(x * 0.15 + Math.sin(z * 0.12) * 4) < 1.7 && z < 44 && z > -20;
  const pond = Math.hypot(x - 34, z - 14) < 8;
  let c;
  if (h < 0.05 || pond) c = [0.28, 0.24, 0.16];
  else if (slope > 1.05) c = [0.46, 0.42, 0.36];
  else if (h > 5.2) c = [0.52, 0.50, 0.46];
  else if (h > 2.6) c = [0.48, 0.38, 0.26];
  else if (path) c = [0.50, 0.40, 0.26];
  else if (x > 12 && z < 22 && z > -8) c = [0.22, 0.40, 0.20];
  else c = [0.32, 0.48, 0.22];
  const e = 0.9;
  const dip = Math.max(0, (
    terrainHeight(x - e, z) + terrainHeight(x + e, z) + terrainHeight(x, z - e) + terrainHeight(x, z + e)
  ) / 4 - h);
  const ao = Math.max(0.58, 1 - dip * 0.55 - Math.min(slope, 1.3) * 0.12);
  return [(c[0] + speckle) * ao, (c[1] + speckle * 0.8) * ao, (c[2] + speckle * 0.45) * ao];
}

function buildTerrain(rift) {
  const n = 80;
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
  const maps = terrainTextures();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: maps.albedo,
    normalMap: maps.normal,
    roughnessMap: maps.rough,
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  }));
  mesh.receiveShadow = true;
  rift.add(mesh);

  const waterNormal = maps.normal.clone();
  waterNormal.repeat.set(3, 3);
  waterMat = new THREE.MeshStandardMaterial({
    color: 0x1e5c62,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.86,
    normalMap: waterNormal,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(6.4, 36), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(34, terrainHeight(34, 14) + 0.12, 14);
  water.receiveShadow = true;
  const mud = new THREE.Mesh(
    new THREE.CircleGeometry(8.2, 28),
    new THREE.MeshStandardMaterial({ color: 0x3a3428, roughness: 0.95, metalness: 0 }),
  );
  mud.rotation.x = -Math.PI / 2;
  mud.position.set(34, terrainHeight(34, 14) + 0.04, 14);
  mud.receiveShadow = true;
  rift.add(mud, water);
}

function treeGeometry() {
  const wood = [];
  const leaf = [];
  const trunk = new THREE.CylinderGeometry(0.09, 0.16, 2.4, 7);
  trunk.translate(0, 1.2, 0);
  wood.push(trunk);
  const branches = [
    [0.9, 1.55, 0.55, 0.9, 0.4],
    [0.55, 1.85, -0.7, 0.7, 1.6],
    [0.7, 2.05, 2.2, 0.85, 3.4],
    [0.45, 1.35, 3.6, 0.6, 5.1],
  ];
  for (const [len, y, yaw, tilt, spin] of branches) {
    const g = new THREE.CylinderGeometry(0.025, 0.045, len, 5);
    g.translate(0, len / 2, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, yaw, spin * 0.05)));
    g.translate(Math.sin(yaw) * 0.05, y, Math.cos(yaw) * 0.05);
    wood.push(g);
    const clump = new THREE.SphereGeometry(0.38 + len * 0.18, 8, 6);
    clump.translate(Math.sin(yaw) * (0.15 + len * 0.55), y + len * 0.75, Math.cos(yaw) * (0.15 + len * 0.55));
    leaf.push(clump);
  }
  const crown = new THREE.SphereGeometry(0.72, 9, 7);
  crown.translate(0, 2.35, 0);
  leaf.push(crown);
  return {
    wood: mergeGeometries(wood),
    leaf: mergeGeometries(leaf),
  };
}

function bushGeometry() {
  const parts = [];
  const spots = [[0, 0.28, 0, 0.32], [0.22, 0.2, 0.08, 0.22], [-0.18, 0.18, -0.06, 0.2], [0.05, 0.36, -0.12, 0.16]];
  for (const [x, y, z, r] of spots) {
    const g = new THREE.SphereGeometry(r, 7, 5);
    g.translate(x, y, z);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function buildScatter(rift) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.9, metalness: 0 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6a34, roughness: 0.82, metalness: 0 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3e7a3c, roughness: 0.8, metalness: 0 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6a645c, roughness: 0.94, metalness: 0.02 });
  const geos = treeGeometry();
  const n = TREES.length;
  const trunks = new THREE.InstancedMesh(geos.wood, trunkMat, n);
  const leaves = new THREE.InstancedMesh(geos.leaf, leafMat, n);
  trunks.castShadow = leaves.castShadow = true;
  trunks.receiveShadow = leaves.receiveShadow = true;
  trunks.userData.full = leaves.userData.full = n;
  const d = new THREE.Object3D();
  TREES.forEach((t, i) => {
    const y = terrainHeight(t.x, t.z);
    d.position.set(t.x, y, t.z);
    d.scale.set(t.s, t.s * (0.9 + (i % 4) * 0.06), t.s);
    d.rotation.set(0, t.rot, 0);
    d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix);
    leaves.setMatrixAt(i, d.matrix);
  });
  treeMeshes = [trunks, leaves];
  rift.add(trunks, leaves);

  const bush = new THREE.InstancedMesh(bushGeometry(), leafMat2, 46);
  bush.castShadow = true;
  bush.receiveShadow = true;
  const rand = rng(19);
  for (let i = 0; i < 46; i++) {
    const x = (rand() * 2 - 1) * 46;
    const z = (rand() * 2 - 1) * 44;
    if (Math.hypot(x, z) > 48 || Math.hypot(x, z - 42) < 7) {
      d.position.set(x, -20, z);
    } else {
      d.position.set(x, terrainHeight(x, z), z);
    }
    const s = 0.7 + rand() * 0.8;
    d.scale.set(s, s * 0.8, s);
    d.rotation.set(0, rand() * 6.28, 0);
    d.updateMatrix();
    bush.setMatrixAt(i, d.matrix);
  }
  rift.add(bush);

  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), rockMat, ROCKS.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  ROCKS.forEach((r, i) => {
    const y = terrainHeight(r.x, r.z);
    d.position.set(r.x, y + r.r * 0.28, r.z);
    d.scale.set(r.r * (0.85 + (i % 3) * 0.08), r.r * 0.62, r.r);
    d.rotation.set(i * 0.4, i, i * 0.2);
    d.updateMatrix();
    rocks.setMatrixAt(i, d.matrix);
  });
  rift.add(rocks);

  const bladeA = new THREE.PlaneGeometry(0.22, 0.62);
  bladeA.translate(0, 0.31, 0);
  const bladeB = bladeA.clone();
  bladeB.rotateY(Math.PI / 2);
  const blade = mergeGeometries([bladeA, bladeB]);
  const grassMap = canvasTex(64, (g, size) => {
    g.clearRect(0, 0, size, size);
    g.fillStyle = '#3c7a36';
    g.beginPath();
    g.moveTo(32, 2);
    g.quadraticCurveTo(48, 28, 40, 62);
    g.lineTo(24, 62);
    g.quadraticCurveTo(16, 28, 32, 2);
    g.fill();
    g.fillStyle = '#8fbf62';
    g.fillRect(30, 8, 3, 40);
  }, THREE.SRGBColorSpace);
  grassMap.repeat.set(1, 1);
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassMap,
    alphaTest: 0.4,
    roughness: 0.9,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const full = 1200;
  grassMesh = new THREE.InstancedMesh(blade, grassMat, full);
  grassMesh.userData.full = full;
  grassMesh.receiveShadow = true;
  const place = rng(3);
  let gi = 0;
  const push = (x, z, s, tilt) => {
    if (gi >= full) return;
    d.position.set(x, terrainHeight(x, z), z);
    d.scale.set(s, s, s);
    d.rotation.set(tilt, place() * 6.28, 0);
    d.updateMatrix();
    grassMesh.setMatrixAt(gi, d.matrix);
    gi += 1;
  };
  for (let i = 0; i < 800 && gi < full; i++) {
    const x = (place() * 2 - 1) * 46;
    const z = (place() * 2 - 1) * 44;
    if (Math.hypot(x, z) > 48) continue;
    if (terrainGradient(x, z).slope > 0.9) continue;
    if (terrainHeight(x, z) < 0.08 || terrainHeight(x, z) > 4.2) continue;
    if (Math.hypot(x - 34, z - 14) < 7) continue;
    push(x, z, 0.75 + place() * 0.7, (place() - 0.5) * 0.25);
  }
  for (const g of GRASS) {
    for (let k = 0; k < 80 && gi < full; k++) {
      const ang = place() * Math.PI * 2;
      const rad = place() * g.r;
      push(g.x + Math.cos(ang) * rad, g.z + Math.sin(ang) * rad, 1.15 + place() * 0.7, (place() - 0.5) * 0.2);
    }
  }
  grassMesh.count = gi;
  grassMesh.userData.full = gi;
  rift.add(grassMesh);

  const flowers = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.06, 6, 5),
    new THREE.MeshStandardMaterial({ color: 0xe7c56a, roughness: 0.6 }),
    80,
  );
  for (let i = 0; i < 80; i++) {
    const x = (place() * 2 - 1) * 40;
    const z = (place() * 2 - 1) * 36;
    d.position.set(x, terrainHeight(x, z) + 0.08, z);
    d.scale.setScalar(0.7 + place());
    d.rotation.set(0, 0, 0);
    d.updateMatrix();
    flowers.setMatrixAt(i, d.matrix);
  }
  rift.add(flowers);
}

function stdMat(color, roughness, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function ridgeTent(w, d, h, clothColor) {
  const g = new THREE.Group();
  const cloth = stdMat(clothColor, 0.82);
  cloth.side = THREE.DoubleSide;
  const wood = stdMat(0x4e3828, 0.86);
  const span = Math.hypot(w * 0.5, h);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(d, span), cloth);
  left.position.set(-w * 0.22, h * 0.48, 0);
  left.rotation.z = 0.62;
  const right = left.clone();
  right.position.x = w * 0.22;
  right.rotation.z = -0.62;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, h * 0.92), cloth);
  back.position.set(0, h * 0.42, -d * 0.48);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, d * 0.9), stdMat(0x6a5340, 0.9));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.02;
  const pole = (x) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, h * 1.15, 6), wood);
    p.position.set(x, h * 0.5, d * 0.42);
    p.rotation.z = x < 0 ? 0.35 : -0.35;
    p.castShadow = true;
    return p;
  };
  const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.55, 4, 8), stdMat(0x8a3a32, 0.7));
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0.05, 0.1, 0.05);
  for (const m of [left, right, back]) m.castShadow = true;
  g.add(left, right, back, floor, pole(-0.15), pole(0.15), roll);
  return g;
}

function buildCamp(rift) {
  const yAt = (x, z) => terrainHeight(x, z);
  const tent = ridgeTent(2.3, 2.6, 1.45, 0xc2b49a);
  tent.position.set(-4.6, yAt(-4.6, 36.6), 36.6);
  tent.rotation.y = 0.4;
  const wood = stdMat(0x5a4030, 0.84);
  const stone = stdMat(0x5c5852, 0.95);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 12), stone);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(2.4, yAt(2.4, 40.2) + 0.06, 40.2);
  const fire = new THREE.PointLight(0xff7a3a, 2.2, 9, 2);
  fire.position.set(2.4, yAt(2.4, 40.2) + 0.45, 40.2);
  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a2a }));
  coals.position.set(2.4, yAt(2.4, 40.2) + 0.12, 40.2);
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6), wood);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.4;
  log.position.set(1.3, yAt(1.3, 39.4) + 0.12, 39.4);
  const lanternPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.7, 6), wood);
  lanternPole.position.set(0.8, yAt(0.8, 44.2) + 0.85, 44.2);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc56a }));
  bulb.position.set(0.8, yAt(0.8, 44.2) + 1.75, 44.2);
  const lamp = new THREE.PointLight(0xffb45a, 0.9, 6, 2);
  lamp.position.copy(bulb.position);
  rift.add(tent, ring, fire, coals, log, lanternPole, bulb, lamp);
}

function house(x, z, yaw, w, d, wallH) {
  const g = new THREE.Group();
  const wall = stdMat(0x6b5138, 0.86);
  const roofMat = stdMat(0x6e3428, 0.78);
  const dark = stdMat(0x241c16, 0.7);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wall);
  body.position.y = wallH / 2;
  body.castShadow = body.receiveShadow = true;
  const span = Math.hypot(w * 0.55, 0.7);
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(span, 0.1, d + 0.4), roofMat);
    roof.position.set(side * w * 0.2, wallH + 0.28, 0);
    roof.rotation.z = side * -0.48;
    roof.castShadow = true;
    g.add(roof);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.95, 0.06), dark);
  door.position.set(0, 0.5, d / 2 + 0.02);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffc27a });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), winMat);
  win.position.set(w * 0.26, wallH * 0.62, d / 2 + 0.03);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, 0.08), dark);
  beam.position.set(0, wallH - 0.08, d / 2 + 0.02);
  g.add(body, door, win, beam);
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  return g;
}

function buildVillage(village) {
  const wood = stdMat(0x6a4e34, 0.84);
  const dark = stdMat(0x2a221c, 0.75);
  const cloth = stdMat(0x8d4e3c, 0.8);
  cloth.side = THREE.DoubleSide;
  const paper = stdMat(0xe6d7b8, 0.7);
  const stone = stdMat(0x5c5854, 0.92);
  const iron = stdMat(0x3a3e44, 0.35, 0.75);
  const earth = new THREE.Mesh(new THREE.CircleGeometry(8.6, 28), stdMat(0x4a3a28, 0.95));
  earth.rotation.x = -Math.PI / 2;
  earth.position.y = 0.01;
  earth.receiveShadow = true;
  const planks = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.08, 16), wood);
  planks.position.y = 0.08;
  planks.receiveShadow = true;

  const forge = new THREE.Group();
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 1.15), stone);
  hearth.position.y = 0.35;
  hearth.castShadow = true;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.05), dark);
  hood.position.y = 1.15;
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.5, 7), dark);
  chimney.position.set(-0.45, 1.9, -0.1);
  chimney.castShadow = true;
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.08), new THREE.MeshBasicMaterial({ color: 0xff6a32 }));
  mouth.position.set(0, 0.55, 0.58);
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.18), iron);
  anvil.position.set(0.95, 0.45, 0.55);
  const anvilStand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.4, 6), dark);
  anvilStand.position.set(0.95, 0.2, 0.55);
  const glow = new THREE.PointLight(0xff6a32, 3.2, 9, 2);
  glow.position.set(0, 0.8, 0.3);
  forge.add(hearth, hood, chimney, mouth, anvil, anvilStand, glow);
  forge.position.set(-5.1, 0, 1.5);
  forge.rotation.y = 0.55;

  const stall = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 0.7), wood);
  counter.position.y = 0.45;
  counter.castShadow = true;
  const awningL = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), cloth);
  awningL.position.set(-0.4, 1.35, 0.15);
  awningL.rotation.z = 0.4;
  awningL.rotation.x = 0.15;
  const awningR = awningL.clone();
  awningR.position.x = 0.4;
  awningR.rotation.z = -0.4;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.2, 8), dark);
  pot.position.set(-0.4, 0.95, 0);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), wood);
  crate.position.set(0.55, 0.16, 0.55);
  stall.add(counter, awningL, awningR, pot, crate);
  stall.position.set(5.15, 0, -1.35);
  stall.rotation.y = -0.4;

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.08), paper);
  board.position.set(0.2, 1.35, -3.35);
  board.castShadow = true;
  const boardPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.3, 6), dark);
  boardPost.position.set(0.2, 0.65, -3.35);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.42), cloth);
  banner.position.set(0.2, 2.25, -3.35);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.5), dark);
  chest.position.set(-1.4, 0.32, 2.3);
  chest.castShadow = true;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.54), wood);
  lid.position.set(-1.4, 0.56, 2.25);
  lid.rotation.x = -0.4;

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 8), wood);
  barrel.position.set(4.2, 0.24, 1.6);
  barrel.castShadow = true;
  const barrel2 = barrel.clone();
  barrel2.position.set(4.55, 0.24, 1.95);

  const lantern = (x, z) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.8, 6), dark);
    pole.position.y = 0.9;
    pole.castShadow = true;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc56a }));
    bulb.position.y = 1.85;
    const light = new THREE.PointLight(0xffb45a, 1.1, 7, 2);
    light.position.y = 1.85;
    g.add(pole, bulb, light);
    g.position.set(x, 0, z);
    return g;
  };

  const lean = ridgeTent(1.6, 1.8, 1.15, 0xb7a48c);
  lean.position.set(-4.4, 0, -2.6);
  lean.rotation.y = 1.1;
  lean.scale.setScalar(0.85);

  village.add(
    earth, planks,
    house(-1.2, -5.3, 0.15, 3.4, 2.6, 2.15),
    house(4.4, 3.1, -0.7, 2.8, 2.4, 2.0),
    house(-5.6, -0.8, 0.9, 2.4, 2.2, 1.9),
    forge, stall, board, boardPost, banner, chest, lid, barrel, barrel2, lean,
    lantern(-3.4, 3.2), lantern(2.6, -2.2), lantern(-6.2, 2.4), lantern(6.4, 0.4),
  );
}
