// 코스닥 상장 심사 사례 - 오프라인 캐시 (주소: ./review/)
const VERSION = 'ksr-2026-12-31-duet3';
const FONTS = 'ksr-fonts';
const FONT = './fonts/PretendardVariable.woff2'; // 2MB라 버전이 바뀌어도 다시 받지 않게 따로 보관
const CORE = ['./', './index.html', './duet.css?v=2026-12-31-duet3', './duet.js?v=2026-12-31-duet3', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE))
    .then(() => caches.open(FONTS)).then(c => c.match(FONT).then(hit => hit || c.add(FONT).catch(() => {}))).then(() => self.skipWaiting()));
});
// 같은 도메인의 다른 앱(딜북 등) 캐시는 건드리지 않음: 자기 접두어(ksr-) 캐시만 정리
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ksr-') && k !== VERSION && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.endsWith('.woff2')) {
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return res; })
      .catch(() => caches.open(VERSION).then(c => c.match('./index.html'))));
    return;
  }
  e.respondWith(caches.open(VERSION).then(c => c.match(req)).then(hit => hit || fetch(req)));
});
