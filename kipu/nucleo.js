'use strict';
// Kipu · Núcleo constitutivo 1.0.0
// CONSERVA y CONSTITUYE. No ejecuta nada de ninguna aplicación: no evalúa expresiones, no ejecuta código,
// no conoce contratos. Sabe: tablas, entidades y vectores tipados; dos efectos (asignar, sumar); árboles
// genéricos con símbolos internados por primera aparición; anexos sellados, cortes derivados, CAS por cabeza.
// Su único vocabulario reflexivo es §Dimension (qué clase y álgebra tendrá un vector cuando aparezca).
// Interpretar y ejecutar pertenece al AMBIENTE que la trayectoria declara (ver ambiente.js).
const Nucleo = (() => {
  const { Writer, Reader, need } = Qipu.K2P, { cat } = Qipu.K4B, ALM = AlmacenTrayectoria;
  const TIPO = 65101, RECURSIVO = 65102, DIM = '§Dimension';
  const CLASES = ['texto', 'natural', 'entero', 'booleano', 'referencia', 'arbol', 'codigo'];
  const [TXT, NAT, INT, BOO, REF, ARB, COD] = [0, 1, 2, 3, 4, 5, 6];
  const ENC = new TextEncoder(), DEC = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  const unhex = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
  const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  const stable = x => Array.isArray(x) ? x.map(stable) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, stable(x[k])])) : x;
  const safe = x => (need(Number.isSafeInteger(x), 'Entero fuera de dominio seguro'), x);

  // ───────── Geometría ─────────
  const cero = () => ({ tables: [], tix: new Map(), sym: [], six: new Map(), count: 0, batches: 0, size: 0, hijos: new Map(), geos: new Map(), receipts: new Map(), cuts: ['0'.repeat(64)], escritas: [] });
  const copiarGeometria = s => ({tables:s.tables.map(t=>({...t,ents:t.ents.slice(),eix:new Map(t.eix),vecs:t.vecs.map(v=>({...v,values:new Map(v.values)})),vix:new Map(t.vix)})),tix:new Map(s.tix),sym:s.sym.slice(),six:new Map(s.six)});
  // Una extensión exclusivamente interior comparte la geometría inalterada del padre.
  const clonar = (s, geometria=true) => ({...s,...(geometria?copiarGeometria(s):{}),hijos:new Map(s.hijos),geos:new Map(s.geos),receipts:new Map(s.receipts),cuts:s.cuts.slice(),escritas:s.escritas.slice()});
  const tabla = (g, n) => { const i = g.tix.get(n); return i === undefined ? null : g.tables[i]; };
  const vector = (t, n) => { const i = t?.vix.get(n); return i === undefined ? null : t.vecs[i]; };
  function posicion(g, tn, e) { const t = tabla(g, tn); if (!t || e === null || e === undefined) return -1;
    if (typeof e === 'number') return Number.isSafeInteger(e) && e >= 0 && e < t.ents.length ? e : -1; return t.eix.get(e) ?? -1; }
  const almacenado = (g, tn, i, d) => { const v = vector(tabla(g, tn), d); return v && v.values.has(i) ? v.values.get(i) : null; };
  function fila(g, tn, i) { const t = tabla(g, tn), o = Object.create(null); for (const v of t.vecs) if (v.values.has(i)) o[v.name] = v.values.get(i); return o; }
  const filas = (g, tn) => { const t = tabla(g, tn); return t ? t.ents.map((e, i) => ({ e, i, v: fila(g, tn, i) })) : []; };
  function declaradas(g) { const m = new Map();
    for (const { v } of filas(g, DIM)) if (v.tabla && v.nombre && CLASES.includes(v.clase))
      m.set(v.tabla + '\0' + v.nombre, { clase: CLASES.indexOf(v.clase), algebra: v.algebra === 'contador' ? 1 : 0, destino: v.destino ?? null });
    return m; }

  // ───────── Árboles genéricos: listas, símbolos (internados), naturales, enteros, booleanos, nulo ─────────
  // El núcleo sabe qué es un árbol; no qué significa. El ambiente le da significado.
  const internar = (g, s) => { if (!g.six.has(s)) { need(ENC.encode(s).length <= 4096, 'Símbolo demasiado largo'); g.six.set(s, g.sym.length); g.sym.push(s); } };
  function validarArbol(x, depth = 0, cnt = { n: 0 }) { need(depth < 256 && ++cnt.n < 100000, 'Árbol demasiado grande');
    if (Array.isArray(x)) x.forEach(y => validarArbol(y, depth + 1, cnt));
    else need(x === null || typeof x === 'string' || typeof x === 'boolean' || Number.isSafeInteger(x), 'Nodo de árbol inválido'); }
  const bit = (w, x) => w.parts.push(x ? '1' : '0');
  function escribirArbol(w, g, x) {
    if (Array.isArray(x)) { w.n(0); w.n(x.length, 6); for (const y of x) escribirArbol(w, g, y); }
    else if (typeof x === 'string') { w.n(1); const i = g.six.get(x); if (i !== undefined) { bit(w, 1); w.n(i, 6); } else { bit(w, 0); w.text(x); internar(g, x); } }
    else if (typeof x === 'number') { if (x >= 0) { w.n(2); w.n(x, 6); } else { w.n(3); w.n(-x, 6); } }
    else if (typeof x === 'boolean') { w.n(4); w.n(+x); } else w.n(5);
  }
  function leerArbol(r, g, depth = 0) { need(depth < 256, 'Árbol demasiado profundo'); const k = r.n();
    if (k === 0) { const n = r.n(6); need(n <= 100000, 'Lista demasiado larga'); const out = []; for (let j = 0; j < n; j++) out.push(leerArbol(r, g, depth + 1)); return out; }
    if (k === 1) { if (r.take(1) === 1n) { const i = r.n(6); need(i < g.sym.length, 'Símbolo inexistente'); return g.sym[i]; }
      const s = r.text(); need(!g.six.has(s), 'Símbolo redundante'); internar(g, s); return s; }
    if (k === 2) return r.n(6); if (k === 3) return -r.n(6); if (k === 4) { const b = r.n(); need(b <= 1, 'Booleano inválido'); return !!b; }
    need(k === 5, 'Nodo desconocido'); return null; }
  const internarArbol = (g, x) => { if (Array.isArray(x)) x.forEach(y => internarArbol(g, y)); else if (typeof x === 'string') internar(g, x); };

  function validarValor(clase, x, g, destino) {
    if (clase === TXT) need(typeof x === 'string' && x.length > 0 && ENC.encode(x).length <= 4096, 'Texto inválido');
    else if (clase === NAT) need(Number.isSafeInteger(x) && x >= 0, 'Natural inválido');
    else if (clase === INT) need(Number.isSafeInteger(x), 'Entero inválido');
    else if (clase === BOO) need(typeof x === 'boolean', 'Booleano inválido');
    else if (clase === REF) need(posicion(g, destino, x) === x, 'Referencia inexistente a ' + destino);
    else if (clase === ARB) validarArbol(x);
    else if (clase === COD) need(typeof x === 'string' && x.length > 0, 'Código inválido');
    else throw Error('Clase desconocida'); }
  const compatibleAlgebra = (clase, algebra) => need((algebra === 0 || algebra === 1) && (algebra !== 1 || clase === NAT || clase === INT), 'Álgebra incompatible con clase');
  const claseDe = x => typeof x === 'string' ? TXT : typeof x === 'boolean' ? BOO : Number.isSafeInteger(x) ? (x >= 0 ? NAT : INT) : Array.isArray(x) ? ARB : need(false, 'Valor sin clase');

  // Un efecto. Lo usan igual la planificación, la codificación y el recorrido.
  function aplicar(g, rec, marcas) {
    if (rec.op === 'asignar') {
      let ti = g.tix.get(rec.t); if (ti === undefined) { ti = g.tables.length; need(ti < 65536 && typeof rec.t==='string' && rec.t && !rec.t.includes('\0') && ENC.encode(rec.t).length <= 200, 'Tabla inválida');
        g.tables.push({ name: rec.t, ents: [], eix: new Map(), vecs: [], vix: new Map() }); g.tix.set(rec.t, ti); }
      const t = g.tables[ti]; let i = typeof rec.e === 'number' ? rec.e : t.eix.get(rec.e);
      if (i === undefined) { need(typeof rec.e === 'string' && rec.e && !rec.e.includes('\0') && ENC.encode(rec.e).length <= 200, 'Identidad inválida'); i = t.ents.length; t.ents.push(rec.e); t.eix.set(rec.e, i); }
      need(i >= 0 && i < t.ents.length, 'Entidad inexistente');
      let v = vector(t, rec.d);
      if (!v) { need(rec.meta && typeof rec.d==='string' && rec.d && !rec.d.includes('\0') && ENC.encode(rec.d).length <= 200, 'Vector nuevo sin clase'); const decl = declaradas(g).get(rec.t + '\0' + rec.d);
        if (decl) need(decl.clase === rec.meta.clase && decl.algebra === rec.meta.algebra && decl.destino === (rec.meta.destino ?? null), 'Vector contradice su declaración: ' + rec.d);
        compatibleAlgebra(rec.meta.clase, rec.meta.algebra);
        v = { name: rec.d, clase: rec.meta.clase, algebra: rec.meta.algebra, destino: rec.meta.destino ?? null, values: new Map() }; t.vix.set(rec.d, t.vecs.length); t.vecs.push(v); }
      validarValor(v.clase, rec.v, g, v.destino); if (v.clase === ARB) internarArbol(g, rec.v);
      v.values.set(i, rec.v); marcar(marcas, rec.t, i, rec.d);
    } else if (rec.op === 'sumar') {
      const t = tabla(g, rec.t), v = vector(t, rec.d), i = posicion(g, rec.t, rec.e);
      need(t && v && i >= 0, 'Coordenada inexistente'); need(v.algebra === 1, 'Solo un contador admite sumar: ' + rec.d); need(v.values.has(i), 'Contador sin valor');
      compatibleAlgebra(v.clase, v.algebra); const n = safe(v.values.get(i) + rec.v); if (v.clase === NAT) need(n >= 0, 'Contador negativo: ' + rec.d); validarValor(v.clase, n, g, v.destino); v.values.set(i, n); marcar(marcas, rec.t, i, rec.d);
    } else throw Error('Efecto desconocido');
    g.count++;
  }
  function marcar(m, t, i, d) { if (!m) return; if (!m.filas.has(t)) m.filas.set(t, new Set()); m.filas.get(t).add(i); m.celdas.add(t + '\0' + i + '\0' + d); }

  // ───────── Codificación (referencias mixtas: índice si existe, nombre en la primera aparición) ─────────
  function refEscribir(w, ix, len, name) { if (typeof name === 'number') { need(name < len, 'Índice inexistente'); bit(w, 1); w.n(name, 6); return; }
    const i = ix.get(name); if (i !== undefined) { bit(w, 1); w.n(i, 6); } else { bit(w, 0); w.text(name); } }
  function refLeer(r, list, ix) { if (r.take(1) === 1n) { const i = r.n(6); need(i < list.length, 'Referencia inexistente'); return i; }
    const name = r.text(); need(!ix.has(name), 'Nombre redundante'); return name; }
  function escribirValor(w, g, clase, x) { if (clase === TXT || clase === COD) w.text(x); else if (clase === NAT || clase === REF) w.n(x, 6);
    else if (clase === INT) { w.n(x < 0 ? 1 : 0); w.n(Math.abs(x), 6); } else if (clase === BOO) w.n(+x); else escribirArbol(w, g, x); }
  function leerValor(r, g, clase) { if (clase === TXT || clase === COD) return r.text(); if (clase === NAT || clase === REF) return r.n(6);
    if (clase === INT) { const s = r.n(), m = r.n(6); return s ? -m : m; } if (clase === BOO) { const x = r.n(); need(x <= 1, 'Booleano inválido'); return !!x; } return leerArbol(r, g); }
  function codificar(g0, recs, compacto = false) { const g = clonar(g0), w = new Writer(); w.n(recs.length, 6);
    for (let j=0;j<recs.length;j++) { const rec=recs[j];
      const t0=tabla(g,rec.t), v0=vector(t0,rec.d), i0=posicion(g,rec.t,rec.e);
      if(compacto && rec.op==='asignar' && v0 && v0.clase!==ARB && i0>=0){
        let k=j+1, last=i0; while(k<recs.length){const a=recs[k], i=posicion(g,a.t,a.e);if(a.op!=='asignar'||a.t!==rec.t||a.d!==rec.d||i<=last)break;last=i;k++;}
        if(k-j>=3){w.n(2);w.n(g.tix.get(rec.t),6);w.n(t0.vix.get(rec.d),6);w.n(k-j,6);last=-1;
          for(let l=j;l<k;l++){const a=recs[l],i=posicion(g,a.t,a.e);w.n(i-last-1,6);escribirValor(w,g,v0.clase,a.v);aplicar(g,a,null);last=i;}j=k-1;continue;}
      }
      if (rec.op === 'asignar') { w.n(0); refEscribir(w, g.tix, g.tables.length, rec.t); const t = tabla(g, rec.t);
        refEscribir(w, t?.eix ?? new Map(), t?.ents.length ?? 0, rec.e); const v = vector(t, rec.d); refEscribir(w, t?.vix ?? new Map(), t?.vecs.length ?? 0, rec.d);
        let clase = v?.clase; if (!v) { clase = rec.meta.clase; w.n(clase); bit(w, rec.meta.algebra); if (clase === REF) w.text(rec.meta.destino); }
        escribirValor(w, g, clase, rec.v);
      } else { const t = tabla(g, rec.t); w.n(1); w.n(g.tix.get(rec.t), 6); w.n(posicion(g, rec.t, rec.e), 6); w.n(t.vix.get(rec.d), 6); w.n(rec.v < 0 ? 1 : 0); w.n(Math.abs(rec.v), 6); }
      aplicar(g, rec, null); }
    return w.bytes(); }
  function decodificar(g, bytes, marcas, compacto = false) { const r = new Reader(bytes), n = r.n(6);
    for (let j = 0; j < n; j++) { const tag = r.n(); let rec;
      if (tag === 0) { const ti = refLeer(r, g.tables, g.tix), tname = typeof ti === 'number' ? g.tables[ti].name : ti, t = tabla(g, tname);
        const ei = refLeer(r, t?.ents ?? [], t?.eix ?? new Map()), di = refLeer(r, t?.vecs ?? [], t?.vix ?? new Map());
        let meta = null, clase; if (typeof di === 'number') clase = t.vecs[di].clase;
        else { clase = r.n(); need(clase < CLASES.length, 'Clase inválida'); meta = { clase, algebra: Number(r.take(1)), destino: clase === REF ? r.text() : null }; }
        rec = { op: 'asignar', t: tname, e: ei, d: typeof di === 'number' ? t.vecs[di].name : di, meta, v: leerValor(r, g, clase) };
      } else if (tag === 1) { const t = g.tables[r.n(6)]; need(t, 'Tabla inexistente'); const e = r.n(6), di = r.n(6); need(t.vecs[di], 'Vector inexistente');
        const s = r.n(), m = r.n(6); rec = { op: 'sumar', t: t.name, e, d: t.vecs[di].name, v: s ? -m : m };
      } else if(tag===2&&compacto){const t=g.tables[r.n(6)];need(t,'Tabla inexistente');const v=t.vecs[r.n(6)], cantidad=r.n(6);need(v&&v.clase!==ARB&&cantidad>=3&&cantidad<=n-j,'Columna inválida');let i=-1;for(let l=0;l<cantidad;l++){i+=r.n(6)+1;need(i<t.ents.length,'Posición de columna inválida');aplicar(g,{op:'asignar',t:t.name,e:i,d:v.name,v:leerValor(r,g,v.clase)},marcas);}j+=cantidad-1;continue;
      } else throw Error('Efecto desconocido');
      aplicar(g, rec, marcas); }
    r.finish(); }

  // T65102: envolvente estructural. TLV explícito; 0 local compacto, 1 montar, 2 extender hijo.
  // El nombre local se conserva al montar; en extensión se utiliza su posición estable.
  const u32=n=>{need(Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff,'Longitud inválida');const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b;};
  const blob=b=>cat(u32(b.length),b);
  const headDe=s=>({count:s.batches,size:s.size,cutHash:s.cuts.at(-1)});
  const nombreHijo=n=>need(typeof n==='string'&&n.length>0&&!n.includes('\0')&&ENC.encode(n).length<=200&&DEC.decode(ENC.encode(n))===n,'Nombre interior inválido');
  function hijo(g,n){return g.hijos.get(n);}
  // Geometría interior: coordenadas locales, sin historia/cabeza propia. Se copia solo la ruta intervenida.
  function geo(g,ruta){for(const n of ruta){g=g.geos.get(n)?.s;need(g,'Geometría interior inexistente');}return g;}
  function modificarGeo(g,ruta,fn){if(!ruta.length){fn(g);return;}const [n,...resto]=ruta,h=g.geos.get(n);need(h,'Geometría interior inexistente');const s=clonar(h.s);modificarGeo(s,resto,fn);g.geos.set(n,{...h,s});}
  function abrirGeo(g,ruta,n){nombreHijo(n);modificarGeo(g,ruta,x=>{need(!x.geos.has(n),'Geometría ya constituida');x.geos.set(n,{nombre:n,posicion:x.geos.size,s:cero()});});}
  function posicionesGeo(g,ruta){need(Array.isArray(ruta)&&ruta.length<=64,'Ruta geométrica inválida');return cat(u32(ruta.length),...ruta.map(n=>{const h=g.geos.get(n);need(h,'Geometría interior inexistente');g=h.s;return u32(h.posicion);}));}
  function nombresGeo(g,num){const n=num();need(n<=64,'Ruta geométrica demasiado profunda');const ruta=[];for(let i=0;i<n;i++){const h=[...g.geos.values()][num()];need(h,'Posición geométrica inexistente');ruta.push(h.nombre);g=h.s;}return ruta;}

  function montar(g,n){nombreHijo(n);need(!g.hijos.has(n),'Interior ya constituido');g.hijos.set(n,{nombre:n,posicion:g.hijos.size,s:cero(),anexos:[]});}
  async function extenderHijo(g,n,a,validar,depth){const h=hijo(g,n);need(h,'Interior inexistente');const s=await extender(h.s,a,validar,depth+1);g.hijos.set(n,{...h,s,anexos:[...h.anexos,a.slice()]});}
  async function leerMixto(g,bytes,marcas,validar,depth){let p=0,local=false;const take=n=>{need(n<=bytes.length-p,'Envolvente truncada');const b=bytes.subarray(p,p+n);p+=n;return b;};const num=()=>new DataView(take(4).slice().buffer).getUint32(0);const data=()=>take(num());const n=num();need(n>0&&n<=bytes.length-p,'Operaciones interiores inválidas');
    for(let i=0;i<n;i++){const tag=take(1)[0];if(tag===0){if(!local){Object.assign(g,copiarGeometria(g));local=true;}decodificar(g,data(),marcas,true);}else if(tag===1)montar(g,DEC.decode(data()));else if(tag===2){const name=[...g.hijos.keys()][num()];need(name!==undefined,'Posición interior inexistente');await extenderHijo(g,name,data(),validar,depth);}else if(tag===3){const ruta=nombresGeo(g,num),n=DEC.decode(data());need(ruta.length<64,'Profundidad geométrica excedida');abrirGeo(g,ruta,n);marcas.celdas.add('§GeometriaInterior\0'+ruta.join('/')+'\0*');}else if(tag===4){const ruta=nombresGeo(g,num),b=data();need(ruta.length>0,'Ruta interior requerida');const key=JSON.stringify(ruta),m=marcas.geos.get(key)?.m??{filas:new Map(),celdas:new Set()};modificarGeo(g,ruta,x=>decodificar(x,b,m,true));marcas.geos.set(key,{ruta,m});marcas.celdas.add('§GeometriaInterior\0'+ruta.join('/')+'\0*');}else throw Error('Operación interior desconocida');}need(p===bytes.length,'Residuo de envolvente');}
  async function escribirMixto(s,ops,validar){const g=clonar(s,false), partes=[];let local=false;for(const o of ops){if(o.op==='local'){if(!local){Object.assign(g,copiarGeometria(g));local=true;}const recs=await o.plan(g);const b=codificar(g,recs,true);partes.push(Uint8Array.of(0),blob(b));decodificar(g,b,null,true);}else if(o.op==='montar'){montar(g,o.nombre);partes.push(Uint8Array.of(1),blob(ENC.encode(o.nombre)));}else if(o.op==='anexar'){const h=hijo(g,o.nombre);need(h,'Interior inexistente');need(o.expected&&o.next,'Se requieren ambas cabezas interiores');if(!ALM.sameHead(headDe(h.s),o.expected)){const e=Error('Corte interior cambió');e.code='CHILD_CONFLICT';throw e;}need(Array.isArray(o.anexos)&&o.anexos.length,'Sufijo interior vacío');for(const raw of o.anexos){const a=new Uint8Array(raw);await extenderHijo(g,o.nombre,a,validar,0);partes.push(Uint8Array.of(2),u32(h.posicion),blob(a));}need(ALM.sameHead(headDe(hijo(g,o.nombre).s),o.next),'Cabeza interior candidata inválida');}else if(o.op==='abrirGeo'){const ruta=o.ruta??[];need(ruta.length<64,'Profundidad geométrica excedida');const r=posicionesGeo(g,ruta);abrirGeo(g,ruta,o.nombre);partes.push(Uint8Array.of(3),r,blob(ENC.encode(o.nombre)));}else if(o.op==='geo'){need(o.ruta?.length>0,'Ruta interior requerida');const r=posicionesGeo(g,o.ruta),x=geo(g,o.ruta),b=codificar(x,await o.plan(x),true);modificarGeo(g,o.ruta,y=>decodificar(y,b,null,true));partes.push(Uint8Array.of(4),r,blob(b));}else throw Error('Operación mixta desconocida');}
    // Cada operación de extensión puede incluir varios anexos. El contador describe los TLV, no las intenciones.
    const n=ops.reduce((k,o)=>k+(o.op==='anexar'?o.anexos.length:1),0);need(n>0,'Transacción vacía');return cat(u32(n),...partes);}

  function validarDimensiones(g){for (const {v} of filas(g,DIM)) { need(typeof v.tabla==='string'&&v.tabla&&typeof v.nombre==='string'&&v.nombre&&CLASES.includes(v.clase),'Declaración de dimensión inválida'); need(v.algebra===undefined||v.algebra==='asignacion'||v.algebra==='contador','Álgebra desconocida'); const clase=CLASES.indexOf(v.clase), algebra=v.algebra==='contador'?1:0; compatibleAlgebra(clase,algebra); if(clase===REF)need(typeof v.destino==='string'&&v.destino,'Referencia sin destino'); const real=vector(tabla(g,v.tabla),v.nombre); if(real)need(real.clase===clase&&real.algebra===algebra&&real.destino===(v.destino??null),'Declaración contradice vector constituido'); }}
  // ───────── Recorrido: el ambiente puede aportar un validador (nivel total y determinista) ─────────
  async function extender(s, anexo, validar, depth=0) {
    need(depth<=64,'Profundidad física interior excedida');const f = await Qipu.K5B.read(anexo, 0); need((f.t === TIPO || f.t===RECURSIVO) && f.end === anexo.length, 'Anexo de otra gramática');
    const b = f.body, n = b[0]; need(n > 0 && b.length >= 33 + n, 'Origen truncado');
    const origin = DEC.decode(b.slice(1, 1 + n)); need(/^[A-Za-z0-9_.:-]{1,100}$/.test(origin),'Origen inválido'); need(!s.receipts.has(origin), 'Origen duplicado en historia');
    const g = clonar(s,f.t===TIPO), marcas = { filas: new Map(), celdas: new Set(), geos:new Map() };
    if(f.t===TIPO)decodificar(g,b.subarray(33+n),marcas);else await leerMixto(g,b.subarray(33+n),marcas,validar,depth);
    validarDimensiones(g);for(const {ruta,m} of marcas.geos.values()){const x=geo(g,ruta);validarDimensiones(x);if(validar){let old=null;try{old=geo(s,ruta);}catch{}await validar(x,m.filas,old);}}
    if (validar) await validar(g, marcas.filas, s);
    const cut = hex(await sha(cat(unhex(s.cuts.at(-1)), anexo)));
    g.receipts.set(origin, { origin, huella: hex(b.slice(1 + n, 33 + n)), posicion: s.batches, efectos: g.count - s.count, bytes: anexo.length, antes: s.cuts.at(-1), despues: cut });
    g.batches = s.batches + 1; g.size=s.size+anexo.length; g.cuts.push(cut); g.escritas.push(marcas.celdas); return g; }
  async function recorrer(raw, validar) { raw = new Uint8Array(raw); let s = cero(), p = 0;
    while (p < raw.length) { const f = await Qipu.K5B.read(raw, p); s = await extender(s, raw.slice(p, f.end), validar); p = f.end; } return s; }
  // Celdas escritas entre dos cortes de la MISMA historia (para conjuntos de lectura).
  function escritasDesde(base, s) { need(s.cuts[base.batches] === base.cuts.at(-1), 'Historia sustituida');
    const out = new Set(); for (let k = base.batches; k < s.batches; k++) for (const c of s.escritas[k]) out.add(c); return out; }

  // ───────── Primitiva de asignación (ausencia no es asignación; sin novedad, sin efecto) ─────────
  function planAsignar(g, emit, tn, e, dn, valor, forzada) {
    if (valor === null || valor === undefined) return;
    const v0 = vector(tabla(g, tn), dn), m = v0 ?? declaradas(g).get(tn + '\0' + dn) ?? { clase: forzada ?? claseDe(valor), algebra: 0, destino: null };
    if (m.clase === REF && typeof valor === 'string') { const p = posicion(g, m.destino, valor); need(p >= 0, `«${valor}» no existe en ${m.destino}`); valor = p; }
    const i = posicion(g, tn, e); if (i >= 0 && v0 && v0.values.has(i) && JSON.stringify(v0.values.get(i)) === JSON.stringify(valor)) return;
    emit({ op: 'asignar', t: tn, e: i >= 0 ? i : e, d: dn, meta: v0 ? null : { clase: m.clase, algebra: m.algebra, destino: m.destino ?? null }, v: valor }); }
  function emisor(s) { const g = clonar(s), recs = []; return { g, recs, emit: rec => { aplicar(g, rec, null); recs.push(rec); } }; }
  const asignaciones = lista => s => { const E = emisor(s); for (const a of lista) planAsignar(E.g, E.emit, a.tabla, a.entidad, a.dimension, a.valor, a.clase === undefined ? undefined : CLASES.indexOf(a.clase)); return E.recs; };

  // ───────── Preguntas que no requieren interpretación ─────────
  function mostrar(g, tn, i) { const t = tabla(g, tn), o = Object.assign(Object.create(null),{ entidad: t.ents[i], posicion: i });
    for (const v of t.vecs) if (v.values.has(i)) o[v.name] = v.clase === REF ? tabla(g, v.destino).ents[v.values.get(i)] : v.values.get(i); return o; }
  function preguntarBase(g, q) {
    switch (q.op) {
      case 'tablas': return g.tables.map(t => ({ tabla: t.name, reflexiva: t.name.startsWith('§'), filas: t.ents.length,
        dimensiones: t.vecs.map(v => ({ nombre: v.name, clase: CLASES[v.clase], algebra: v.algebra ? 'contador' : 'asignacion', destino: v.destino ?? undefined })) }));
      case 'filas': { const t = tabla(g, q.tabla); return t ? t.ents.map((_, i) => mostrar(g, q.tabla, i)) : []; }
      case 'fila': { const i = posicion(g, q.tabla, q.entidad); return i < 0 ? null : mostrar(g, q.tabla, i); }
      case 'vector': { const v = vector(tabla(g, q.tabla), q.dimension); return v ? [...v.values].sort((a, b) => a[0] - b[0]) : []; }
      case 'cabeza': return { anexos: g.batches, efectos: g.count, corte: g.cuts.at(-1) };
      case 'cortes': return g.cuts.slice();
      case 'geometrias': return [...g.geos.values()].map(h=>({nombre:h.nombre,posicion:h.posicion}));
      case 'interiores': return [...g.hijos.values()].map(h=>({nombre:h.nombre,posicion:h.posicion,head:headDe(h.s)}));
      case 'recibos': return [...g.receipts.values()];
    }
    return undefined; }

  // ───────── API constitutiva ─────────
  // escribir(planificar, origen, intencion): planificar(estado) → efectos; se reintenta sobre la cabeza nueva si el CAS pierde.
  function api(store, { validar } = {}) {
    let cache = null, cola = Promise.resolve(), bloqueada=null;
    const enCola = fn => { const p = cola.then(fn); cola = p.catch(() => {}); return p; };
    function suspender(e){bloqueada=e.message;const x=Error('RECOVERY_REQUIRED: '+bloqueada,{cause:e});x.code='RECOVERY_REQUIRED';return x;}
    function guard(){if(bloqueada){const e=Error('RECOVERY_REQUIRED: '+bloqueada);e.code='RECOVERY_REQUIRED';throw e;}}
    async function adquirir(base=null,seleccion=-1){const from=base?.head??ALM.emptyHead(),{head,annexes}=await store.readAfter(from);ALM.checkSuffix(from,head,annexes);let s=base?.s??cero(),elegido=s.batches===seleccion?s:null;for(const a of annexes){s=await extender(s,a,validar);if(s.batches===seleccion)elegido=s;}need(ALM.sameHead(headDe(s),head),'Corte derivado no coincide con la cabeza');return {head,s,annexes,elegido};}
    async function estado(){guard();try{const x=await adquirir(cache);cache={head:x.head,s:x.s};return cache;}catch(e){throw suspender(e);}}
    async function recuperar(){try{const anterior=cache?.head??null,x=await adquirir();const relacion=!anterior?'inicial':ALM.sameHead(anterior,x.head)?'igual':x.s.cuts[anterior.count]===anterior.cutHash?'extension':'sustitucion';cache={head:x.head,s:x.s};bloqueada=null;return {anterior,head:{...x.head},relacion};}catch(e){throw suspender(e);}}
    async function completo(seleccion=-1){guard();try{const x=await adquirir(null,seleccion);if(cache)need(x.s.cuts[cache.head.count]===cache.head.cutHash,'Historia sustituida');return x;}catch(e){throw suspender(e);}}
    async function historico(corte){guard();need(corte&&Number.isSafeInteger(corte.count)&&corte.count>=0&&/^[0-9a-f]{64}$/.test(corte.cutHash),'Corte histórico inválido');const x=await completo(corte.count);need(x.s.cuts[corte.count]===corte.cutHash,'Corte histórico no reconocido');const s=x.elegido;if(corte.size!==undefined)need(corte.size===s.size,'Tamaño histórico inválido');return {head:headDe(s),s,anexos:x.annexes.slice(0,corte.count)};}
    async function escribir(planificar, origen, intencion, mixto=false) {
      need(typeof origen === 'string' && /^[A-Za-z0-9_.:-]{1,100}$/.test(origen), 'Origen inválido');
      const huella = await sha(ENC.encode(JSON.stringify(stable(intencion))));
      for (let k = 0; k < 20; k++) { const { head, s } = await estado(), viejo = s.receipts.get(origen);
        if (viejo) { need(viejo.huella === hex(huella), 'Mismo origen con otra intención'); return { ...viejo, repetido: true }; }
        const recs = await planificar(s, k), o = ENC.encode(origen);let tipo=TIPO,b;
        if(mixto){tipo=RECURSIVO;b=await escribirMixto(s,recs,validar);}else{b=codificar(s,recs);if(recs.some((r,i)=>i>=2&&r.op==='asignar'&&recs.slice(i-2,i).every(x=>x.op==='asignar'&&x.t===r.t&&x.d===r.d))){const c=codificar(s,recs,true);if(c.length+9<b.length){tipo=RECURSIVO;b=cat(u32(1),Uint8Array.of(0),blob(c));}}}
        const anexo = await Qipu.K5B.seal(tipo, cat(Uint8Array.of(o.length), o, huella, b));
        const next = await extender(s, anexo, validar), nh = headDe(next);
        if (await store.commit(head, [anexo], nh)) { cache = { head: nh, s: next }; return { ...next.receipts.get(origen), repetido: false }; } }
      throw Error('Conflicto de escritura persistente'); }
    const uuid = () => (globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random()).replace(/[^A-Za-z0-9-]/g, '');
    // El adaptador traduce la transacción expresiva; el núcleo valida todos los hijos antes del CAS exterior.
    const transaccion=(ops,origen=uuid())=>enCola(async()=>{const copia=structuredClone(ops),intencion=[];for(const o of copia){if(o.op==='local'||o.op==='geo')intencion.push({op:o.op,ruta:o.ruta,asignaciones:o.asignaciones});else if(o.op==='montar'||o.op==='abrirGeo')intencion.push(o);else if(o.op==='anexar'){const hs=[];for(const a of o.anexos)hs.push(hex(await sha(new Uint8Array(a))));intencion.push({op:o.op,nombre:o.nombre,expected:o.expected,next:o.next,huellas:hs});}else throw Error('Operación mixta desconocida');}return escribir(()=>copia.map(o=>o.op==='local'||o.op==='geo'?{...o,plan:asignaciones(o.asignaciones)}:o),origen,{transaccion:intencion},true);});
    return { enCola, estado, escribir, uuid, transaccion,
      recuperar:()=>enCola(recuperar), historico:c=>enCola(()=>historico(c)),
      asignar: (lista, origen = uuid()) => enCola(() => escribir(asignaciones(lista), origen, { asignar: lista })),
      preguntar: q => enCola(async () => { const r = preguntarBase((q.corte?await historico(q.corte):await estado()).s, q); need(r !== undefined, 'Pregunta que requiere un ambiente: ' + q.op); return structuredClone(r); }),
      exportar: (corte=null) => enCola(async () => {guard();try{const x=corte?await historico(corte):await completo();return ALM.concatAnnexes(x.anexos??x.annexes);}catch(e){if(corte||e.code==='RECOVERY_REQUIRED')throw e;throw suspender(e);}}) }; }

  async function restaurar(store, raw, validar) { raw = new Uint8Array(raw); const annexes = []; let p = 0, s = cero();
    while (p < raw.length) { const f = await Qipu.K5B.read(raw, p); const a = raw.slice(p, f.end); s = await extender(s, a, validar); annexes.push(a); p = f.end; }
    need(annexes.length > 0, 'Trayectoria vacía');
    need(await store.commit(ALM.emptyHead(), annexes, { count: s.batches, size: raw.length, cutHash: s.cuts.at(-1) }), 'Destino no vacío'); }

  return { api, recorrer, restaurar, escritasDesde, memoria: ALM.memory, abrir: ALM.open, CLASES, DIM, TIPO, RECURSIVO,
    interno: { tabla, vector, posicion, almacenado, fila, filas, mostrar, preguntarBase, planAsignar, emisor, asignaciones, clonar, declaradas, need, safe, headDe, hijo, geo } };
})();
