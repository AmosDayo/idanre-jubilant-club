/* Cache only a fixed public static guide. Never cache authenticated pages, API data or mutations. */
const CACHE="ijc-public-guide-v1",GUIDE="/ijc-public-guide.html";
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.add(new Request(GUIDE,{credentials:"omit",cache:"reload"}))).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("ijc-public-guide-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{const r=event.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin||u.pathname!==GUIDE||u.search)return;event.respondWith(caches.open(CACHE).then(async cache=>{const response=await cache.match(GUIDE);return response||fetch(r);}));});
