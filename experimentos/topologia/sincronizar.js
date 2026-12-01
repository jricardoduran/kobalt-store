'use strict';
// La semilla sabe localizar una sola continuidad. La topología determina el resto.
const semilla=new URL('./',location.href),canon=new URL('https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/laboratorio-topologia/');
const topPath='topologia.k5b',progress=texto=>postMessage({estado:'progreso',texto});
const q=(a,s)=>s===undefined?{q:a}:{q:a,s};
const hex=/^[a-f0-9]{64}$/;
async function recibir(url){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('HTTP '+r.status+' '+url);return r.arrayBuffer()}
function candidatos(policy,identity){const path=policy.plantilla.replace('{id}',identity);return [...new Set([new URL(path,new URL(policy.relativa,semilla)).href,new URL(path,policy.remota).href])]}
async function adquirir(hash,policy){let old=await Localidad.get('material',hash);if(old&&await Localidad.sha(old)===hash)return false;let err;for(const url of candidatos(policy,hash)){try{await Localidad.exacto(hash,await recibir(url));return true}catch(e){err=e}}throw err||Error('Material no encontrado')}
async function reconocer(bytes){
 const st=Nucleo.memoria();await Nucleo.restaurar(st,new Uint8Array(bytes),Ambiente.usar(Nucleo));const root=Recursivo.conectar(Nucleo,Ambiente,st),head=await root.head(),r=await TopologiaPosicional.abrir(root,head);
 // Contrato de raíz posicional: Publicacion vector 0 en tabla 0, Fuentes tabla 1, Comercio tabla 2.
 const release=(await r.resolver(q([[],0,0],'last'))).resultados;
 if(!release.length)throw Error('Publicación vacía');
 const files=Object.create(null);let g;
 for(const item of release){if(!item.objeto.emit||!hex.test(item.objeto.emit))throw Error('La UI debe ser exacta');const cell=item.ruta.at(-1);if(cell[0].length!==1||cell[1]!==0||cell[2]!==0)throw Error('Coordenada de archivo inválida');
 const geos=await root.consultaRuta({geometrias:[],pregunta:{op:'geometrias'},corte:head});const geo=geos.find(x=>x.posicion===cell[0][0]);if(!geo)throw Error('Geometría de publicación ausente');if(g!==undefined&&g!==geo.nombre)throw Error('Publicación incoherente');g=geo.nombre;
 const rows=await root.consultaRuta({geometrias:[g],pregunta:{op:'filas',tabla:'Archivo'},corte:head});const row=rows.find(x=>x.posicion===cell[3]);const path=row?.entidad;if(typeof path!=='string'||! /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/.test(path)||path.split('/').some(x=>x==='.'||x==='..')||Object.hasOwn(files,path))throw Error('Ruta inválida');files[path]=item.objeto.emit;
 }
 if(!files['index.html'])throw Error('Falta entrada');
 const sources=await root.api.preguntar({op:'filas',tabla:'Fuentes'}),commercial=await root.api.preguntar({op:'filas',tabla:'Comercio'});const policies=sources.map(x=>({relativa:x.relativa,remota:x.remota,plantilla:x.plantilla}));
 const c=commercial.at(-1);if(!c||!hex.test(c.ancla)||!Number.isSafeInteger(c.longitud)||c.longitud<=0)throw Error('Ancla comercial inválida');
 const descriptor=JSON.parse(c.referencia);if(typeof descriptor.trajectory!=='string')throw Error('Trayectoria inválida');
 for(const p of policies){if(typeof p.relativa!=='string'||typeof p.plantilla!=='string'||!p.plantilla.includes('{id}')||!p.remota.startsWith('https://'))throw Error('Fuente inválida')}
 return {id:head.cutHash,head,files,policies,comercio:{identidad:c.entidad,ruta:descriptor.trajectory,ancla:c.ancla,longitud:c.longitud},bytes};
}
async function sync(){const old=await Localidad.activo();if(old&&navigator.onLine===false)return {id:old.id,adquiridos:0,offline:true};
 // En el despliegue real se consulta GitHub primero cuando ya existe una copia; la ruta relativa es respaldo.
 const urls=old?[new URL(topPath,canon),new URL(topPath,semilla)]:[new URL(topPath,semilla),new URL(topPath,canon)];
 let error;
 for(const url of urls){try{
 const bytes=await recibir(url);if(old&&!Localidad.prefix(old.bytes,bytes))throw Error('Topología anterior o divergente');
 if(old&&bytes.byteLength===old.bytes.byteLength)return {id:old.id,adquiridos:0};
 // Persistir y releer el candidato antes de reconocer.
 const hash=await Localidad.sha(bytes),staged=await Localidad.exacto(hash,bytes),v=await reconocer(staged);
 let acquired=0;const entries=[...new Set(Object.values(v.files))];for(const [i,h] of entries.entries()){progress('Material '+(i+1)+' de '+entries.length);if(await adquirir(h,v.policies[0]))acquired++}
 const current=await Localidad.promover(v,old?.id);if(!current)throw Error('Publicación no persistida');
 return {id:v.id,adquiridos:acquired,archivos:Object.keys(v.files).length,bytes:bytes.byteLength};
 }catch(e){error=e}}
 if(old)return {id:old.id,adquiridos:0,warning:String(error)};throw error||Error('Topología no disponible')
}
self.onmessage=async()=>{try{postMessage({estado:'ok',...await sync()})}catch(e){postMessage({estado:'error',error:String(e)})}};
