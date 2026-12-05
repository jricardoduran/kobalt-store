'use strict';
// Entrada semántica 0.3: renovar el iniciador persistido al instalar esta versión.
// Adaptación física al navegador. No conoce topología, materiales comerciales ni actualizaciones.
const scope=new URL(self.registration.scope),entry=new URL('index.html',scope);
function db(){return new Promise((ok,no)=>{const r=indexedDB.open('kobalt-entrada:'+scope.pathname,1);r.onupgradeneeded=()=>r.result.createObjectStore('entrada');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function op(mode,fn){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('entrada',mode),r=fn(t.objectStore('entrada'));t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=t.onerror=()=>{d.close();no(t.error)}})}
self.addEventListener('install',e=>e.waitUntil((async()=>{const r=await fetch(entry,{cache:'no-store'});if(!r.ok)throw Error('Iniciador ausente');const b=await r.arrayBuffer();await op('readwrite',s=>s.put(b,'html'));if(!(await op('readonly',s=>s.get('html'))))throw Error('Iniciador no persistido');await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.mode!=='navigate'||u.origin!==scope.origin||![scope.pathname,entry.pathname].includes(u.pathname))return;e.respondWith((async()=>{const b=await op('readonly',s=>s.get('html'));return b?new Response(b,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Kipu-Entrada':'local'}}):new Response('Entrada local ausente',{status:503})})())});
