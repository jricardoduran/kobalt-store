'use strict';
const Registro=(()=>{
 const slug=/^[a-z0-9][a-z0-9-]{0,62}$/;
 function ruta(){let p;try{p=decodeURIComponent(location.pathname)}catch{return null}if(p==='/'||p==='/index.html')return '';const m=/^\/@([a-z0-9][a-z0-9-]{0,62})\/?$/i.exec(p);return m?m[1].toLowerCase():null}
 const id=ruta();
 function db(){return new Promise((ok,no)=>{const r=indexedDB.open('kobalt-app-registro',1);r.onupgradeneeded=()=>r.result.createObjectStore('registro');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
 async function op(mode,fn){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('registro',mode),r=fn(t.objectStore('registro'));t.oncomplete=()=>{d.close();ok(r.result)};t.onerror=t.onabort=()=>{d.close();no(t.error)}})}
 function validar(x){if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Registro inválido');const out=Object.create(null);for(const [k,v] of Object.entries(x)){if(!slug.test(k)||!v||typeof v.nombre!=='string'||!v.nombre.trim()||typeof v.topologia!=='string')throw Error('Organización inválida');const root=new URL(v.topologia),base=new URL(v.base||'./',root);if(root.protocol!=='https:'||root.origin!=='https://raw.githubusercontent.com'||root.username||root.password||root.search||root.hash||!root.pathname.endsWith('/topologia.k5b')||base.origin!==root.origin||!base.pathname.endsWith('/')||base.search||base.hash)throw Error('Origen topológico fuera del perfil');out[k]={nombre:v.nombre,topologia:root.href,base:base.href}}return out}
 async function local(){const x=await op('readonly',s=>s.get('actual'));return x?validar(x):Object.create(null)}
 async function actualizar(){if(navigator.onLine===false)throw Error('Sin conexión');const r=await fetch('/comercios.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Registro HTTP '+r.status);const candidate=validar(await r.json());const old=await local();
 // Un nombre ya reconocido no cambia silenciosamente de historia. Las incorporaciones son aditivas.
 for(const [k,v] of Object.entries(old)){if(Object.hasOwn(candidate,k)&&(candidate[k].topologia!==v.topologia||candidate[k].base!==v.base))throw Error('Cambio de raíz para @'+k)}
 const merged={...old,...candidate};await op('readwrite',s=>s.put(merged,'actual'));return local()}
 async function elegir(){let r=await local();if(Object.hasOwn(r,id))return r[id];if(navigator.onLine!==false)r=await actualizar();if(!Object.hasOwn(r,id))throw Error(navigator.onLine===false?'Organización aún no reconocida sin conexión.':'Organización no registrada: @'+id);return r[id]}
 function mostrar(r){const el=document.getElementById('organizaciones');el.replaceChildren();for(const [k,v] of Object.entries(r)){const a=document.createElement('a');a.href='/@'+k;const name=document.createElement('strong');name.textContent=v.nombre;const alias=document.createElement('small');alias.textContent='@'+k;const arrow=document.createElement('span');arrow.textContent='↗';a.append(name,alias,arrow);el.append(a)}}
 async function portada(){let r=await local();mostrar(r);if(navigator.onLine!==false)try{r=await actualizar();mostrar(r)}catch{}document.getElementById('inicioEstado').textContent=Object.keys(r).length?'Explora las primeras tiendas.':'Conéctate para conocer las tiendas disponibles.'}
 return {id,elegir,portada};
})();
