globalThis.window=globalThis;
/* Qipu K2P: natural canónico, MSB primero. Independiente de entidades. */
'use strict';
window.Qipu = window.Qipu || {};
Qipu.K2P = (() => {
  const need = (ok,msg='K2P inválido') => {if(!ok) throw Error(msg);};
  function encode(n,w=4){need(Number.isSafeInteger(n)&&n>=0,'Natural fuera de dominio');need(Number.isInteger(w)&&w>=1&&w<=8,'Perfil W inválido');const b=n.toString(2),k=b.length;need(k<=2**w,'Natural fuera del perfil');return (k-1).toString(2).padStart(w,'0')+b;}
  class Writer {
    constructor(){this.parts=[];}
    n(n,w=4){this.parts.push(encode(n,w));return this;}
    text(s){need(typeof s==='string','Texto requerido');const b=new TextEncoder().encode(s);need(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b)===s,'Unicode no válido');this.n(b.length,6);for(const x of b)this.parts.push(x.toString(2).padStart(8,'0'));return this;}
    bytes(){let s=this.parts.join('');s=s.padEnd(Math.ceil(s.length/8)*8,'0');return Uint8Array.from(s.match(/.{8}/g)||[],x=>parseInt(x,2));}
  }
  class Reader {
    constructor(bytes){this.b=bytes;this.p=0;}
    take(k){need(this.p+k<=this.b.length*8,'Campo truncado');let n=0n;for(let j=0;j<k;j++,this.p++)n=(n<<1n)|BigInt((this.b[this.p>>3]>>(7-(this.p&7)))&1);return n;}
    n(w=4){const k=Number(this.take(w))+1;need(k<=53,'Natural fuera del dominio seguro');const n=Number(this.take(k));need(n.toString(2).length===k,'Natural no canónico');return n;}
    text(){const k=this.n(6);need(k<=Math.floor((this.b.length*8-this.p)/8),'Texto truncado');const b=new Uint8Array(k);for(let j=0;j<k;j++)b[j]=Number(this.take(8));return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b);}
    finish(){const k=this.b.length*8-this.p;need(k<8&&this.take(k)===0n,'Padding no canónico');}
  }
  return {encode,Writer,Reader,need};
})();

;
/* K4B: W8 | L (k bytes) | B | H256. H compromete dominio + encabezado + B. */
'use strict';
Qipu.K4B = (()=>{
 const {need}=Qipu.K2P, MAX=1048576;
 const cat=(...parts)=>{const b=new Uint8Array(parts.reduce((a,p)=>a+p.length,0));let i=0;for(const p of parts){b.set(p,i);i+=p.length;}return b;};
 const domain=s=>new TextEncoder().encode(s+'\0');
 const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 const hash=async b=>{need(globalThis.crypto?.subtle,'Web Crypto no disponible: abra en localhost o HTTPS');return new Uint8Array(await crypto.subtle.digest('SHA-256',b));};
 function lengthBytes(n){need(Number.isInteger(n)&&n>=0&&n<=MAX,'Longitud fuera de límite');let k=n<=255?1:n<=65535?2:3;const a=new Uint8Array(k+1);a[0]=k-1;for(let j=k;j>0;j--){a[j]=n&255;n=Math.floor(n/256);}return a;}
 async function seal(body,prefix=new Uint8Array(),d='QIPU-K4B-1'){need(body instanceof Uint8Array,'Cuerpo binario requerido');const p=cat(prefix,lengthBytes(body.length),body);return cat(p,await hash(cat(domain(d),p)));}
 async function read(bytes,offset=0,prefixSize=0,d='QIPU-K4B-1'){
  need(Number.isSafeInteger(offset)&&offset>=0&&offset<=bytes.length,'Offset inválido');const start=offset;let p=offset+prefixSize;need(p<bytes.length,'Encabezado truncado');const k=bytes[p++]+1;need(k<=4&&p+k<=bytes.length,'Ancho inválido o truncado');let n=0;for(let j=0;j<k;j++)n=n*256+bytes[p++];need(n<=MAX&&lengthBytes(n)[0]===k-1,'Longitud no canónica');const end=p+n,stop=end+32;need(stop<=bytes.length,'Registro truncado');const h=await hash(cat(domain(d),bytes.subarray(start,end)));need(equal(h,bytes.subarray(end,stop)),'Hash no coincide');return {prefix:bytes.slice(start,start+prefixSize),body:bytes.slice(p,end),end:stop,hash:h};
 }
 return {seal,read,cat,equal,MAX};
})();

;
/* K5B: composición de reconocimiento T16 con K4B; dominio separado. */
'use strict';
Qipu.K5B=(()=>{const {need}=Qipu.K2P;return {
 async seal(t,b){need(Number.isInteger(t)&&t>=0&&t<=65535,'Tratamiento inválido');return Qipu.K4B.seal(b,Uint8Array.of(t>>8,t&255),'QIPU-K5B-1');},
 async read(b,p=0){const r=await Qipu.K4B.read(b,p,2,'QIPU-K5B-1');return {...r,t:r.prefix[0]*256+r.prefix[1]};}
};})();

