// Sustituye exclusivamente el mecanismo de adquisición de imágenes dentro de KipuSource.
const pending=new Map(),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const listeners=new Set(),stats={individuales:0,paquetes:0,canceladas:0,bytesRecibidos:0,guardadas:0};
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('kobalt-fotos:'+Localidad.scope):null;
const onPhoto=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)};
function checkImage(i){if(!/^[a-f0-9]{64}$/.test(i.hash)||!Number.isSafeInteger(i.bytes)||i.bytes<=0)throw Error('Referencia inválida')}
async function readPhoto(i){checkImage(i);const x=await get('fotos',i.hash);if(!(x?.blob instanceof Blob)||x.blob.size!==i.bytes)return null;return await Localidad.sha(await x.blob.arrayBuffer())===i.hash?x.blob:null}
function notify(h,source){const job=pending.get(h);if(job)job.available(source).catch(()=>{});for(const fn of listeners)try{fn(h)}catch{}}
if(channel)channel.onmessage=e=>{if(typeof e.data==='string'&&/^[a-f0-9]{64}$/.test(e.data))notify(e.data,'otra-pestana')};
async function persist(i,a,source){checkImage(i);if(a.byteLength!==i.bytes||await Localidad.sha(a)!==i.hash)throw Error('Hash o longitud de imagen incorrectos');const old=await readPhoto(i);if(!old){await put('fotos',i.hash,{blob:new Blob([a],{type:'image/webp'}),bytes:i.bytes});stats.guardadas++}const b=await readPhoto(i);if(!b)throw Error('Imagen no persistida');notify(i.hash,source);channel?.postMessage(i.hash);return b}
function photo(i){
 checkImage(i);if(pending.has(i.hash))return pending.get(i.hash).promise;
 const control=new AbortController();let resolve;const ready=new Promise(ok=>resolve=ok);
 const job={control,downloading:false,settled:false,async available(source){if(job.settled)return;const b=await readPhoto(i);if(!b||job.settled)return;job.settled=true;resolve(b);if(job.downloading&&source!=='individual'){stats.canceladas++;control.abort()} }};
 pending.set(i.hash,job);
 job.promise=(async()=>{let timer;try{
 const first=await readPhoto(i);if(first)return first;
 const urls=await Organizacion.rutas(2,i.hash);const second=await readPhoto(i);if(second)return second;
 if(job.settled)return ready;
 const transfer=(async()=>{let err;for(const url of urls){try{
 if(control.signal.aborted)throw Error('Adquisición cancelada');
 stats.individuales++;job.downloading=true;timer=setTimeout(()=>control.abort(),25000);
 const r=await fetch(url,{signal:control.signal});if(!r.ok)throw Error('HTTP '+r.status);
 const a=await r.arrayBuffer();stats.bytesRecibidos+=a.byteLength;job.downloading=false;clearTimeout(timer);
 return await persist(i,a,'individual');
 }catch(e){job.downloading=false;clearTimeout(timer);err=e;if(control.signal.aborted)break}}
 throw err||Error('Imagen no adquirida')})();
 try{return await Promise.race([ready,transfer])}catch(e){const b=await readPhoto(i);if(b)return b;throw e}
 }finally{job.settled=true;clearTimeout(timer);if(pending.get(i.hash)===job)pending.delete(i.hash)}})();
 return job.promise;
}
let bulkJob,paused=false,bulkControl;
async function plan(d){
 const v=await Localidad.get('version',Organizacion.id);
 if(!v)throw Error('Corte de organización ausente');
 const t=await reconocer(await Localidad.get('material',v.digest));
 const refs=await t.query(Estricta.at(0,3));
 if(!refs.every(x=>x.emit))throw Error('Paquetes no exactos');
 const c=await config(),bytes=d.material.bytes;
 // El conjunto se fija en el prefijo comercial ya reconocido por la política de adquisición.
 const base=bytes.byteLength===c.longitud?d:await recognize({bytes:bytes.slice(0,c.longitud)});
 const groups=PaquetesKipu.dividir(base.images);
 if(refs.length!==groups.length)throw Error('Cobertura topológica de paquetes incompatible');
 return groups.map((g,i)=>({...g,hash:refs[i].emit}));
}
async function snapshots(d,{onProgress=()=>{},force=false}={}){
 if(bulkJob)return bulkJob;
 if(navigator.onLine===false||(!force&&(navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||''))))return {omitido:true};
 paused=false;const run=async()=>{const groups=await plan(d),total=groups.reduce((s,g)=>s+g.images.length,0);let covered=0,failures=0;
 for(const g of groups){
 if(paused||navigator.onLine===false)break;
 const missing=[];for(const i of g.images){if(await readPhoto(i))covered++;else missing.push(i)}
 onProgress({covered,total,failures,stats:{...stats}});
 if(!missing.length)continue;
 try{
 // Cuando casi todo el paquete ya existe, adquirir solo el residuo individual.
 const residue=missing.reduce((s,i)=>s+i.bytes,0);
 if(residue<g.bytes/2){for(const i of missing){if(paused||navigator.onLine===false)break;await photo(i);covered++;onProgress({covered,total,failures,stats:{...stats}})}continue}
 if(paused)break;
 const ctl=new AbortController();bulkControl=ctl;const timer=setTimeout(()=>ctl.abort(),90000);
 let a;try{stats.paquetes++;const r=await fetch(new URL(g.hash,exactos),{signal:ctl.signal,cache:'no-store'});if(!r.ok)throw Error('HTTP paquete '+r.status);
 a=await r.arrayBuffer();stats.bytesRecibidos+=a.byteLength;}finally{clearTimeout(timer);if(bulkControl===ctl)bulkControl=null}
 if(a.byteLength!==g.bytes||await Localidad.sha(a)!==g.hash)throw Error('Paquete inválido');
 // Fronteras deducidas por longitud; no se utilizan nombres, índices o datos del paquete.
 let offset=0;const missingSet=new Set(missing.map(i=>i.hash));for(const i of g.images){
 const end=offset+i.bytes;if(missingSet.has(i.hash)){if(paused)break;await persist(i,a.slice(offset,end),'paquete');covered++;onProgress({covered,total,failures,stats:{...stats}})}offset=end;
 }
 }catch(e){if(!paused){failures++;onProgress({covered,total,failures,error:e.message,stats:{...stats}})}}
 // Ceder el hilo entre paquetes; el DOM jamás espera esta tarea.
 await new Promise(ok=>setTimeout(ok,0));
 }
 return {covered,total,failures,paused,stats:{...stats}};
 };
 bulkJob=(navigator.locks?navigator.locks.request('kobalt-paquetes:'+Localidad.scope,{ifAvailable:true},lock=>lock?run():{ocupado:true}):run()).finally(()=>bulkJob=null);
 return bulkJob;
}
function pauseSnapshots(){paused=true;bulkControl?.abort()}
return {load,local,photo,readPhoto,onPhoto,snapshots,pauseSnapshots,stats:()=>({...stats})};
