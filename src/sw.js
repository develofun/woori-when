// 앱 파일은 설치할 때, 장소 파일은 한 번 본 동네만 보관한다. 지도 타일과 Firebase 요청은 건드리지 않는다.
const APP = 'moilnal-app-__VERSION__'
const PLACES = 'moilnal-places'
const FILES = __FILES__
self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('moilnal-app-') && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})
async function page(request) {
  // 새 버전을 먼저 찾고, 느리거나 오프라인이면 보관한 화면을 연다.
  try {
    const response = await Promise.race([fetch(request), new Promise((_, fail) => setTimeout(fail, 4000))])
    if (response.ok) return response
  } catch { /* 아래에서 보관본 사용 */ }
  return (await caches.match('./', { cacheName: APP, ignoreVary: true })) ?? fetch(request)
}
async function place(request) {
  const cache = await caches.open(PLACES)
  const saved = await cache.match(request, { ignoreVary: true })
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok) {
    // 자료 기준일이 바뀌면 예전 파일을 지운다.
    const version = new URL(request.url).search
    for (const key of await cache.keys()) if (new URL(key.url).search !== version) await cache.delete(key)
    await cache.put(request, response.clone())
  }
  return response
}
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  if (request.mode === 'navigate') { if (!url.pathname.endsWith('.html')) event.respondWith(page(request)) }
  else if (url.pathname.includes('/data/places/') && url.search) event.respondWith(place(request))
  else event.respondWith(caches.match(request, { cacheName: APP, ignoreVary: true }).then(saved => saved ?? fetch(request)))
})
