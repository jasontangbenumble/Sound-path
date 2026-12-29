/* ============================================================
   声途 Sound Path — Service Worker
   网络优先 + 失败回退缓存的离线支持
   v7: 双展厅资源和手势模型使用原生 HTTP 缓存
   ============================================================ */

const CACHE = 'sound-path-v7';
const CORE = [
  '/',
  '/manifest.webmanifest',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 页面导航（含 /gallery）：永远优先走网络，断网回退首页壳体
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/')));
    return;
  }

  // 3D 展厅大体积 2K PBR 与 HDRI 资产走浏览器原生 HTTP 缓存，不写入轻量 SW 缓存避免移动端配额溢出
  if (url.pathname.startsWith('/gallery-assets/') || url.pathname.startsWith('/mediapipe/')) {
    return;
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || caches.match('/'))
      )
  );
});
