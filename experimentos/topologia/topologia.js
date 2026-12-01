'use strict';
// Kipu Topología Posicional: adaptador de preguntas, no un núcleo ni un almacén.
const TopologiaPosicional=(()=>{
 const need=(ok,msg)=>{if(!ok)throw Error(msg);},nat=x=>Number.isSafeInteger(x)&&x>=0;
 const own=(o,k)=>Object.hasOwn(o,k);
 function direccion(a){need(Array.isArray(a)&&(a.length===3||a.length===4)&&Array.isArray(a[0])&&a[0].every(nat)&&a.slice(1).every(nat),'Coordenada inválida');return a;}
 function seleccionar(pares,s){need(Array.isArray(pares),'Vector inválido');let prev=-1;for(const p of pares){need(Array.isArray(p)&&p.length===2&&nat(p[0])&&p[0]>prev,'Posiciones no ordenadas o repetidas');prev=p[0];}
   if(s==='all')return pares.slice();if(s==='first'||s==='last'){need(pares.length,'Vector vacío: extremo indefinido');return [s==='first'?pares[0]:pares.at(-1)];}
   const ps=typeof s==='number'?[s]:s;need(Array.isArray(ps)&&ps.every(nat),'Selector inválido');const index=new Map(pares);return ps.map(i=>{need(index.has(i),'Posición ausente: '+i);return [i,index.get(i)];});}
 function descriptor(x){need(x&&typeof x==='object'&&!Array.isArray(x),'Descriptor inválido');const k=Object.keys(x);if(own(x,'q')){const a=direccion(x.q);need(k.every(y=>y==='q'||y==='s')&&(a.length===4?!own(x,'s'):own(x,'s')),'Pregunta inválida');if(a.length===3)need(['first','last','all'].includes(x.s)||nat(x.s)||Array.isArray(x.s)&&x.s.every(nat),'Selector inválido');return x;}if(own(x,'emit')){need(k.length===1&&/^[a-f0-9]{64}$/.test(x.emit),'EMIT inválido');return x;}if(own(x,'trajectory')){need(k.every(y=>y==='trajectory'||y==='cut')&&typeof x.trajectory==='string'&&x.trajectory.length>0,'Trayectoria inválida');if(own(x,'cut')){const c=x.cut;need(c&&nat(c.count)&&nat(c.size)&&/^[a-f0-9]{64}$/.test(c.cutHash),'Corte externo inválido');}return x;}throw Error('Descriptor desconocido');}
 const codificar=x=>JSON.stringify(descriptor(x));const decodificar=x=>{need(typeof x==='string','Celda no es descriptor');return descriptor(JSON.parse(x));};
 async function abrir(root,corte){const fixed=corte?await root.corteHistorico(corte):await root.head();const cache=new Map();
   async function ask(g,pregunta){return root.consultaRuta({geometrias:g,pregunta,corte:fixed});}
   async function ruta(nums){const g=[];for(const p of nums){const h=(await ask(g,{op:'geometrias'})).find(x=>x.posicion===p);need(h,'Geometría ausente: '+p);g.push(h.nombre);}return g;}
   async function vector(a){direccion(a);const key=JSON.stringify(a.slice(0,3));if(cache.has(key))return cache.get(key);const g=await ruta(a[0]),ts=await ask(g,{op:'tablas'}),t=ts[a[1]],v=t?.dimensiones[a[2]];need(v,'Tabla o vector ausente');const p=await ask(g,{op:'vector',tabla:t.tabla,dimension:v.nombre});cache.set(key,p);return p;}
   async function resolver(q,{maxPasos=10000,maxProfundidad=128}={}){let pasos=0;const active=new Set(),out=[];
     async function visit(x,path,depth){descriptor(x);need(++pasos<=maxPasos&&depth<=maxProfundidad,'Límite de recorrido');if(!own(x,'q')){out.push({objeto:x,ruta:path});return;}
       const a=x.q,p=await vector(a),sel=seleccionar(p,a.length===4?a[3]:x.s);
       for(const [i,raw] of sel){const cell=[...a.slice(0,3),i],k=JSON.stringify(cell);need(!active.has(k),'Ciclo en '+k);active.add(k);try{await visit(decodificar(raw),[...path,cell],depth+1);}finally{active.delete(k);}}
     }await visit(q,[],0);return {corte:fixed,resultados:out,pasos};}
   return {corte:fixed,vector,resolver};
 }return {seleccionar,direccion,codificar,decodificar,abrir};
})();if(typeof module!=='undefined')module.exports=TopologiaPosicional;
