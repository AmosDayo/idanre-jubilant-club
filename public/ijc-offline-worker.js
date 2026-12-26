/* Cache only a fixed public static guide. Never cache authenticated pages, API data or mutations. */
const CACHE="ijc-public-guide-v1",GUIDE="/ijc-public-guide.html";
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.add(new Request(GUIDE,{credentials:"omit",cache:"reload"}))).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("ijc-public-guide-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{const r=event.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin||u.pathname!==GUIDE||u.search)return;event.respondWith(caches.open(CACHE).then(async cache=>{const response=await cache.match(GUIDE);return response||fetch(r);}));});

// Never display or persist incoming private content. The portal verifies the session on navigation.
self.addEventListener("push",event=>{event.waitUntil(self.registration.showNotification("Jubilant Club",{body:"You have new club updates. Open the secure portal to view them.",tag:"club-notice"}));});
self.addEventListener("notificationclick",event=>{event.notification.close();const url=new URL("/dashboard/notifications",self.location.origin).href;event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async clients=>{const match=clients.find(c=>c.url===url);if(match){await match.focus();return;}await self.clients.openWindow(url);}));});
