'use strict';
const Registro=(()=>{
 const fuente=new URL('https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/afiliados/afiliados.k5b'),slug=/^[a-z0-9][a-z0-9-]{0,62}$/;
 function ruta(){let p;try{p=decodeURIComponent(location.pathname)}catch{return null}if(p==='/'||p==='/index.html')return '';const m=/^\/@([a-z0-9][a-z0-9-]{0,62})\/?$/i.exec(p);return m?m[1].toLowerCase():null}
 const id=ruta();
 function raiz(v){if(typeof v!=='string')throw Error('Raíz inválida');const u=new URL(v,fuente);if(u.protocol!=='https:'||u.origin!==fuente.origin||u.username||u.password||u.search||u.hash||!u.pathname.endsWith('/topologia.k5b'))throw Error('Raíz fuera del perfil');return u.href}
 async function reconocer(bytes){
 const st=Nucleo.memoria();await Nucleo.restaurar(st,new Uint8Array(bytes),Ambiente.usar(Nucleo));const t=Recursivo.conectar(Nucleo,Ambiente,st),head=await t.head();
 const ask=(pregunta,corte)=>t.consultaRuta({pregunta,corte});
 const cuts=await ask({op:'cortes'},head);if(cuts.length!==head.count+1||cuts.at(-1)!==head.cutHash)throw Error('Cortes de afiliados inválidos');
 for(let i=1;i<cuts.length;i++){const c={count:i,cutHash:cuts[i]};
 const ts=await ask({op:'tablas'},c),v=await ask({op:'vector',tabla:'Afiliados',dimension:'raiz'},c),rows=await ask({op:'filas',tabla:'Afiliados'},c);
 if(ts.length!==1||ts[0].tabla!=='Afiliados'||ts[0].dimensiones.length!==1||ts[0].dimensiones[0].nombre!=='raiz'||ts[0].dimensiones[0].algebra!=='asignacion'||v.length!==ts[0].filas||v.some(([p,x],i)=>p!==i||rows[i].posicion!==i||!slug.test(rows[i].entidad)||raiz(x)!==raiz(rows[i].raiz))||(await ask({op:'geometrias'},c)).length||(await ask({op:'interiores'},c)).length)throw Error('Perfil denso de afiliados inválido');
 }if(!head.size)throw Error('Registro vacío');
 return {t,head,bytes};
 }
 function db(){return new Promise((ok,no)=>{const r=indexedDB.open('kobalt-app-registro',1);r.onupgradeneeded=()=>r.result.createObjectStore('registro');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
 async function get(k){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('registro'),r=t.objectStore('registro').get(k);t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=t.onerror=()=>{d.close();no(t.error)}})}
 async function persistir(bytes,expected){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('registro','readwrite'),s=t.objectStore('registro'),r=s.get('trayectoria');let accepted=false;r.onsuccess=()=>{const a=r.result;if((!a&&!expected)||(a&&expected&&a.byteLength===expected.byteLength&&Localidad.prefix(a,expected))){s.put(bytes,'trayectoria');accepted=true}};t.oncomplete=()=>{d.close();ok(accepted)};t.onerror=t.onabort=()=>{d.close();no(t.error)}})}
 async function local(){const b=await get('trayectoria');return b?reconocer(b):null}
 async function actualizar(){if(navigator.onLine===false)throw Error('Sin conexión');const r=await fetch(fuente,{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Afiliados HTTP '+r.status);const b=await r.arrayBuffer();await reconocer(b);
 for(let i=0;i<3;i++){const old=await get('trayectoria');if(old&&!Localidad.prefix(old,b))throw Error('Trayectoria de afiliados divergente o anterior');if(old&&old.byteLength===b.byteLength)return reconocer(old);if(await persistir(b,old))return local()}throw Error('Actualización concurrente')}
 const nombre=k=>k.split('-').map(s=>s.charAt(0).toUpperCase()+s.slice(1)).join(' ');
 async function fila(r,k){return r?await r.t.api.preguntar({op:'fila',tabla:'Afiliados',entidad:k,corte:r.head}):null}
 async function elegir(){let r=await local(),f=await fila(r,id);if(!f&&navigator.onLine!==false){r=await actualizar();f=await fila(r,id)}if(!f)throw Error(navigator.onLine===false?'Organización aún no reconocida sin conexión.':'Organización no registrada: @'+id);
 const topologia=raiz(f.raiz),legacy=(await get('actual'))?.[id];let base;
 // Compatibilidad de localidad anterior: el alias antiguo solo se reutiliza si seleccionaba esta misma raíz.
 const compatible=legacy&&(typeof legacy==='string'?legacy:legacy.topologia)===topologia;
 if(compatible&&legacy.base){const u=new URL(legacy.base,topologia);if(u.origin===fuente.origin&&u.pathname.endsWith('/')&&!u.username&&!u.password&&!u.search&&!u.hash)base=u.href}
 const scope='/@'+id+'/'+(compatible?'':encodeURIComponent(topologia)+'/');
 return {nombre:nombre(id),topologia,base,scope};
 }
 async function mostrar(r){const el=document.getElementById('organizaciones');el.replaceChildren();if(!r)return;for(const f of await r.t.api.preguntar({op:'filas',tabla:'Afiliados',corte:r.head})){const a=document.createElement('a');a.href='/@'+f.entidad;const n=document.createElement('strong');n.textContent=nombre(f.entidad);const alias=document.createElement('small');alias.textContent='@'+f.entidad;const arrow=document.createElement('span');arrow.textContent='↗';a.append(n,alias,arrow);el.append(a)}}
 async function portada(){let r=await local();await mostrar(r);if(navigator.onLine!==false)try{r=await actualizar();await mostrar(r)}catch(e){if(!r)throw e}document.getElementById('inicioEstado').textContent=r?'Explora las primeras tiendas.':'Conéctate para conocer las tiendas disponibles.'}
 return {id,elegir,portada,local,actualizar,reconocer};
})();
