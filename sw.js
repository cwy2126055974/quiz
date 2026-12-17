// 刷题 · Service Worker
// 策略：页面「网络优先（3 秒超时）→ 离线回退缓存」，保证更新能及时生效、断网也能打开。
// 每次发布新版本时，把 CACHE 里的版本改掉即可（不改也能更新，因为页面走网络优先）。
const CACHE = 'quiz-app-2026-12-17d';
const NET_TIMEOUT = 3000;

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(['./', './index.html']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const accept = e.request.headers.get('accept') || '';
  const isPage = e.request.mode === 'navigate' || accept.indexOf('text/html') >= 0;

  if (isPage) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = (await cache.match(e.request)) || (await cache.match('./index.html'));
      const net = fetch(e.request).then(res => {
        if (res && res.ok) cache.put(e.request, res.clone()).catch(() => {});
        return res;
      });
      try {
        const res = await withTimeout(net, NET_TIMEOUT);
        if (res && res.ok) return res;
        return cached || res;
      } catch (err) {
        // 超时或断网：先用缓存，后台请求仍会把新版本写进缓存
        return cached || new Response('离线且暂无缓存', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  e.respondWith(
    caches.match(e.request).then(hit => {
      if (hit) return hit;
      return fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      });
    })
  );
});
