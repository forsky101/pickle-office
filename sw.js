/* 피클 합동 비서실 서비스 워커
 * - 같은 출처(정적 파일)만 다룬다. Firebase 등 외부 요청/API는 절대 가로채지도 캐시하지도 않는다.
 * - HTML·정적 파일 모두 네트워크 우선(network-first)으로 받아 최신 내용이 바로 뜨게 하고,
 *   오프라인일 때만 캐시로 폴백한다.
 */
const CACHE_NAME = 'pickle-office-shell-v3';
const SCOPE_URL = self.registration.scope;
const SHELL_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './avatars/jinyoung.png',
  './avatars/gpt.png',
  './avatars/gemini.png',
  './avatars/claude.png',
  './avatars/taenggu.png',
  './avatars/muse.png',
  './avatars/bird.png'
].map((p) => new URL(p, SCOPE_URL).href);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // GET이 아닌 요청(POST/PATCH 등)은 그대로 통과시킨다.
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // http(s)가 아닌 요청은 그대로 통과.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Firebase Realtime Database 등 외부 출처 요청은 가로채지도 캐시하지도 않는다.
  if (url.origin !== self.location.origin) return;

  // 이 서비스 워커의 범위 밖(같은 출처라도) 요청은 그대로 통과.
  if (!url.href.startsWith(SCOPE_URL)) return;

  // HTML 문서 내비게이션: 네트워크 우선, 실패 시 캐시된 index.html로 폴백.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(new URL('./index.html', SCOPE_URL).href, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(new URL('./index.html', SCOPE_URL).href)
            .then((cached) => cached || caches.match(new URL('./', SCOPE_URL).href))
            .then((cached) => cached || Response.error())
        )
    );
    return;
  }

  // 같은 출처 정적 파일: 네트워크 우선, 실패 시 캐시 폴백.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || Response.error()))
  );
});
