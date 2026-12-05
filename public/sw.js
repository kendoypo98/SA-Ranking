// Keeps the evaluator page itself available when the signal drops (so a reload offline still opens the app).
// It touches nothing else: Supabase requests (other origins) and every non-GET request pass straight through,
// and no login token, score or API response is ever stored here. Only the page shell and its hashed files.
//
//  * /evaluator(.html): network first (always the newest version when online), the saved copy when offline.
//  * /assets/*: file names contain a content hash, so a saved copy is always the right one: cache first.
const CACHE = 'sa-shell-v1'
const PAGE = '/evaluator.html'

// On install, save the page and the files it names. (The first visit loaded them before this worker existed.)
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE)
        const res = await fetch(PAGE, { cache: 'reload' })
        if (!res.ok) return
        const html = await res.clone().text()
        await cache.put(PAGE, res)
        const files = [...new Set([...html.matchAll(/\/assets\/[^"')\s]+/g)].map((m) => m[0]))]
        await Promise.all(files.map((f) => cache.add(f).catch(() => {})))
      } catch { /* offline right now: the page is saved on the next visit instead */ }
    })().then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

// Hashed files from old deploys pile up; when there are too many, drop the oldest saved ones (never the page).
async function trim(cache) {
  const keys = await cache.keys()
  const assets = keys.filter((r) => new URL(r.url).pathname.startsWith('/assets/'))
  for (const r of assets.slice(0, Math.max(0, assets.length - 60))) await cache.delete(r)
}

async function page(request) {
  const cache = await caches.open(CACHE)
  try {
    const res = await Promise.race([fetch(request), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 6000))])
    if (res.ok && res.type === 'basic') {
      cache.put(PAGE, res.clone()).then(() => trim(cache))
    }
    return res
  } catch {
    return (await cache.match(PAGE)) || Response.error()
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok && res.type === 'basic') cache.put(request, res.clone())
  return res
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && (url.pathname === '/evaluator' || url.pathname === PAGE)) {
    event.respondWith(page(request))
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(asset(request))
  }
})
