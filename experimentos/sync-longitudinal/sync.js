'use strict';
// Kipu Sync: transporte común + vector derivado. El núcleo sigue siendo el reconocedor.
const KipuSync=(()=>{
 const periodo=30000,net=()=>navigator.onLine!==false;
 const stats={observaciones:0,iguales:0,rangos:0,completos:0,bytes:0,errores:0};
 const jobs=new Map(),vector=new Map();let timer,running=false,started=false;
 const sha=b=>Localidad.sha(b),prefix=Localidad.prefix;
 const online=()=>net()&&document.visibilityState!=='hidden';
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
 function observar(key,fn){
   // Una entrada por identidad longitudinal y procedencia, no por hash del corte.
   if(!vector.has(key))vector.set(key,{fn,next:0,fail:0});
 }
 function exclusivo(key,fn){if(jobs.has(key))return jobs.get(key);const p=Promise.resolve().then(fn).finally(()=>jobs.delete(key));jobs.set(key,p);return p}
 async function tick(){
   if(running||!online())return;running=true;
   try{for(const [key,v] of vector){if(!online())break;if(performance.now()<v.next)continue;
     try{await exclusivo(key,v.fn);v.fail=0}catch(e){v.fail=Math.min(v.fail+1,4);stats.errores++;console.warn('Kipu Sync conserva localidad:',e.message)}
     finally{v.next=performance.now()+periodo*(2**v.fail)}
   }}finally{running=false;programar()}
 }
 function programar(){clearTimeout(timer);if(started&&online()){const next=Math.min(...Array.from(vector.values(),v=>v.next));if(Number.isFinite(next))timer=setTimeout(tick,Math.max(0,next-performance.now()))}}
 function iniciar(){if(started)return;started=true;for(const v of vector.values())v.next=performance.now()+periodo;programar()}
 function despertar(){if(!started)return;if(!online()){clearTimeout(timer);return}if(!running)programar()}
 window.addEventListener('online',()=>{for(const v of vector.values())v.next=0;despertar()});
 window.addEventListener('offline',()=>clearTimeout(timer));
 document.addEventListener('visibilitychange',despertar);
 return {adquirir,observar,exclusivo,iniciar,stats:()=>({...stats}),vector:()=>[...vector.keys()]};
})();
