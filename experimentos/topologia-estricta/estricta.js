'use strict';
// Perfil estricto sobre el núcleo y el adaptador posicional existentes, no nuevo formato.
const Estricta=(()=>{
 const need=(x,m)=>{if(!x)throw Error(m)};
 const q=(t,s)=>({q:[[],t,0],s}),at=(t,i)=>({q:[[],t,0,i]});
 async function abrir(root,corte){
 const head=corte||await root.head();
 async function validar(c){
 const ask=pregunta=>root.consultaRuta({geometrias:[],pregunta,corte:c});
 const tables=await ask({op:'tablas'});
 need((await ask({op:'geometrias'})).length===0,'Perfil plano de referencias');
 for(const t of tables){
 if(t.reflexiva)continue;
 need(t.dimensiones.length===1&&t.dimensiones[0].nombre==='r','Solo una dimensión de referencias: '+t.tabla);
 const v=await ask({op:'vector',tabla:t.tabla,dimension:'r'});
 need(v.length===t.filas&&v.every(([p],i)=>p===i),'Vector no consecutivo: '+t.tabla);
 for(const [,raw] of v)TopologiaPosicional.decodificar(raw);
 }
 }
 // Validar cada corte constituido, no solo el resultado final.
 const cuts=await root.consultaRuta({geometrias:[],pregunta:{op:'cortes'},corte:head});
 for(const c of cuts)if(c.size)await validar(c);
 await validar(head);
 const r=await TopologiaPosicional.abrir(root,head);
 const query=async x=>(await r.resolver(x)).resultados.map(z=>z.objeto);
 const one=async x=>{const a=await query(x);need(a.length===1,'Se esperaba un terminal');return a[0]};
 const ui=await query(at(0,0)),comercio=await one(at(0,1)),fuente=await one(at(0,2));
 need(ui.length===2&&ui.every(x=>x.emit),'Realización: HTML y JS exactos, en ese orden');
 need(comercio.trajectory&&fuente.emit,'Raíz incompleta');
 return {head,ui:ui.map(x=>x.emit),comercio,fuente:fuente.emit,query};
 }
 return {abrir,q,at};
})();if(typeof module!=='undefined')module.exports=Estricta;