;
'use strict';
// Almacén físico independiente. No conoce Qipu, codecs, productos ni vectores.
// En v3: head y chunks son una sola transacción. Solo se escribe en [count,next.count).
const AlmacenTrayectoria=(()=>{
 const need=(ok,message)=>{if(!ok)throw Error(message);};
 const hash=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)); // solo migración v2
 const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
 // PERSISTENCIA. Contrato interno append-only: readAfter(head), commit(head, anexos, next).
 // La cabeza es una materialización reconstruible del corte, NO una nueva autoridad.
 const emptyHead=()=>({count:0,size:0,cutHash:'0'.repeat(64)});
 const sameHead=(a,b)=>a.count===b.count&&a.size===b.size&&a.cutHash===b.cutHash;
 function checkHead(h){need(h&&Number.isSafeInteger(h.count)&&h.count>=0&&Number.isSafeInteger(h.size)&&h.size>=0&&/^[0-9a-f]{64}$/.test(h.cutHash),'Cabeza inválida');if(!h.count)need(sameHead(h,emptyHead()),'Cabeza vacía incoherente');return h;}
 function checkSuffix(from,head,annexes){checkHead(from);checkHead(head);need(Array.isArray(annexes),'Anexos inválidos');need(head.count>=from.count&&head.size>=from.size,'Historia retrocedió');need(annexes.length===head.count-from.count&&annexes.every(a=>a instanceof Uint8Array&&a.length>0)&&annexes.reduce((n,a)=>n+a.length,0)===head.size-from.size,'Sufijo físico incoherente');if(!annexes.length)need(sameHead(from,head),'Cabeza divergente');}
 function checkAppend(from,annexes,next){need(annexes.length>0,'Anexo vacío');checkSuffix(from,next,annexes);}
 function concatAnnexes(annexes){const b=new Uint8Array(annexes.reduce((n,a)=>n+a.length,0));let p=0;for(const a of annexes){b.set(a,p);p+=a.length;}return b;}
 // El almacén v3 no interpreta comercio ni vuelve a calcular hashes. Solo el motor validado
 // construye next. put() en posiciones no constituidas y actualización de cabeza pertenecen a la misma transacción.
 function memory(){let head=emptyHead(),chunks=[],metrics={reads:0,readAnnexes:0,readBytes:0,commits:0};
  const readAfter=async(from=emptyHead())=>{const h={...head};need(from.count<=h.count,'Historia retrocedió');const annexes=chunks.slice(from.count).map(x=>x.slice());checkSuffix(from,h,annexes);metrics.reads++;metrics.readAnnexes+=annexes.length;metrics.readBytes+=h.size-from.size;return {head:h,annexes};};
  return {readAfter,load:async()=>concatAnnexes((await readAfter()).annexes),commit:async(from,annexes,next)=>{checkAppend(from,annexes,next);if(!sameHead(head,from))return false;const copies=annexes.map(x=>x.slice());for(const a of copies)chunks.push(a);head={...next};metrics.commits++;return true;},metrics:()=>({...metrics})};}
 function validName(name){need(typeof name==='string'&&name.trim()&&name.length<=100,'Nombre de trayectoria inválido');}
 function dbOpen(dbName,upgrade){return new Promise((res,rej)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>upgrade(r.result);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('Apertura IndexedDB bloqueada'));});}
 // Lectores de migración, deliberadamente sin escritura.
 async function openLegacy(name){validName(name);const db=await dbOpen('kipu-arquitecto-trayectorias-lab-v1',d=>d.createObjectStore('trayectorias'));return {load:()=>new Promise((res,rej)=>{const tx=db.transaction('trayectorias'),r=tx.objectStore('trayectorias').get(name);tx.oncomplete=()=>res(r.result??new Uint8Array());tx.onabort=()=>rej(tx.error??Error('Lectura abortada'));}),close:()=>db.close()};}
 async function openV2(name){validName(name);const db=await dbOpen('kipu-vectorial-append-v2',d=>{d.createObjectStore('heads');d.createObjectStore('chunks');});return {load:async()=>{const {h,chunks}=await new Promise((res,rej)=>{const tx=db.transaction(['heads','chunks']),h=tx.objectStore('heads').get(name),r=tx.objectStore('chunks').getAll(IDBKeyRange.bound([name,0],[name,Number.MAX_SAFE_INTEGER]));tx.oncomplete=()=>res({h:h.result,chunks:r.result});tx.onabort=()=>rej(tx.error??Error('Lectura abortada'));});const raw=concatAnnexes(chunks);need((h?.size??0)===raw.length&&(h?.count??0)===chunks.length,'Índice v2 incoherente');if(h)need(h.hash===hex(await hash(raw)),'Hash v2 incoherente');return raw;},close:()=>db.close()};}
 async function open(name){validName(name);const db=await dbOpen('kipu-vectorial-append-v3',d=>{d.createObjectStore('heads');d.createObjectStore('chunks');});const metrics={reads:0,readAnnexes:0,readBytes:0,commits:0};
  function readAfter(from=emptyHead()){checkHead(from);return new Promise((res,rej)=>{const tx=db.transaction(['heads','chunks']),hr=tx.objectStore('heads').get(name);let head,annexes=[],failure;hr.onsuccess=()=>{try{head=checkHead(hr.result??emptyHead());need(from.count<=head.count,'Historia retrocedió');if(from.count<head.count){const r=tx.objectStore('chunks').openCursor(IDBKeyRange.bound([name,from.count],[name,head.count-1]));r.onsuccess=()=>{try{const c=r.result;if(c){need(c.key[1]===from.count+annexes.length,'Frontera física discontinua');annexes.push(c.value);c.continue();}}catch(e){failure=e;tx.abort();}};}}catch(e){failure=e;tx.abort();}};tx.oncomplete=()=>{try{checkSuffix(from,head,annexes);metrics.reads++;metrics.readAnnexes+=annexes.length;metrics.readBytes+=head.size-from.size;res({head,annexes});}catch(e){rej(e);}};tx.onabort=()=>rej(failure??tx.error??Error('Lectura abortada'));});}
  function commit(from,annexes,next){checkAppend(from,annexes,next);return new Promise((res,rej)=>{const tx=db.transaction(['heads','chunks'],'readwrite'),heads=tx.objectStore('heads'),r=heads.get(name);let won=false,failure;r.onsuccess=()=>{try{const current=checkHead(r.result??emptyHead());if(!sameHead(current,from))return;const os=tx.objectStore('chunks');annexes.forEach((a,i)=>os.put(a.slice(),[name,from.count+i]));heads.put({...next},name);won=true;}catch(e){failure=e;tx.abort();}};tx.oncomplete=()=>{if(won)metrics.commits++;res(won);};tx.onabort=()=>rej(failure??tx.error??Error('Escritura abortada'));});}
  return {readAfter,commit,load:async()=>concatAnnexes((await readAfter()).annexes),metrics:()=>({...metrics}),close:()=>db.close()};}
 return {emptyHead,sameHead,checkHead,checkSuffix,concatAnnexes,memory,open,openLegacy,openV2};
})();

;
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

