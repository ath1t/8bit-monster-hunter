const ORIGIN = "https://raw.githubusercontent.com/ath1t/MHW/main";

const TYPES = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  map: "application/json; charset=utf-8",
  webmanifest: "application/manifest+json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  bin: "application/octet-stream",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  wasm: "application/wasm",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
};

export function mimeFor(pathname) {
  const name = pathname.split("/").pop() || "";
  const dot = name.lastIndexOf(".");
  if (dot < 0) return null;
  return TYPES[name.slice(dot + 1).toLowerCase()] || null;
}

function securityHeaders(headers) {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
}

export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      const h = new Headers({ Allow: "GET, HEAD" });
      securityHeaders(h);
      return new Response("Method not allowed", { status: 405, headers: h });
    }
    const url = new URL(request.url);
    let path = url.pathname;
    if (path === "" || path === "/") path = "/index.html";
    else if (path.endsWith("/")) path += "index.html";

    let decoded;
    try { decoded = decodeURIComponent(path); } catch { decoded = path; }
    if (decoded.includes("..") || decoded.includes("\\") || decoded.includes("\0") || decoded.startsWith("/.git")) {
      const h = new Headers({ "Content-Type": "text/plain; charset=utf-8" });
      securityHeaders(h);
      return new Response("Not found", { status: 404, headers: h });
    }

    const upstream = await fetch(ORIGIN + path, { cf: { cacheTtl: 300, cacheEverything: true } });
    const headers = new Headers();
    securityHeaders(headers);

    if (!upstream.ok) {
      headers.set("Content-Type", "text/plain; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response("Not found", { status: upstream.status === 404 ? 404 : 502, headers });
    }

    const type = mimeFor(decoded) || upstream.headers.get("Content-Type") || "application/octet-stream";
    headers.set("Content-Type", type);
    // The app shell and the service worker must revalidate so a new hunt
    // reaches phones without waiting out the asset cache. Everything else
    // can sit for a few minutes; the service worker versions its own cache.
    const fresh = decoded === "/sw.js" || decoded === "/index.html" || decoded.endsWith(".webmanifest");
    headers.set("Cache-Control", fresh ? "no-cache" : "public, max-age=300");
    const etag = upstream.headers.get("ETag");
    if (etag) headers.set("ETag", etag);
    const lm = upstream.headers.get("Last-Modified");
    if (lm) headers.set("Last-Modified", lm);

    return new Response(request.method === "HEAD" ? null : upstream.body, { status: 200, headers });
  },
};
