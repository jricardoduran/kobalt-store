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
