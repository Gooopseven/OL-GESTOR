/* OL GESTOR V2 PILOTO — evita reutilizar a versão anterior em cache.
   Não oferece experiência offline: consulta a rede para obter a versão atual.
*/
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>['gestor-ia-v11','gestor-ia-v10','gestor-ia-v1','ol-gestor-v2-pilot'].includes(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request));
});
