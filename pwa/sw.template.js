// 漢食のサービスワーカー（ビルドのときに pwa/plugin.mjs が dist/sw.js に書き出す）
// ・はじめて開いたときに アプリの画面と絵をぜんぶ端末に入れておく（2回目からは電波がなくても遊べる）
// ・画面（index.html）は いつも最新をとりにいき とれないときだけ端末のものを使う
// ・LP（lp/）にはさわらない
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `kanshoku-${VERSION}`;
const RUNTIME = 'kanshoku-runtime';
// 文字（Google Fonts）と カメラの文字読み取りのデータ（jsdelivr）は 一度使ったら端末に残す
const OUTSIDE = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kanshoku-') && k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function fromNetworkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put('./index.html', res.clone());
    return res;
  } catch {
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  }
}

async function fromCacheFirst(request, store) {
  const hit = await caches.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) (await caches.open(store)).put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scope = self.registration.scope;

  if (url.origin === self.location.origin) {
    if (!url.href.startsWith(scope)) return;
    if (url.href.startsWith(new URL('lp/', scope).href)) return;
    if (request.mode === 'navigate') {
      event.respondWith(fromNetworkFirst(request));
      return;
    }
    event.respondWith(fromCacheFirst(request, RUNTIME));
    return;
  }

  if (OUTSIDE.includes(url.hostname)) {
    event.respondWith(fromCacheFirst(request, RUNTIME));
  }
});