;
'use strict';
// Kipu · Ambiente «kipu-js-2» 1.0.0
// RECONSTRUYE y EJECUTA lo que la trayectoria constituye. El núcleo conserva; este ambiente interpreta.
// Una trayectoria declara el ambiente que necesita (§Ambiente). Si no es compatible, su geometría sigue
// legible, pero la aplicación no se reconstruye: la autocontención es RELATIVA a un ambiente.
// Garantías, no lenguajes:
//   · evaluación declarativa     → expresiones parciales y composición: validación y planificación
//   · determinista por contrato  → derivados JavaScript puros (sin reloj, azar ni E/S): lectura
//   · libre                      → componentes JavaScript: solo planificación; quedan sus efectos
const Ambiente = (() => {
  const PERFIL = 'kipu-js-2', LEGADO = 'kipu-js-1', LENGUAJE = 'ECMAScript', ABI = 'consultar-v1';
  const META = { AMB: '§Ambiente', DER: '§Derivado', RES: '§Restriccion', CON: '§Contrato', ARG: '§Argumento', VAR: '§Variable', GUA: '§Guarda', EFE: '§Efecto', COM: '§Componente', APP: '§Aplicacion', FUN: '§Funcion', SRC: '§Fuente', BIB:'§Biblioteca', DEP:'§Dependencia' };
  let K = null; const I = () => K.interno;

  // ───────── Expresiones ─────────
  const OPS = { texto: ['T'], nat: ['n'], bool: ['b'], ent: ['i'], nulo: [], arg: ['T'], dim: ['T'], var: ['T'], celda: ['T', 'N', 'T'],
    si: ['N', 'N', 'N'], suma: ['N', 'N'], resta: ['N', 'N'], mult: ['N', 'N'], div: ['N', 'N'], menor: ['N', 'N'], menorIgual: ['N', 'N'],
    igual: ['N', 'N'], y: ['N', 'N'], o: ['N', 'N'], no: ['N'], existe: ['N'], coalesce: ['N', 'N'], concat: ['N', 'N'], sumaDe: ['T', 'N', 'N'],
    contar: ['T', 'N'], entidad: [], yo: [], externo: ['N'], existeEntidad: ['T', 'N'], posicion: ['T', 'N'] };
  const ENCODER = new TextEncoder();
  const huellaFuente = async codigo => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', ENCODER.encode(codigo))), x=>x.toString(16).padStart(2,'0')).join('');
  const need = (c, m) => { if (!c) throw Error(m); };
  function compilar(x) {
    if (x === null) return ['nulo']; if (typeof x === 'boolean') return ['bool', x]; if (typeof x === 'string') return ['texto', x];
    if (typeof x === 'number') { need(Number.isSafeInteger(x), 'Número no entero'); return x >= 0 ? ['nat', x] : ['ent', x]; }
    if (Array.isArray(x) && x[0] === 'llamar') { need(typeof x[1] === 'string' && x[1], 'Nombre de función requerido'); return ['llamar', x[1], ...x.slice(2).map(compilar)]; }
    need(Array.isArray(x) && Object.hasOwn(OPS, x[0]), 'Expresión inválida: ' + JSON.stringify(x));
    const [op, ...a] = x, sig = OPS[op];
    if (op === 'y' || op === 'o') { need(a.length >= 2, op + ' requiere 2 o más operandos'); return a.map(compilar).reduce((p, q) => [op, p, q]); }
    need(a.length === sig.length, `Aridad de ${op}: ${sig.length}`);
    return [op, ...sig.map((k, j) => k === 'N' ? compilar(a[j]) : (need(typeof a[j] === 'string' && a[j], `${op} espera un nombre`), a[j]))]; }
  function descompilar(n){const [op,...a]=n;if(['texto','nat','ent','bool'].includes(op))return a[0];if(op==='nulo')return null;if(op==='llamar')return [op,a[0],...a.slice(1).map(descompilar)];const sig=OPS[op];need(sig,'Operación desconocida');return [op,...a.map((x,i)=>sig[i]==='N'?descompilar(x):x)];}
  function nombresLlamados(n,out){if(!Array.isArray(n))return;if(n[0]==='llamar')out.add(n[1]);for(const a of n.slice(1))nombresLlamados(a,out);}
  function extraerFunciones(g,nombres){exigirCompatible(g);const M=motor(g),out=Object.create(null),vistos=new Set();function visitar(n){if(Object.hasOwn(ESCALAR,n)||vistos.has(n))return;vistos.add(n);const f=M.functions.get(n);need(f,'Función no constituida: '+n);const def={argumentos:f.argumentos};if(f.expresion){const deps=new Set();nombresLlamados(f.expresion,deps);for(const d of deps)visitar(d);def.expresion=descompilar(f.expresion);}else{def.codigo=codigoDe(g,f);for(const d of f.depende??[])visitar(d);def.depende=f.depende??[];}out[n]=def;}for(const n of nombres)visitar(n);return structuredClone(out);}
  const verdad = v => v === true;
  // Una sola realización de las operaciones escalares, compartida por árboles y JavaScript.
  const arit = (op,a,b) => { if (a === null || b === null) return null; need(Number.isSafeInteger(a)&&Number.isSafeInteger(b),'Aritmética sobre no enteros'); return op==='div' ? (b===0?null:Math.floor(a/b)) : I().safe(op==='suma'?a+b:op==='resta'?a-b:a*b); };
  const comparar = (op,a,b) => { if(a===null||b===null)return null; need(typeof a===typeof b,'Comparación de clases distintas'); return op==='menor'?a<b:a<=b; };
  const ESCALAR = Object.freeze({ min:(a,b)=>a===null||b===null?null:I().safe(Math.min(I().safe(a),I().safe(b))), max:(a,b)=>a===null||b===null?null:I().safe(Math.max(I().safe(a),I().safe(b))), abs:a=>a===null?null:I().safe(Math.abs(I().safe(a))), ...Object.fromEntries(['suma','resta','mult','div'].map(op=>[op,(a,b)=>arit(op,a,b)])), ...Object.fromEntries(['menor','menorIgual'].map(op=>[op,(a,b)=>comparar(op,a,b)])), igual:(a,b)=>a===b, existe:a=>a!==null, coalesce:(a,b)=>a===null?b:a, no:a=>!verdad(a), concat:(a,b)=>a===null||b===null?null:String(a)+String(b) });
  const marcaTabla = (env,t) => env.L?.add(t);
  const marcaFila = (env,t,i) => env.L?.add(i<0?t:t+'\0'+i);
  const algebra = (g,env) => Object.freeze({...ESCALAR, llamar:(nombre,args=[])=>llamar(g,nombre,args,env), consultar:q=>structuredClone(preguntar(g,q,env))});
  function llamar(g,nombre,args,env={}) {
    if(Object.hasOwn(ESCALAR,nombre)){need(Array.isArray(args)&&args.length===ESCALAR[nombre].length,'Aridad de función: '+nombre);return ESCALAR[nombre](...args);}
    const f=motor(g).functions.get(nombre); need(f,'Función no constituida: '+nombre); need(Array.isArray(args)&&args.length===f.argumentos.length,'Aridad de función: '+nombre);
    const stack=env.funcStack??new Set(); need(!stack.has(nombre),'Ciclo entre funciones: '+nombre); stack.add(nombre);
    const e={...env, args:Object.fromEntries(f.argumentos.map((a,i)=>[a,args[i]])),funcStack:stack};
    try { if(f.expresion)return evaluar(g,f.expresion,e); need(!env.soloDeclarativo,'Invariante no puede depender de JavaScript');
      const resultado=funcionPura(codigoDe(g,f))(structuredClone(args),q=>structuredClone(preguntar(g,q,e)),algebra(g,e),MATH,...PROHIBIDOS);
      need(resultado===null||typeof resultado==='string'||typeof resultado==='boolean'||Number.isSafeInteger(resultado),'Resultado de función fuera de clase'); return resultado;
    } finally { stack.delete(nombre); }
  }
  function evaluar(g, node, env) {
    const [op, ...p] = node, E = n => evaluar(g, n, env), { posicion, tabla, safe } = I();
    switch (op) {
      case 'texto': case 'nat': case 'bool': case 'ent': return p[0];
      case 'nulo': return null;
      case 'arg': return env.args && Object.hasOwn(env.args, p[0]) && env.args[p[0]] !== undefined ? env.args[p[0]] : null;
      case 'var': need(env.vars && Object.hasOwn(env.vars, p[0]), 'Variable no definida: ' + p[0]); return env.vars[p[0]];
      case 'dim': need(env.self, 'dim() sin fila'); return celda(g, env.self.t, env.self.i, p[0], env);
      case 'celda': { const i = posicion(g, p[0], E(p[1])); marcaFila(env,p[0],i); return i < 0 ? null : celda(g, p[0], i, p[2], env); }
      case 'llamar': return llamar(g,p[0],p.slice(1).map(E),env);
      case 'si': return verdad(E(p[0])) ? E(p[1]) : E(p[2]);
      case 'suma': case 'resta': case 'mult': case 'div': return ESCALAR[op](E(p[0]), E(p[1]));
      case 'menor': case 'menorIgual': return ESCALAR[op](E(p[0]), E(p[1]));
      case 'igual': return ESCALAR.igual(E(p[0]),E(p[1]));
      case 'y': return verdad(E(p[0])) && verdad(E(p[1]));
      case 'o': return verdad(E(p[0])) || verdad(E(p[1]));
      case 'no': return ESCALAR.no(E(p[0]));
      case 'existe': return ESCALAR.existe(E(p[0]));
      case 'coalesce': { const a = E(p[0]); return a !== null ? a : E(p[1]); }
      case 'concat': return ESCALAR.concat(E(p[0]),E(p[1]));
      case 'sumaDe': case 'contar': { marcaTabla(env,p[0]); const t = tabla(g, p[0]); let acc = 0; if (!t) return 0; const outer = [...(env.outer ?? []), env.self];
        for (let i = 0; i < t.ents.length; i++) { const e2 = { ...env, self: { t: p[0], i }, outer };
          if (!verdad(evaluar(g, op === 'contar' ? p[1] : p[2], e2))) continue; if (op === 'contar') acc++; else { const v = evaluar(g, p[1], e2); if (v !== null) acc = ESCALAR.suma(acc,v); } }
        return acc; }
      case 'entidad': need(env.self, 'entidad() sin fila'); return tabla(g, env.self.t).ents[env.self.i];
      case 'yo': need(env.self, 'yo() sin fila'); return env.self.i;
      case 'externo': { const o = env.outer ?? []; need(o.length && o.at(-1), 'externo() sin fila exterior'); return evaluar(g, p[0], { ...env, self: o.at(-1), outer: o.slice(0, -1) }); }
      case 'existeEntidad': { const i=posicion(g,p[0],E(p[1])); marcaFila(env,p[0],i); return i>=0; }
      case 'posicion': { const i = posicion(g, p[0], E(p[1])); marcaFila(env,p[0],i); return i < 0 ? null : i; }
    }
    throw Error('Operación no evaluable: ' + op); }

  // ───────── Derivados JavaScript: deterministas por contrato ─────────
  // Sin reloj, azar, E/S ni acceso al almacén; reciben la fila y una lectura de celdas. Sin escritura posible.
  const MATH = Object.freeze(Object.fromEntries(Object.getOwnPropertyNames(Math).filter(k => k !== 'random').map(k => [k, Math[k]])));
  const compilados = new Map(), NO_DET = ['Date', 'performance', 'crypto', 'setTimeout', 'setInterval', 'fetch', 'indexedDB', 'XMLHttpRequest'];
  const prohibido = n => new Proxy(function () {}, { get: () => { throw Error(`Derivado no determinista: ${n} no está disponible`); },
    apply: () => { throw Error(`Derivado no determinista: ${n} no está disponible`); }, construct: () => { throw Error(`Derivado no determinista: ${n} no está disponible`); } });
  const PROHIBIDOS = NO_DET.map(prohibido);
  function funcionPura(codigo) { if (!compilados.has(codigo)) compilados.set(codigo, new Function('fila', 'celda', 'algebra', '__M', ...NO_DET,
    '"use strict";const Math=__M,globalThis=undefined,window=undefined,self=undefined,Nucleo=undefined,Ambiente=undefined,AlmacenTrayectoria=undefined,Qipu=undefined;' +
    'return (\n' + codigo + '\n)(fila, celda, algebra);')); return compilados.get(codigo); }
  function celda(g, tn, i, dim, env = {}) {
    marcaFila(env,tn,i); const der = motor(g).derived.get(tn + '\0' + dim);
    if (!der) return I().almacenado(g, tn, i, dim);
    const key = tn + '\0' + dim + '\0' + i, stack = env.stack ?? new Set(); need(!stack.has(key), 'Ciclo entre derivados: ' + dim); stack.add(key);
    try {
      if (der.expresion) return evaluar(g, der.expresion, { ...env, self: { t: tn, i }, stack });
      need(!env.soloDeclarativo,'Invariante no puede depender de JavaScript');
      const leer = (t, e, d) => { const j = I().posicion(g, t, e); marcaFila(env,t,j); return j < 0 ? null : structuredClone(celda(g, t, j, d, { ...env, stack })); };
      const v = funcionPura(codigoDe(g,der))(Object.freeze(structuredClone(I().mostrar(g, tn, i))), leer, algebra(g,{...env,stack}), MATH, ...PROHIBIDOS);
      need(v === null || v === undefined || typeof v === 'string' || typeof v === 'boolean' || Number.isSafeInteger(v), `Derivado ${dim}: resultado fuera de clase`);
      return v ?? null;
    } finally { stack.delete(key); } }

  // ───────── Motor de la aplicación: proyección de sus tablas reflexivas ─────────
  function definicion(v) { if(v.modo==='fuente')return {...v, expresion:undefined}; if(v.modo==='directo')return {...v,expresion:undefined,fuente:undefined}; if(v.modo==='expresion')return {...v,codigo:undefined,fuente:undefined}; return v; }
  function codigoDe(g,def) { if(!def.fuente)return def.codigo; need(/^[0-9a-f]{64}$/.test(def.fuente)&&Number.isSafeInteger(def.partes)&&def.partes>0,'Referencia a fuente inválida'); const parts=[];
    for(let i=0;i<def.partes;i++){const pos=I().posicion(g,META.SRC,def.fuente+'.'+i); need(pos>=0,'Fuente incompleta'); const c=I().almacenado(g,META.SRC,pos,'codigo'); need(typeof c==='string','Fuente incompleta'); parts.push(c); } return parts.join(''); }
  const cacheMotor = new WeakMap();
  function motor(g) {
    const c = cacheMotor.get(g); if (c && c.count === g.count) return c.M; const { filas } = I();
    const M = { derived: new Map(), constraints: new Map(), contracts: new Map(), components: new Map(), functions: new Map(), ambiente: null };
    M.ambiente = filas(g, META.AMB).find(r => r.e === 'principal')?.v ?? null;
    for (const { v } of filas(g, META.DER)) if (v.tabla && v.nombre && (v.expresion || v.codigo || v.fuente)) M.derived.set(v.tabla + '\0' + v.nombre, definicion(v));
    for (const { v } of filas(g, META.RES)) if (v.condicion && v.activo !== false) { if (!M.constraints.has(v.tabla)) M.constraints.set(v.tabla, []); M.constraints.get(v.tabla).push({ cond: v.condicion, msg: v.mensaje ?? 'Restricción' }); }
    for (const { e, v } of filas(g, META.CON)) M.contracts.set(e, { nombre: e, descripcion: v.descripcion ?? '', args: [], vars: [], guards: [], effects: [] });
    const add = (tn, key) => { for (const { v } of filas(g, tn)) { const C = M.contracts.get(v.contrato); if (C && v.activo !== false) C[key].push(v); } };
    add(META.ARG, 'args'); add(META.VAR, 'vars'); add(META.GUA, 'guards'); add(META.EFE, 'effects');
    for (const C of M.contracts.values()) for (const k of ['args', 'vars', 'guards', 'effects']) C[k].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
    for (const { e, v } of filas(g, META.COM)) if (v.codigo || v.fuente) M.components.set(e, definicion(v));
    for (const {e,v} of filas(g,META.FUN)) M.functions.set(e,definicion(v));
    cacheMotor.set(g, { count: g.count, M }); return M; }
  const compatible = g => { const a = motor(g).ambiente; return !!a && (a.perfil === PERFIL || a.perfil === LEGADO) && a.lenguaje === LENGUAJE && a.abi === ABI; };
  const exigirCompatible = g => { const a = motor(g).ambiente;
    need(a, 'La trayectoria no declara su ambiente (§Ambiente): se puede leer, no reconstruir');
    need(compatible(g), `Ambiente incompatible: la trayectoria pide «${a.perfil}/${a.lenguaje}/${a.abi}», este ambiente es «${PERFIL}/${LENGUAJE}/${ABI}»`); };

  // Validación del ambiente: invariantes sobre el estado candidato completo, sin JS particular.
  async function validar(g, filasTocadas, anterior) {
    if(filasTocadas.has(META.SRC)) for(const i of filasTocadas.get(META.SRC)) { const e=I().tabla(g,META.SRC).ents[i]; const j=anterior?I().posicion(anterior,META.SRC,e):-1; if(j>=0)need(I().almacenado(anterior,META.SRC,j,'codigo')===I().almacenado(g,META.SRC,i,'codigo'),'Fuente inmutable'); }
    if (!compatible(g)) return;
    const M=motor(g);
    for(const [tn,map] of [[META.COM,M.components],[META.DER,M.derived],[META.FUN,M.functions]]) if(filasTocadas.has(tn)||filasTocadas.has(META.AMB)) for(const def of map.values()) if(def.fuente) need(await huellaFuente(codigoDe(g,def))===def.fuente,'Huella de fuente no coincide');
    for(const [tn,cs] of M.constraints) { const t=I().tabla(g,tn); for(let i=0;i<(t?.ents.length??0);i++) for(const c of cs) need(verdad(evaluar(g,c.cond,{self:{t:tn,i},soloDeclarativo:true})),c.msg); }
  }

  // ───────── Planificación de contratos ─────────
  function validarArgumento(def, x) { if (x === undefined || x === null) { need(def.requerido !== true, 'Argumento requerido: ' + def.nombre); return; }
    const ok = { entidad: typeof x === 'string' && x.length > 0, texto: typeof x === 'string' && x.length > 0, natural: Number.isSafeInteger(x) && x >= 0, entero: Number.isSafeInteger(x), booleano: typeof x === 'boolean' }[def.clase];
    need(ok, `Argumento ${def.nombre}: se espera ${def.clase}`); }
  function invocarUno(E, call) { const g = E.g; need(call && typeof call.contrato === 'string', 'Invocación inválida');
    const C = motor(g).contracts.get(call.contrato); need(C, 'Contrato no constituido en esta trayectoria: ' + call.contrato); const args = call.args ?? {};
    for (const k of Object.keys(args)) need(C.args.some(a => a.nombre === k), `Argumento desconocido en ${C.nombre}: ${k}`);
    for (const a of C.args) validarArgumento(a, args[a.nombre]);
    const env = { args, vars: {} }; for (const v of C.vars) env.vars[v.nombre] = evaluar(g, v.expresion, env);
    for (const q of C.guards) need(verdad(evaluar(g, q.condicion, env)), q.mensaje ?? 'Guarda no satisfecha');
    for (const ef of C.effects) { const val = evaluar(g, ef.valor, env); if (val === null) continue; const e = evaluar(g, ef.entidad, env); need(e !== null, 'Efecto sin entidad');
      if (ef.tipo === 'asignar') I().planAsignar(g, E.emit, ef.tabla, e, ef.dimension, val);
      else if (ef.tipo === 'sumar') { need(Number.isSafeInteger(val), 'Sumar requiere entero'); if (val !== 0) E.emit({ op: 'sumar', t: ef.tabla, e: I().posicion(g, ef.tabla, e), d: ef.dimension, v: val }); }
      else throw Error('Tipo de efecto desconocido: ' + ef.tipo); } }
  const planInvocar = llamadas => s => { exigirCompatible(s); const E = I().emisor(s); for (const c of llamadas) invocarUno(E, c); return E.recs; };

  // ───────── Declaraciones: JSON externo → filas reflexivas (el JSON no entra en la trayectoria) ─────────
  function declarar(app) { const out = [], put = (t, e, vals) => { for (const [d, v] of Object.entries(vals)) if (v !== undefined && v !== null) out.push({ tabla: t, entidad: e, dimension: d, valor: v }); };
    const fuente=(t,e,x)=>{ if(x.fuente)put(t,e,{modo:'fuente',fuente:x.fuente,partes:x.partes}); else {put(t,e,{modo:'directo'}); out.push({tabla:t,entidad:e,dimension:'codigo',valor:x.codigo,clase:'codigo'});} };
    if (app.ambiente) put(META.AMB, 'principal', { perfil: app.ambiente.perfil, lenguaje: app.ambiente.lenguaje, abi: app.ambiente.abi });
    if (app.aplicacion) put(META.APP, 'aplicacion', app.aplicacion);
    for(const [id,v] of Object.entries(app.bibliotecas??{}))put(META.BIB,id,v);
    for(const [id,v] of Object.entries(app.dependencias??{}))put(META.DEP,id,v);
    for (const [t, dims] of Object.entries(app.dimensiones ?? {})) for (const [d, spec] of Object.entries(dims)) { const s = typeof spec === 'string' ? { clase: spec } : spec;
      put(K.DIM, `${t}.${d}`, { tabla: t, nombre: d, clase: s.clase === 'expresion' ? 'arbol' : s.clase, algebra: s.algebra ?? 'asignacion', destino: s.destino }); }
    for (const [t, ders] of Object.entries(app.derivados ?? {})) for (const [d, x] of Object.entries(ders)) {
      if (x && typeof x === 'object' && !Array.isArray(x) && (x.codigo || x.fuente)) { put(META.DER, `${t}.${d}`, { tabla: t, nombre: d, lee: x.lee }); fuente(META.DER,`${t}.${d}`,x); }
      else put(META.DER, `${t}.${d}`, { tabla: t, nombre: d, modo:'expresion', expresion: compilar(x) }); }
    for (const [t, rs] of Object.entries(app.restricciones ?? {})) rs.forEach((r, k) => put(META.RES, `${t}.${r.nombre ?? k}`, { tabla: t, condicion: compilar(r.condicion), mensaje: r.mensaje }));
    for (const [c, C] of Object.entries(app.contratos ?? {})) { put(META.CON, c, { nombre: c, descripcion: C.descripcion });
      Object.entries(C.argumentos ?? {}).forEach(([a, spec], k) => { const s = typeof spec === 'string' ? { clase: spec } : spec; put(META.ARG, `${c}.${a}`, { contrato: c, nombre: a, clase: s.clase, requerido: !!s.requerido, orden: k }); });
      Object.entries(C.variables ?? {}).forEach(([v, x], k) => put(META.VAR, `${c}.${v}`, { contrato: c, nombre: v, expresion: compilar(x), orden: k }));
      (C.guardas ?? []).forEach((q, k) => put(META.GUA, `${c}.${q.nombre ?? 'g' + k}`, { contrato: c, condicion: compilar(q.condicion), mensaje: q.mensaje, orden: q.orden ?? k }));
      (C.efectos ?? []).forEach((ef, k) => put(META.EFE, `${c}.${ef.nombre ?? 'e' + k}`, { contrato: c, orden: ef.orden ?? k, tipo: ef.tipo, tabla: ef.tabla, dimension: ef.dimension, entidad: compilar(ef.entidad), valor: compilar(ef.valor) })); }
    for (const [n, C] of Object.entries(app.componentes ?? {})) { put(META.COM, n, { descripcion: C.descripcion,reintento:C.reintento }); fuente(META.COM,n,C); }
    for(const [n,f] of Object.entries(app.funciones??{})) { need(!Object.hasOwn(ESCALAR,n),'Nombre de función nativa reservado'); need(Array.isArray(f.argumentos)&&f.argumentos.every(a=>typeof a==='string'&&a)&&new Set(f.argumentos).size===f.argumentos.length,'Argumentos de función inválidos'); put(META.FUN,n,{argumentos:f.argumentos,descripcion:f.descripcion,depende:f.depende}); if(f.codigo||f.fuente)fuente(META.FUN,n,f); else put(META.FUN,n,{modo:'expresion',expresion:compilar(f.expresion)}); }
    return out; }

  // ───────── Conjuntos de lectura (para componentes) ─────────
  // Las lecturas efectivas se propagan por expresiones, derivados y funciones.
  // Las definiciones vigentes forman parte del contexto: conservador por tabla reflexiva.
  function lecturasIniciales(){return new Set([...Object.values(META).filter(t=>t!==META.SRC),K.DIM]);}
  function intersecan(escritas, L) { if (L.has('*')) return escritas.size > 0;
    for (const c of escritas) { const [t, i] = c.split('\0'); if (L.has(t) || L.has(t + '\0' + i)) return true; } return false; }

  // ───────── Preguntas que requieren interpretación ─────────
  function filaCompleta(g, tn, i,env={}) { marcaFila(env,tn,i); const o = I().mostrar(g, tn, i); if (compatible(g)) for (const k of motor(g).derived.keys()) { const [t, d] = k.split('\0'); if (t === tn) o[d] = celda(g, tn, i, d,env); } return o; }
  function preguntar(g, q,env={}) { const { tabla, posicion, preguntarBase } = I(), M = motor(g);
    switch (q.op) {
      case 'filas': { marcaTabla(env,q.tabla); const t = tabla(g, q.tabla); return t ? t.ents.map((_, i) => filaCompleta(g, q.tabla, i,env)) : []; }
      case 'fila': { const i = posicion(g, q.tabla, q.entidad); marcaFila(env,q.tabla,i); return i < 0 ? null : q.derivados===false?I().mostrar(g,q.tabla,i):filaCompleta(g, q.tabla, i,env); }
      case 'celda': { const i=posicion(g,q.tabla,q.entidad); marcaFila(env,q.tabla,i); return i<0?null:q.derivados===false?I().almacenado(g,q.tabla,i,q.dimension):celda(g,q.tabla,i,q.dimension,env); }
      case 'fuente': { exigirCompatible(g); const def=q.tipo==='componente'?M.components.get(q.nombre):q.tipo==='derivado'?M.derived.get(q.tabla+'\0'+q.nombre):M.functions.get(q.nombre); need(def&&!def.expresion,'Fuente de JavaScript no disponible'); return {codigo:codigoDe(g,def),huella:def.fuente??null,partes:def.partes??1}; }
      case 'funciones': return { nativas:Object.keys(ESCALAR), constituidas:[...M.functions.keys()] };
      case 'contratos': return [...M.contracts.values()].map(C => ({ nombre: C.nombre, descripcion: C.descripcion, argumentos: C.args.map(a => ({ nombre: a.nombre, clase: a.clase, requerido: !!a.requerido })) }));
      case 'esquema': { const out = {}; for (const [k, d] of I().declaradas(g)) { const [t, n] = k.split('\0'); (out[t] ??= {})[n] = { clase: K.CLASES[d.clase], algebra: d.algebra ? 'contador' : 'asignacion', destino: d.destino ?? undefined }; }
        for (const [k, d] of M.derived) { const [t, n] = k.split('\0'); (out[t] ??= {})[n] = { clase: 'derivado', forma: d.expresion ? 'expresion' : 'javascript' }; } return out; }
      case 'componentes': return [...M.components.keys()];
      case 'ambiente': return { declarado: M.ambiente, este: { perfil: PERFIL, lenguaje: LENGUAJE, abi: ABI }, compatible: compatible(g) };
      case 'evaluar': exigirCompatible(g); return evaluar(g, compilar(q.expresion), { ...env,args: q.args ?? {} });
    }
    if(q.op==='vector')marcaTabla(env,q.tabla); else env.L?.add('*'); return preguntarBase(g, q); }

  // Ejecutor de componentes (planificación): frontera de contrato, no de seguridad (aislamiento real: Worker/SES).
  function ejecutorPorDefecto(codigo, entrada, consultar, algebra) {
    return new Function('entrada', 'consultar', 'algebra', '"use strict";const globalThis=undefined,window=undefined,self=undefined,indexedDB=undefined,fetch=undefined,' +
      'XMLHttpRequest=undefined,Nucleo=undefined,Ambiente=undefined,AlmacenTrayectoria=undefined,Qipu=undefined;return (\n' + codigo + '\n)(entrada, consultar, algebra);')(entrada, consultar, algebra); }

  // ───────── API completa sobre el núcleo ─────────
  function conectar(nucleo, store, opciones = {}) {
    K = nucleo; const core = K.api(store, { validar }), ejecutor = opciones.ejecutor ?? ejecutorPorDefecto, metricas = { ejecuciones: 0, reejecuciones: 0 };
    // Para fuentes extensas: partes UTF-8 sin dividir puntos de código, anexos independientes y activación final.
    async function prepararFuentes(app){
      const a=structuredClone(app), incorporadas=[], vistas=new Set(); let bytesInline=0;
      const defs=[...Object.values(a.componentes??{}),...Object.values(a.funciones??{}),...Object.values(a.derivados??{}).flatMap(x=>Object.values(x))];
      for(const d of defs) if(d&&typeof d==='object'&&typeof d.codigo==='string'){
        const codigo=d.codigo, bytes=ENCODER.encode(codigo); need(codigo.length>0,'Código vacío'); need(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)===codigo,'Unicode no válido');
        const h=await huellaFuente(codigo), partes=[];let trozo='',n=0;
        for(const c of codigo){const k=c.codePointAt(0),b=k<128?1:k<2048?2:k<65536?3:4;if(n+b>131072){partes.push(trozo);trozo='';n=0;}trozo+=c;n+=b;}if(trozo)partes.push(trozo);
        if(!vistas.has(h)) { vistas.add(h); const registros=partes.map((valor,i)=>({tabla:META.SRC,entidad:h+'.'+i,dimension:'codigo',valor,clase:'codigo'}));
          if(partes.length===1&&bytesInline+bytes.length<=262144){incorporadas.push(...registros);bytesInline+=bytes.length;}
          else for(let i=0;i<registros.length;i++){const lista=[registros[i]]; await core.escribir(I().asignaciones(lista),'src-'+h+'-'+i,{asignar:lista});}
        } delete d.codigo;d.fuente=h;d.partes=partes.length;
      }
      // El perfil nuevo declara las capacidades añadidas; el anterior se sigue leyendo.
      const anterior=motor((await core.estado()).s).ambiente; const solicitado=a.ambiente??anterior;
      if(solicitado?.perfil===LEGADO&&solicitado.lenguaje===LENGUAJE&&solicitado.abi===ABI&&(defs.length||Object.keys(a.funciones??{}).length)) a.ambiente={...solicitado,perfil:PERFIL};
      return {a,incorporadas};
    }
    const llamadas = x => Array.isArray(x) ? x : [x];
    return {
      importar: (app, origen = core.uuid()) => core.enCola(async () => { const {a,incorporadas}=await prepararFuentes(app); return core.escribir(I().asignaciones([...incorporadas,...declarar(a)]), origen, { importar: app }); }),
      asignar: core.asignar,
      invocar: (x, origen = core.uuid()) => core.enCola(() => core.escribir(planInvocar(llamadas(x)), origen, { invocar: llamadas(x) })),
      preview: x => core.enCola(async () => planInvocar(llamadas(x))((await core.estado()).s).map(r => ({ efecto: r.op, tabla: r.t, entidad: r.e, dimension: r.d, valor: r.v }))),
      // Componente: se ejecuta sobre un estado observado; si al consolidar la historia avanzó y lo escrito
      // toca lo que el componente LEYÓ, se vuelve a ejecutar sobre el estado nuevo; si no, sus invocaciones valen.
      ejecutar: (componente, entrada, origen = core.uuid()) => core.enCola(async () => {
        let base = null, lecturas = null, salida = null, ejec = 0, estricto=false;
        const plan = async s => { exigirCompatible(s);
          let rehacer = !base; if (!rehacer) { need(!estricto||base.cuts.at(-1)===s.cuts.at(-1),'Contexto cambió: componente sin reintento'); rehacer = intersecan(K.escritasDesde(base, s), lecturas)||(lecturas.has('*')&&base.batches!==s.batches); if (rehacer) metricas.reejecuciones++; }
          if (rehacer) { const C = motor(s).components.get(componente); need(C, 'Componente no constituido: ' + componente); estricto=C.reintento==='estricto'; need(++ejec <= 5, 'El componente no converge');
            base = s; lecturas = lecturasIniciales(); metricas.ejecuciones++;
            const env={L:lecturas}; const consultar = q => structuredClone(preguntar(s, q,env));
            salida = await ejecutor(codigoDe(s,C), structuredClone(entrada), consultar, algebra(s,env)); need(Array.isArray(salida), 'Un componente devuelve una lista de invocaciones'); }
          return planInvocar(salida)(s); };
        const r = await core.escribir(plan, origen, { componente, entrada }); return { ...r, ejecucionesComponente: ejec, lecturas: lecturas ? [...lecturas].map(x => x.replace('\0', '#')) : [] }; }),
      calcular: (nombre,args=[],corte=null)=>{const f=({s})=>{exigirCompatible(s);return structuredClone(llamar(s,nombre,args));};return corte?core.historico(corte).then(f):core.enCola(async()=>f(await core.estado()));},
      extraerFunciones: (nombres,corte)=>core.historico(corte).then(({s})=>extraerFunciones(s,nombres)),
      preguntar: q => q.corte?core.historico(q.corte).then(x=>structuredClone(preguntar(x.s,q))):core.enCola(async () => structuredClone(preguntar((await core.estado()).s, q))),
      recuperar: core.recuperar,
      historico: core.historico,
      exportar: core.exportar,
      metricas: () => ({ ...metricas }) }; }

  const usar = nucleo => { K = nucleo; return validar; };
  return { conectar, usar, validar, compilar, PERFIL, LENGUAJE, ABI, evaluarEn: (nucleo, s, x) => { K = nucleo; exigirCompatible(s); return evaluar(s, compilar(x), {}); } };
})();

