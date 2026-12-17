/* 四级背词台 · Service Worker
 *
 * 目标：加到主屏后能当 App 用，断网也能打开（已看过的词库照样能背）。
 * 策略：
 *   1. 页面三件套（index.html / styles.css / app.js）——先联网拿新的，拿不到再用缓存；
 *   2. 词库 JSON（data/*.json）与 xlsx.js —— 先用缓存（这堆文件十几 MB，没必要每次重下），后台顺手更新；
 *   3. 跨域请求（DeepSeek、免费翻译）一律不管，直接放行。
 *
 * 改动前端代码后想让所有设备立刻更新，把下面的 CACHE 版本号 +1 即可。
 */
const CACHE = 'cet4-v117-01';

const SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isBigAsset = (url) =>
  url.pathname.includes('/data/') || url.pathname.endsWith('/xlsx.js');

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 跨域交给浏览器

  // 词库 / 导出库：先缓存
  if (isBigAsset(url)) {
    event.respondWith(
      caches.match(req).then((hit) => {
        const fetching = fetch(req)
          .then((res) => {
            if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
            return res;
          })
          .catch(() => hit);
        return hit || fetching;
      })
    );
    return;
  }

  // 页面三件套：先联网
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || caches.match('index.html'))
      )
  );
});
