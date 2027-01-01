/* 3.2.1: one self-contained app document prevents mixed cached asset versions. */
const CACHE='bankroll-pwa-v3-2-1';
const INDEX=new URL('./index.html',self.location.href).href;
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.add(new Request(INDEX,{cache:'reload'}));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('bankroll-pwa-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   try{
    const response=await fetch(request,{cache:'reload'});
    if(response.ok){const cache=await caches.open(CACHE);await cache.put(INDEX,response.clone());}
    return response;
   }catch(error){const cached=await caches.match(INDEX);if(cached)return cached;throw error;}
  })());
  return;
 }
 event.respondWith((async()=>{
  try{
   const response=await fetch(request);
   if(response.ok){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}
   return response;
  }catch(error){const cached=await caches.match(request);if(cached)return cached;throw error;}
 })());
});
