function crearKipuSyncNodo(){
 const periodo=30000,net=()=>navigator.onLine!==false;
 const stats={observaciones:0,iguales:0,rangos:0,completos:0,bytes:0,errores:0,ciclos:0,ultimo:null};
 const jobs=new Map(),vector=new Map();let started=false;
 const sha=b=>Localidad.sha(b),prefix=Localidad.prefix;
 
 const valid=h=>h&&Number.isSafeInteger(h.size)&&h.size>0&&/^[0-9a-f]{64}$/.test(h.cutHash);
 const pending=new Set();
 window.addEventListener('offline',()=>{for(const c of pending)c.abort()});
 async function request(url,options={},consume=r=>r){
   if(!net())throw Error('Sin conexión');
   const c=new AbortController();pending.add(c);const timeout=setTimeout(()=>c.abort(),20000);
   try{return await consume(await fetch(url,{cache:'no-cache',...options,signal:c.signal}))}
   finally{clearTimeout(timeout);pending.delete(c)}
 }
 async function head(url){try{return await request(url+'.corte.json',{},async r=>{if(!r.ok)return null;const h=await r.json();return valid(h)?h:null})}catch{return null}}
 async function longitud(url){try{return await request(url,{method:'HEAD'},r=>{const s=r.headers.get('Content-Length');const n=Number(s);return r.ok&&s!==null&&Number.isSafeInteger(n)&&n>0?n:null})}catch{return null}}
 async function cuerpo(url,range){
   return request(url,range?{headers:{Range:range}}:{},async r=>{
     if(r.status!==200&&r.status!==206)throw Error('HTTP '+r.status);
     const b=await r.arrayBuffer();stats.bytes+=b.byteLength;return {status:r.status,b};
   });
 }
 // Un candidato se verifica por el mismo reconocedor que admite la trayectoria.
 // La cabecera publica solo un corte derivado, no constituye otra historia.
 async function adquirir(url,old,reconocer){
   url=String(url);stats.observaciones++;
   const h=await head(url);const N=old?.bytes.byteLength??0;
   if(old&&h&&h.size===N&&h.cutHash===old.head.cutHash){
     // Guardar contra una publicación que no haya regenerado su derivado.
     const m=await longitud(url);
     if(m===N){stats.iguales++;return null}
   }
   if(old&&h&&h.size>N){
     try{
       const r=await cuerpo(url,'bytes='+N+'-'+(h.size-1));let b;
       if(r.status===206){if(r.b.byteLength!==h.size-N)throw Error('Rango truncado');const a=new Uint8Array(h.size);a.set(new Uint8Array(old.bytes));a.set(new Uint8Array(r.b),N);b=a.buffer;stats.rangos++}
       else{b=r.b;stats.completos++}
       if(b.byteLength!==h.size||!prefix(old.bytes,b))throw Error('Prefijo o longitud inválidos');
       const recognized=await reconocer(b);if(recognized.head.cutHash!==h.cutHash||recognized.head.size!==h.size)throw Error('Corte remoto distinto');
       return {bytes:b,digest:await sha(b),recognized};
     }catch(e){if(!net())throw e;/* versión concurrente, cabecera obsoleta o transporte no compatible: cuerpo completo */}
   }
   const r=await cuerpo(url);stats.completos++;if(r.status!==200)throw Error('Se esperaba trayectoria completa');
   const b=r.b;if(old&&!prefix(old.bytes,b))throw Error('Trayectoria divergente o anterior');
   if(old&&b.byteLength===N){stats.iguales++;return null}
   const recognized=await reconocer(b);return {bytes:b,digest:await sha(b),recognized};
 }
 function notificar(){window.dispatchEvent(new Event('kipu-sync'))}
 function exclusivo(key,fn){if(jobs.has(key))return jobs.get(key);const p=Promise.resolve().then(fn).finally(()=>jobs.delete(key));jobs.set(key,p);return p}
 function consultar(key,v){
   if(!net()||!v.fn||jobs.has(key))return;
   v.ultimo=Date.now();v.estado='consultando';
   exclusivo(key,v.fn).then(()=>{v.estado='correcto';v.error=null},e=>{v.estado='error';v.error=String(e?.message??e);stats.errores++;console.warn('Kipu Sync conserva localidad:',v.error)}).finally(notificar);
 }
 function observar(key,fn){let v=vector.get(key);if(!v){v={fn:null,ultimo:null,estado:'pendiente',error:null};vector.set(key,v)}
   if(fn&&!v.fn){v.fn=fn;if(started)consultar(key,v)}notificar();
 }
 function tick(){if(!started||!net())return;stats.ciclos++;stats.ultimo=Date.now();for(const [key,v] of vector)consultar(key,v);notificar()}
 function iniciar(){if(started)return;started=true;setInterval(tick,periodo);tick()}
 window.addEventListener('online',tick);
 window.addEventListener('offline',notificar);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
 window.addEventListener('pageshow',tick);
 return {adquirir,observar,exclusivo,iniciar,stats:()=>({...stats}),vector:()=>[...vector.keys()],diagnostico:()=>({iniciado:started,red:net(),periodo,...stats,trayectorias:[...vector].map(([key,v])=>({key,ultimo:v.ultimo,estado:v.estado,error:v.error}))})};
}
// El nodo posee la cadencia y el vector. Los adaptadores aportan reconocimiento y utilización.
function instalarKipuSyncNodo(top){
 if(globalThis.KipuNodoSync)return globalThis.KipuNodoSync;
 const sync=crearKipuSyncNodo();globalThis.KipuNodoSync=sync;
 const rootKey=String(RAIZ);let checkingTop,pendingRoot=false;
 async function actualizarRaiz(){
   if(checkingTop)return checkingTop;
   checkingTop=(async()=>{
     if(navigator.onLine===false)throw Error('Sin conexión');
     const old=await Localidad.activo();if(!old)throw Error('Raíz local ausente');
     if(old.id!==Organizacion.id)return {id:old.id,nuevos:0};
     const b=await Localidad.get('material',old.digest);if(!b||await Localidad.sha(b)!==old.digest)throw Error('Raíz local inválida');
     const candidate=await sync.adquirir(rootKey,{bytes:b,head:{cutHash:old.id,size:b.byteLength}},reconocer);
     if(!candidate)return {id:old.id,nuevos:0};
     const staged=await Localidad.exacto(candidate.digest,candidate.bytes),t=await reconocer(staged);
     const m=await preparar(t);
     const v=await Localidad.promover({id:t.head.cutHash,digest:candidate.digest},old.id);
     if(!v)throw Error('Promoción topológica no persistida');
     return {id:v.id,nuevos:m.nuevos};
   })().finally(()=>checkingTop=null);return checkingTop;
 }
 function activar(){if(pendingRoot&&!document.hidden&&!document.querySelector('dialog[open]'))location.reload()}
 Organizacion.actualizar=actualizarRaiz;
 sync.observar(rootKey,async()=>{const r=await actualizarRaiz();if(r.id!==Organizacion.id){pendingRoot=true;activar()}});
 // El reconocedor ya resolvió el terminal vivo. No observar EMIT ni cortes fijos.
 const terminal=(async()=>{
   const t=top??(await conocido()).t;if(t.comercio.cut)return null;
   const c=await Organizacion.comercio(),urls=await Organizacion.rutas(1,c.ruta);
   const key=c.identidad+'@'+urls[0];sync.observar(key);return key;
 })();
 terminal.catch(e=>console.warn('Kipu Sync: terminal no reconocido',e.message));
 Organizacion.observarComercio=async fn=>{const key=await terminal;if(key)sync.observar(key,fn)};
 document.addEventListener('close',activar,true);document.addEventListener('visibilitychange',activar);
 sync.iniciar();return sync;
}
