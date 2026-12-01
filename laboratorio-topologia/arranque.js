'use strict';
// Compartido por semilla, worker, Service Worker y aplicación. No hay Cache Storage.
const Localidad=(()=>{
 const base=new URL('./',typeof document!=='undefined'?document.currentScript?.src||location.href:location.href);
 const scope=base.pathname.includes('/app/')?base.pathname.split('/app/')[0]+'/':base.pathname;
 const nombre='kobalt-topologia:'+scope;
 function db(){return new Promise((ok,no)=>{const r=indexedDB.open(nombre,1);r.onupgradeneeded=()=>{for(const s of ['material','version','meta','semilla'])r.result.createObjectStore(s);};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
 async function trans(stores,mode,fn){const d=await db();return new Promise((ok,no)=>{const t=d.transaction(stores,mode);let result;t.oncomplete=()=>{d.close();ok(result)};t.onabort=t.onerror=()=>{d.close();no(t.error||Error('Transacción abortada'))};try{fn(t,v=>result=v)}catch(e){t.abort();no(e)}});}
 const get=(s,k)=>trans([s],'readonly',(t,done)=>{const r=t.objectStore(s).get(k);r.onsuccess=()=>done(r.result)});
 const put=(s,k,v)=>trans([s],'readwrite',t=>t.objectStore(s).put(v,k));
 const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 const prefix=(a,b)=>{a=new Uint8Array(a);b=new Uint8Array(b);return a.length<=b.length&&a.every((x,i)=>x===b[i])};
 async function exacto(hash,b){if(await sha(b)!==hash)throw Error('Material incorrecto '+hash);await put('material',hash,b);const reread=await get('material',hash);if(!reread||await sha(reread)!==hash)throw Error('Material no persistido');return reread;}
 async function promover(v,expected){await trans(['meta','version'],'readwrite',t=>{const m=t.objectStore('meta'),r=m.get('actual');r.onsuccess=()=>{if((r.result??null)!==(expected??null)){t.abort();return}t.objectStore('version').put(v,v.id);m.put(v.id,'actual')}});return get('version',v.id)}
 const activo=async()=>{const id=await get('meta','actual');return id?get('version',id):null};
 return {get,put,sha,prefix,exacto,promover,activo,scope,nombre};
})();

;
'use strict';
(async()=>{const s=document.getElementById('estado'),b=document.getElementById('retry');b.onclick=()=>location.reload();
 try{
 if(!('serviceWorker' in navigator))throw Error('Este navegador no permite Service Worker');
 await navigator.serviceWorker.register('sw.js',{scope:'./'});await navigator.serviceWorker.ready;
 if(!navigator.serviceWorker.controller)await new Promise((ok,no)=>{let timer=setTimeout(()=>no(Error('No se activó la semilla')),15000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);ok()},{once:true});if(navigator.serviceWorker.controller){clearTimeout(timer);ok()}});
 const local=await Localidad.activo();const force=new URL(location.href).searchParams.has('actualizar');
 if(local&&!force){location.replace('app/'+local.id+'/index.html');return}
 s.textContent='Reconociendo topología y materiales…';
 const w=new Worker('sincronizar.js');const result=await new Promise((ok,no)=>{w.onmessage=e=>{if(e.data.estado==='progreso')s.textContent=e.data.texto;else if(e.data.estado==='ok')ok(e.data);else no(Error(e.data.error))};w.onerror=e=>no(Error(e.message));w.postMessage({})}).finally(()=>w.terminate());
 location.replace('app/'+result.id+'/index.html');
 }catch(e){const old=await Localidad.activo().catch(()=>null);if(old){location.replace('app/'+old.id+'/index.html');return}s.textContent=e.message;b.hidden=false}
})();
