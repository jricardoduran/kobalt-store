'use strict';
// Entrada universal 0.2. Cambio de versión activa la adquisición de la nueva semilla al instalar.
const entry=new URL('/index.html',self.location.origin);
function db(){return new Promise((ok,no)=>{const r=indexedDB.open('kobalt-app-entrada',1);r.onupgradeneeded=()=>r.result.createObjectStore('entrada');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function op(mode,fn){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('entrada',mode),r=fn(t.objectStore('entrada'));t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=t.onerror=()=>{d.close();no(t.error)}})}
self.addEventListener('install',e=>e.waitUntil((async()=>{const r=await fetch(entry,{cache:'no-store'});if(!r.ok)throw Error('Entrada ausente');const b=await r.arrayBuffer();await op('readwrite',s=>s.put(b,'html'));if(!(await op('readonly',s=>s.get('html'))))throw Error('Entrada no persistida');await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.mode!=='navigate'||u.origin!==entry.origin)return;let p;try{p=decodeURIComponent(u.pathname)}catch{return}if(p!=='/'&&p!=='/index.html'&&!/^\/@[a-z0-9][a-z0-9-]{0,62}\/?$/i.test(p))return;
e.respondWith((async()=>{const b=await op('readonly',s=>s.get('html'));return b?new Response(b,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Kipu-Entrada':'local'}}):fetch(e.request)})())});
