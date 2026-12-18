/*
 * MyCouncil service worker.
 *
 * Keeps the app usable offline and when signal is poor. It only caches
 * MyCouncil's own static files (the app shell, council data and roadworks
 * tiles). It never touches requests to other sites (postcode lookup,
 * routing, maps), and it never stores anything the user typed: saved
 * journeys, bin details and drafts stay in the browser's localStorage.
 */
const VERSION = 'v1'
const SHELL_CACHE = `mycouncil-shell-${VERSION}`
const DATA_CACHE = `mycouncil-data-${VERSION}`
const MAX_DATA_ENTRIES = 400

const scopeUrl = new URL(self.registration.scope)
const INDEX_URL = new URL('./', scopeUrl).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.add(INDEX_URL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('mycouncil-') && key !== SHELL_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== scopeUrl.origin || !url.pathname.startsWith(scopeUrl.pathname)) return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, INDEX_URL))
    return
  }

  const path = url.pathname.slice(scopeUrl.pathname.length)
  if (path === 'data/roadworks/manifest.json') {
    // The manifest says how fresh the roadworks are, so prefer the network.
    event.respondWith(networkFirst(request, DATA_CACHE))
    return
  }
  if (path.startsWith('data/')) {
    event.respondWith(staleWhileRevalidate(request, DATA_CACHE, true))
    return
  }
  if (path.startsWith('assets/')) {
    // Vite fingerprints these file names, so a cached copy never goes stale.
    event.respondWith(cacheFirst(request, SHELL_CACHE))
    return
  }
  event.respondWith(staleWhileRevalidate(request, SHELL_CACHE, false))
})

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName)
  try {
    const response = await fetch(request)
    if (response.ok) await cache.put(fallbackUrl ?? request, response.clone())
    return response
  } catch (error) {
    const cached = await cache.match(fallbackUrl ?? request, { ignoreSearch: !fallbackUrl })
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

async function staleWhileRevalidate(request, cacheName, trim) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone())
        if (trim) await trimCache(cache)
      }
      return response
    })
  if (cached) {
    refresh.catch(() => undefined)
    return cached
  }
  return refresh
}

async function trimCache(cache) {
  const keys = await cache.keys()
  const excess = keys.length - MAX_DATA_ENTRIES
  for (let index = 0; index < excess; index += 1) await cache.delete(keys[index])
}
