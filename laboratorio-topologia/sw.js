'use strict';
importScripts('almacen.js');
const scope=new URL(self.registration.scope);
const seeds=['index.html','arranque.js','sincronizar.js','almacen.js'];
const type=p=>({html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8'}[p.split('.').pop()]||'application/octet-stream');
self.addEventListener('install',e=>e.waitUntil((async()=>{for(const p of seeds){const r=await fetch(new URL(p,scope),{cache:'no-store'});if(!r.ok)throw Error('Semilla ausente '+p);await Localidad.put('semilla',p,await r.arrayBuffer());}await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;const p=u.pathname.slice(scope.pathname.length);
 if(p===''||seeds.includes(p)){e.respondWith((async()=>{const name=p||'index.html',b=await Localidad.get('semilla',name);return b?new Response(b,{headers:{'Content-Type':type(name),'Cache-Control':'no-store','X-Kipu-Local':'indexeddb'}}):new Response('Semilla no disponible',{status:503})})());return}
 if(p.startsWith('app/')){e.respondWith((async()=>{const [,id,...parts]=p.split('/'),name=parts.join('/')||'index.html',v=await Localidad.get('version',id),h=v?.files?.[name],b=h&&await Localidad.get('material',h);return b?new Response(b,{headers:{'Content-Type':type(name),'Cache-Control':'no-store','X-Kipu-Local':'indexeddb'}}):new Response('Material no reconocido',{status:404})})())}
});
