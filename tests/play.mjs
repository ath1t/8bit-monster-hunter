// Headless play check. Serves the static hunt, starts a quest, drives it,
// and writes screenshots. Run from the repo root:
//   NODE_PATH=/tmp/pw/node_modules node tests/play.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const playwrightMod = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const { chromium } = playwrightMod.chromium ? playwrightMod : playwrightMod.default;

const ROOT = new URL('..', import.meta.url).pathname;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.glb': 'model/gltf-binary', '.webp': 'image/webp',
};
const OUT = '/opt/cursor/artifacts';

function serve() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      let path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (path === '/') path = '/index.html';
      const file = normalize(join(ROOT, path));
      if (!file.startsWith(ROOT)) { res.writeHead(404); res.end(); return; }
      try {
        const buf = await readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(buf);
      } catch {
        res.writeHead(404); res.end('missing');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const errors = [];
const server = await serve();
const port = server.address().port;
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push('console: ' + msg.text());
});

await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__MHW && window.__MHW.ready, null, { timeout: 30000 });
await page.screenshot({ path: `${OUT}/title.png` });

await page.click('#btn-quests');
await page.click('#quests-close');
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/village.png` });

await page.click('#btn-scrolls');
await page.locator('#quest-cards button').first().click();
await page.waitForFunction(() => window.__MHW.mode === 'hunt');
await page.keyboard.down('KeyW');
await page.waitForTimeout(900);
await page.keyboard.up('KeyW');
await page.screenshot({ path: `${OUT}/hunt.png` });

// Drive the hunter for ~30s: run toward the meadow and swing.
await page.keyboard.down('KeyW');
const start = Date.now();
while (Date.now() - start < 30000) {
  await page.keyboard.press('KeyJ');
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(400);
}
await page.keyboard.up('KeyW');
const mid = await page.evaluate(() => window.__MHW.status());

await page.evaluate(() => {
  window.__MHW.open('pause');
  window.__MHW.frame('hunter');
  document.getElementById('panel-pause').hidden = true;
  document.getElementById('hud').hidden = true;
  document.getElementById('touch').hidden = true;
});
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/close-hunter.png` });

await page.evaluate(() => {
  window.__MHW.near();
  window.__MHW.frame('monster');
});
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/close-monster.png` });

const fps = await page.evaluate(() => new Promise((resolve) => {
  let n = 0;
  const t0 = performance.now();
  function tick(now) {
    n += 1;
    if (now - t0 < 2000) requestAnimationFrame(tick);
    else resolve(Math.round((n * 1000) / (now - t0)));
  }
  requestAnimationFrame(tick);
}));

await page.evaluate(() => {
  window.__MHW.frame(null);
  window.__MHW.open('hunt');
});
await page.evaluate(() => window.__MHW.ride());
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/ride.png` });

await page.evaluate(() => { window.__MHW.slay(); window.__MHW.finish(); });
await page.waitForFunction(() => window.__MHW.mode === 'reward', null, { timeout: 5000 });
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/reward.png` });

const sw = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return { supported: false };
  const reg = await navigator.serviceWorker.getRegistration();
  return { supported: true, scope: reg?.scope || null, active: !!reg?.active || !!navigator.serviceWorker.controller };
});

await browser.close();
server.close();

const report = { errors, mid, sw, port, fps, note: 'fps is headless SwiftShader, not a phone' };
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exitCode = 1;
if (!sw.supported || !sw.scope) {
  console.error('service worker did not register');
  process.exitCode = 1;
}
