const CACHE="max-gym-cache-v6";
const CACHE_PREFIX="max-gym-cache-";
const FILES=["./","./index.html","./app-logic.js","./manifest.json","./icon.svg"];
const APP_SHELL=new URL("./index.html",self.registration.scope).href;

self.addEventListener("install",event=>{
 event.waitUntil(
  caches.open(CACHE)
   .then(cache=>cache.addAll(FILES))
   .then(()=>self.skipWaiting())
 );
});

self.addEventListener("activate",event=>{
 event.waitUntil(
  caches.keys()
   .then(keys=>Promise.all(
    keys
     .filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE)
     .map(key=>caches.delete(key))
   ))
   .then(()=>self.clients.claim())
 );
});

self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;

 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;

 const isAppPage=request.mode==="navigate"||url.pathname.endsWith("/index.html");
 if(isAppPage){
  event.respondWith((async()=>{
   try{
    const response=await fetch(request);
    if(response.ok){
     const cache=await caches.open(CACHE);
     await cache.put(APP_SHELL,response.clone());
    }
    return response;
   }catch(error){
    const cache=await caches.open(CACHE);
    const fallback=await cache.match(APP_SHELL);
    if(fallback)return fallback;
    throw error;
   }
  })());
  return;
 }

 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const cached=await cache.match(request);
  if(cached)return cached;

  const response=await fetch(request);
  if(response.ok&&response.type!=="opaque"){
   await cache.put(request,response.clone());
  }
  return response;
 })());
});
