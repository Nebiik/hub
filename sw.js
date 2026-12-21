const C="hub-v1";
const SHELL=["./","index.html","nakup.html","ukoly.html","kalendar.html","serialy.html","finance.html","krizovka.html","style.css","common.js","lib.js","fin.js","names.js","krizovky.js","version.js","icon-192.png","manifest.webmanifest"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))))});
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
// Soubory HUBu: nejdřív síť (aby byla vždy nejnovější verze), při slabém signálu nebo offline poslední uložená kopie.
// Knihovny Firebase mají pevnou verzi v adrese, takže se berou z uložené kopie.
async function own(r){
  const net=fetch(r).then(n=>{if(n.ok){const k=n.clone();caches.open(C).then(c=>c.put(r,k))}return n});
  try{return await Promise.race([net,new Promise((_,j)=>setTimeout(j,4000))])}
  catch(z){const h=await caches.match(r,{ignoreSearch:true});return h||net}
}
async function sdk(r){
  const c=await caches.open(C),h=await c.match(r);if(h)return h;
  const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n;
}
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);
if(u.origin===location.origin)e.respondWith(own(r));
else if(u.hostname==="www.gstatic.com"&&u.pathname.startsWith("/firebasejs/"))e.respondWith(sdk(r))});
self.addEventListener("push",e=>{let p={};try{p=e.data.json()}catch(z){}const n=p.notification||{},d=p.data||{};
e.waitUntil(self.registration.showNotification(n.title||d.title||"HUB",{body:n.body||d.body||"",icon:"icon-192.png",badge:"icon-192.png",data:{url:d.url||"index.html"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const u=new URL(e.notification.data.url,self.registration.scope).href;
e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{for(const c of l){if(c.url.startsWith(self.registration.scope)){if(c.navigate)c.navigate(u);return c.focus()}}return clients.openWindow(u)}))});