;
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

;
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

;
'use strict';
// Compartido por semilla, worker, Service Worker y aplicación. No hay Cache Storage.
const Localidad=(()=>{
 const base=new URL('./',typeof document!=='undefined'?document.currentScript?.src||location.href:location.href);
 const scope=base.pathname.includes('/app/')?base.pathname.split('/app/')[0]+'/':base.pathname;
 const nombre='kobalt-topologia:'+scope;
 function db(){return new Promise((ok,no)=>{const r=indexedDB.open(nombre,1);r.onupgradeneeded=()=>{for(const s of ['material','version','meta','semilla'])r.result.createObjectStore(s);};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
 async function trans(stores,mode,fn){const d=await db();return new Promise((ok,no)=>{const t=d.transaction(stores,mode);let result;t.oncomplete=()=>{d.close();ok(result)};t.onabort=t.onerror=()=>{d.close();no(t.error||Error('Transacción abortada'))};try{fn(t,v=>result=v)}catch(e){t.abort();no(e)}});}
 const get=(s,k)=>trans([s],'readonly',(t,done)=>{const r=t.objectStore(s).get(k);r.onsuccess=()=>done(r.result)});
 const put=(s,k,v)=>trans([s],'readwrite',t=>t.objectStore(s).put(v,k));
 const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 const prefix=(a,b)=>{a=new Uint8Array(a);b=new Uint8Array(b);return a.length<=b.length&&a.every((x,i)=>x===b[i])};
 async function exacto(hash,b){if(await sha(b)!==hash)throw Error('Material incorrecto '+hash);await put('material',hash,b);const reread=await get('material',hash);if(!reread||await sha(reread)!==hash)throw Error('Material no persistido');return reread;}
 async function promover(v,expected){await trans(['meta','version'],'readwrite',t=>{const m=t.objectStore('meta'),r=m.get('actual');r.onsuccess=()=>{if((r.result??null)!==(expected??null)){t.abort();return}t.objectStore('version').put(v,v.id);m.put(v.id,'actual')}});return get('version',v.id)}
 const activo=async()=>{const id=await get('meta','actual');return id?get('version',id):null};
 return {get,put,sha,prefix,exacto,promover,activo,scope,nombre};
})();

;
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
