// Increment on release. Cache only the app shell inside this project's directory.
const prefix = 'recall:' + self.registration.scope + ':'
const version = prefix + '1.1.0'
const files = [
  'index.html','style.css','main.js','ui.js','icons.js','editors.js','settings.js',
  'seed.js','store.js','review.css','review.js','stats.css','stats.js',
  'manifest.webmanifest','logo.svg','flame.svg','calendar.svg','study.webp','night.webp',
  'icon-180.png','icon-192.png','icon-512.png',
  'import.css','import.js','format.js','batches.js'
].map(file => new URL(file,self.registration.scope).href)

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(files.map(url=>new Request(url,{cache:'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name.startsWith(prefix) && name!==version) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const url=new URL(event.request.url)
  if(event.request.method!=='GET') return
  url.search=''
  const key=url.href===self.registration.scope ? files[0] : url.href
  if(!files.includes(key)) return
  event.respondWith(caches.open(version).then(async cache=>{
    const entry=await cache.match(key)
    return entry || fetch(event.request)
  }))
})

// Verify the full cache, including images for both themes, when the user checks offline readiness.
self.addEventListener('message',event=>{
  if(event.data!=='check-cache' || !event.ports[0]) return
  event.waitUntil((async()=>{
    try {
      const cache=await caches.open(version)
      const keys=new Set((await cache.keys()).map(r=>r.url))
      const missing=files.filter(url=>!keys.has(url))
      if(missing.length) await cache.addAll(missing)
      event.ports[0].postMessage(true)
    } catch {
      event.ports[0].postMessage(false)
    }
  })())
})
