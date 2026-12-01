'use strict';
// El estado del navegador es una pista, no una prueba de acceso a GitHub.
const KipuRed=(()=>{
 const controllers=new Set();
 const disponible=()=>navigator.onLine!==false;
 const lenta=()=>!!navigator.connection?.saveData||/^(slow-)?[23]g$/.test(navigator.connection?.effectiveType||'');
 const offline=()=>new Error('Sin conexión · se conserva la localidad');
 window.addEventListener('offline',()=>{for(const c of controllers)c.abort()});
 async function recibir(url,{control=new AbortController(),limit=Infinity,idle=18000}={}){
 if(!disponible()||control.signal.aborted)throw offline();
 controllers.add(control);let timer,reader;const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>control.abort(),idle)};
 try{arm();const r=await fetch(url,{cache:'no-store',signal:control.signal});if(!r.ok)throw Error('HTTP '+r.status);
 if(!r.body){const b=await r.arrayBuffer();if(b.byteLength>limit)throw Error('Longitud excesiva');return b}
 reader=r.body.getReader();const chunks=[];let size=0;
 for(;;){arm();const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error('Longitud excesiva');chunks.push(value)}
 const b=new Uint8Array(size);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}return b.buffer;
 }finally{clearTimeout(timer);controllers.delete(control);if(reader)await reader.cancel().catch(()=>{});control.abort()}
 }
 // Compatibilidad con la semilla 0.2 ya instalada. No sustituye el reconocedor ni su sincronizador.
 function protegerEntrada(){const original=Organizacion.actualizar;const guard=async(...args)=>{if(!disponible())throw offline();return original(...args)};
 Organizacion.actualizar=guard;if(globalThis.sincronizar===original)globalThis.sincronizar=guard}
 return {disponible,lenta,offline,recibir,protegerEntrada};
})();
KipuRed.protegerEntrada();
