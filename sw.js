// Shadebloom Hollow — offline shell. Bump CACHE when assets change.
const CACHE = 'mhw-shadebloom-v1';
const PRECACHE = ["/assets/icons/icon-192.png", "/assets/icons/icon-512.png", "/assets/icons/icon-maskable-512.png", "/assets/models/bramble.glb", "/assets/models/embercrest.glb", "/assets/models/hunter.glb", "/assets/models/npc_clerk.glb", "/assets/models/npc_smith.glb", "/assets/models/pebblit.glb", "/assets/models/silkreaver.glb", "/assets/models/soot.glb", "/assets/models/stormspine.glb", "/assets/models/tuskbane.glb", "/assets/models/wispwyrm.glb", "/assets/ui/icon_armor.png", "/assets/ui/icon_cleaver.png", "/assets/ui/icon_draught.png", "/assets/ui/icon_embercrest.png", "/assets/ui/icon_fangs.png", "/assets/ui/icon_herb.png", "/assets/ui/icon_longblade.png", "/assets/ui/icon_ration.png", "/assets/ui/icon_shard.png", "/assets/ui/icon_silkreaver.png", "/assets/ui/icon_stormspine.png", "/assets/ui/icon_strong.png", "/assets/ui/icon_tranq.png", "/assets/ui/icon_trap.png", "/assets/ui/icon_tuskbane.png", "/assets/ui/icon_whetstone.png", "/assets/ui/portrait_bramble.png", "/assets/ui/portrait_clerk.png", "/assets/ui/portrait_hunter.png", "/assets/ui/portrait_smith.png", "/assets/ui/portrait_soot.png", "/assets/ui/splash.png", "/index.html", "/js/audio.js", "/js/hunt.js", "/js/logic.js", "/js/main.js", "/js/render.js", "/manifest.webmanifest", "/vendor/addons/loaders/GLTFLoader.js", "/vendor/addons/utils/BufferGeometryUtils.js", "/vendor/addons/utils/SkeletonUtils.js", "/vendor/three.module.js"];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('/index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('/index.html')) || new Response('Offline — open MHW once online so the hamlet can be kept.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const fresh = await fetch(req);
      if (fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, fresh.clone());
      }
      return fresh;
    } catch {
      return new Response('', { status: 504 });
    }
  })());
});
