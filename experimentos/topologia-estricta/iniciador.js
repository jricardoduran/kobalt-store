'use strict';
// Semilla fija: una raíz canónica y la convención de adquirir materiales exactos hermanos.
const RAIZ=new URL('https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/laboratorio-topologia-estricta/topologia.k5b');
const BASE=new URL('./',RAIZ),dec=new TextDecoder(),exactos=new URL('materiales/',BASE);
const estado=t=>{const x=document.getElementById('inicioEstado');if(x)x.textContent=t};
const recibir=async url=>{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status+' '+url);return r.arrayBuffer()};
async function exacto(h){const b=await Localidad.get('material',h);if(b&&await Localidad.sha(b)===h)return {bytes:b,nuevo:false};return {bytes:await Localidad.exacto(h,await recibir(new URL(h,exactos))),nuevo:true}}
async function reconocer(b){const st=Nucleo.memoria();await Nucleo.restaurar(st,new Uint8Array(b),Ambiente.usar(Nucleo));return Estricta.abrir(Recursivo.conectar(Nucleo,Ambiente,st))}
async function conocido(){const v=await Localidad.activo();if(!v)return null;const b=await Localidad.get('material',v.digest);if(!b||await Localidad.sha(b)!==v.digest)throw Error('Topología local inválida');const t=await reconocer(b);if(t.head.cutHash!==v.id)throw Error('Corte local inválido');return {v,b,t}}
async function preparar(t){
 const p=await exacto(t.fuente),f=JSON.parse(dec.decode(p.bytes)),c=f.trayectorias?.[t.comercio.trajectory];
 if(!c||!Number.isSafeInteger(c.longitud)||c.longitud<=0||!/^[a-f0-9]{64}$/.test(c.ancla)||typeof c.ruta!=='string'||typeof f.imagenes!=='string'||!f.imagenes.includes('{id}'))throw Error('Política de adquisición inválida');
 const url=r=>{const u=new URL(r,BASE);if(u.protocol!=='https:'||u.origin!==RAIZ.origin)throw Error('Fuente fuera del perfil autorizado');return u.href};
 const html=await exacto(t.ui[0]),js=await exacto(t.ui[1]);
 return {html:html.bytes,js:js.bytes,nuevos:Number(p.nuevo)+Number(html.nuevo)+Number(js.nuevo),comercio:{identidad:t.comercio.trajectory,longitud:c.longitud,ancla:c.ancla,ruta:c.ruta},rutas:(i,h)=>[url(i===1?h:f.imagenes.replace('{id}',h))]};
}
let checking;
async function sincronizar(){if(checking)return checking;checking=(async()=>{
 const old=await conocido(),b=await recibir(RAIZ);if(old&&!Localidad.prefix(old.b,b))throw Error('Topología divergente o anterior');
 if(old&&b.byteLength===old.b.byteLength)return {id:old.v.id,nuevos:0,bytes:b.byteLength};
 const digest=await Localidad.sha(b),staged=await Localidad.exacto(digest,b),t=await reconocer(staged);
 const material=await preparar(t);const v=await Localidad.promover({id:t.head.cutHash,digest},old?.v.id);
 if(!v)throw Error('Promoción no persistida');return {id:v.id,nuevos:material.nuevos,bytes:b.byteLength};
 })().finally(()=>checking=null);return checking}
async function ejecutar(){
 let old=await conocido();if(!old){estado('Adquiriendo la raíz topológica…');await sincronizar();old=await conocido()}
 // Solo se ejecutan materiales exactos recuperados de IndexedDB.
 const t=old.t,m=await preparar(t);
 window.Organizacion={id:old.v.id,comercio:async()=>m.comercio,rutas:async(i,h)=>m.rutas(i,h),actualizar:sincronizar};
 const doc=new DOMParser().parseFromString(dec.decode(m.html),'text/html');
 if(doc.querySelector('script,link[rel=stylesheet],iframe,object,embed,base'))throw Error('La UI debe ser material autónomo');
 document.title=doc.title;for(const style of doc.querySelectorAll('style'))document.head.append(document.importNode(style,true));
 document.body.replaceChildren(...[...doc.body.childNodes].map(n=>document.importNode(n,true)));
 const script=document.createElement('script'),u=URL.createObjectURL(new Blob([m.js],{type:'text/javascript'}));
 await new Promise((ok,no)=>{script.onload=ok;script.onerror=()=>no(Error('JS local no ejecutado'));script.src=u;document.head.append(script)}).finally(()=>URL.revokeObjectURL(u));
 const bar=document.createElement('div');bar.style.cssText='padding:8px;text-align:center;background:#eaf3f5;color:#15364b;font:13px system-ui';bar.textContent='Topología reconocida '+old.v.id.slice(0,8)+' · ';
 const btn=document.createElement('button');btn.textContent='Consultar topología';bar.append(btn);document.body.prepend(bar);
 btn.onclick=async()=>{btn.disabled=true;try{const r=await sincronizar();btn.textContent=r.id===old.v.id?'Sin cambios':'Nueva realización local · abrir';if(r.id!==old.v.id)btn.onclick=()=>location.reload()}catch(e){btn.textContent='Se conserva la localidad';btn.title=e.message}finally{btn.disabled=false}};
 // Resolvedor de URL es opcional para ejecutar la localidad. Solo facilita la reapertura sin servidor.
 if('serviceWorker' in navigator)navigator.serviceWorker.register('resolvedor.js',{scope:'./'}).catch(()=>{});
}
ejecutar().catch(e=>estado('No se pudo abrir la localidad: '+e.message));
