'use strict';
// Composición de trayectorias. No interpreta código ni reglas de aplicación.
const Recursivo = (()=>{
  const {need}=Qipu.K2P, ALM=AlmacenTrayectoria;
  const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
  const huella=async x=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))));
  function conectar(N,A,store,opciones={}){
    const validar=A?A.usar(N):undefined;
    function amb(st){return A?A.conectar(N,st,opciones):N.api(st);}
    function ambito(st,ruta=[]){
      const core=N.api(st,{validar}),api=amb(st), I=N.interno;
      const estado=()=>core.enCola(()=>core.estado());
      const head=async()=>({... (await estado()).head});
      const snapshot=async corte=>corte?core.historico(corte):estado();
      function almacenHijo(nombre){
        const get=async()=>{const h=I.hijo((await estado()).s,nombre);need(h,'Interior inexistente: '+nombre);return h;};
        return {
          async readAfter(from=ALM.emptyHead()) { const h=await get(),next=I.headDe(h.s);ALM.checkHead(from);need(h.s.cuts[from.count]===from.cutHash,'Historia interior sustituida o retrocedió');const anexos=h.anexos.slice(from.count).map(a=>a.slice());ALM.checkSuffix(from,next,anexos);return {head:next,annexes:anexos};},
          async commit(expected,anexos,next){need(anexos.length>0,'Anexo vacío');ALM.checkSuffix(expected,next,anexos);const origen='interior-'+await huella([nombre,expected,next]);try{await core.transaccion([{op:'anexar',nombre,expected,next,anexos}],origen);return true;}catch(e){if(e.code==='CHILD_CONFLICT')return false;throw e;}}
        };
      }
      const abrir=nombre=>ambito(almacenHijo(nombre),[...ruta,nombre]);
      // Simular en un almacén privado, devolver solamente un sufijo con ambas cabezas.
      async function preparar(nombre,fn){const dest=almacenHijo(nombre),snap=await dest.readAfter(),temp=N.memoria();if(snap.annexes.length)need(await temp.commit(ALM.emptyHead(),snap.annexes,snap.head),'Preparación inválida');const h=ambito(temp,[...ruta,nombre]);await fn(h);const {head:next,annexes}=await temp.readAfter(snap.head);need(annexes.length,'No hay extensión preparada');return {op:'anexar',nombre,expected:snap.head,next,anexos:annexes};}
      async function consultaRuta({trayectorias=[],geometrias=[],pregunta,corte}){const {s}=await snapshot(corte);let g=s;for(const n of trayectorias){const h=I.hijo(g,n);need(h,'Interior inexistente: '+n);g=h.s;}g=I.geo(g,geometrias);if(geometrias.length)need(!['cabeza','cortes','recibos','interiores'].includes(pregunta.op),'Geometría interior no tiene historia propia');const r=I.preguntarBase(g,pregunta);need(r!==undefined,'Pregunta estructural desconocida');return structuredClone(r);}
      return {ruta:ruta.slice(),api,core,head,abrir,preparar,consultaRuta,
        montar:(nombre,origen)=>core.transaccion([{op:'montar',nombre}],origen),
        transaccion:core.transaccion,
        recuperar:async()=>{const estructural=await core.recuperar(),ambiente=await api.recuperar();return {estructural,ambiente};},
        exportar:core.exportar,
        async importarBiblioteca(origenId,fuente,corte,nombres,origen){need(A&&typeof origenId==='string'&&origenId,'Biblioteca requiere ambiente e identidad');const exacto=await fuente.corteHistorico(corte),funciones=await fuente.api.extraerFunciones(nombres,exacto);return api.importar({funciones,bibliotecas:{[origenId]:{id:origenId,...exacto}}},origen);},
        async extraer(nombre,corte){const h=I.hijo((await snapshot(corte)).s,nombre);need(h,'Interior inexistente');return ALM.concatAnnexes(h.anexos);},
        async corteHistorico(corte){return {...(await core.historico(corte)).head};}
      };
    }
    return ambito(store);
  }
  // Puerto de Kernel: read debe entregar el prefijo fijado por head, no la actualidad implícita.
  function adaptarKernel(puerto,id){need(puerto&&['head','read','appendCAS'].every(k=>typeof puerto[k]==='function'),'Puerto de continuidad incompleto');return {
    async readAfter(from=ALM.emptyHead()){const head=ALM.checkHead(await puerto.head(id));need(from.count<=head.count,'Historia retrocedió');const xs=await puerto.read(id,{desde:from,corte:head});const annexes=xs.map(a=>new Uint8Array(a));ALM.checkSuffix(from,head,annexes);return {head,annexes};},
    async commit(expected,anexos,next){need(anexos.length>0,'Anexo vacío');ALM.checkSuffix(expected,next,anexos);const r=await puerto.appendCAS(id,{expected,anexos:anexos.map(a=>a.slice()),next});need(typeof r==='boolean','CAS remoto inválido');return r;}
  };}
  // Cada nodo es un corte exacto de una historia nombrada. No fusionar por cantidad.
  async function cortes(solicitados,resolver,modo='closure'){
    need(['closure','exact'].includes(modo),'Modo de cortes inválido');const key=x=>JSON.stringify([x.id,x.cutHash,x.count,x.size]),pedido=new Map(solicitados.map(x=>[key(x),x])),hechos=new Map(),activos=new Set(),faltan=[];
    async function visitar(x){need(typeof x.id==='string'&&x.id,'Identidad de trayectoria requerida');ALM.checkHead(x);const k=key(x);if(hechos.has(k))return;need(!activos.has(k),'Ciclo de dependencias');activos.add(k);const h=await resolver(x.id);need(h,'Trayectoria no disponible: '+x.id);await h.corteHistorico(x);const deps=await h.api.preguntar({op:'filas',tabla:'§Dependencia',corte:x});for(const d of deps){const y={id:d.id,count:d.count,size:d.size,cutHash:d.cutHash};if(modo==='exact'&&!pedido.has(key(y)))faltan.push(y);await visitar(y);}activos.delete(k);hechos.set(k,{id:x.id,count:x.count,size:x.size,cutHash:x.cutHash});}
    for(const x of solicitados)await visitar(x);return {completo:!faltan.length,faltan:[...new Map(faltan.map(x=>[key(x),x])).values()],orden:[...hechos.values()]};
  }
  return {conectar,adaptarKernel,cortes};
})();
