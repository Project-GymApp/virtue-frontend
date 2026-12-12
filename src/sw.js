// Virtue's service worker (research R-815). The build fills in the version and the list of the client's
// own files. Only those are kept; an answer of a service is never stored, so signing out leaves nothing.

const VERSION = '__VERSION__'
const PRECACHE = [] // __PRECACHE__
const CACHE = `virtue-${VERSION}`
const SERVICE_CALL = /^\/[a-z]+\/api\//

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)))
})

// A new version waits until the person accepts it: the page posts 'activate'.
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || SERVICE_CALL.test(url.pathname)) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')))
    return
  }
  if (PRECACHE.includes(url.pathname)) event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)))
})
