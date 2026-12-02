'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'afiliados/medusa'),mat=path.join(out,'materiales'),tmp=path.join(root,'.sync-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};


(async()=>{
 const shared=path.join(root,'laboratorio-topologia-estricta'),common=path.join(shared,'materiales');
 const oldJ='ac8ed67e6204a17152404890550d5b5b6ce60323e66775e29ad5afa52740765f';
 const original=fs.readFileSync(path.join(common,oldJ));assert.equal(hash(original),oldJ);let js=original.toString('utf8');
 const sync=get('experimentos/sync-longitudinal/sync.js');js=sync+'\n;\n'+js;
 function rep(a,b){assert(js.includes(a),a);js=js.replace(a,b)}
 // El transporte se invoca desde la misma operación de admisión comercial existente.
 rep("const bytes=await KipuRed.recibir(url);const digest=hex(await crypto.subtle.digest('SHA-256',bytes));if(old?.material.digest===digest)return {...old,mode:'IndexedDB · corte reconocido',persistent:true,warning:''};const saved=await promote({url,bytes,digest});", "const candidate=await KipuSync.adquirir(url,old?{bytes:old.material.bytes,head:old.head}:null,b=>recognize({bytes:b}));if(!candidate)return {...old,mode:'IndexedDB · corte reconocido',persistent:true,warning:''};const saved=await promote({url,bytes:candidate.bytes,digest:candidate.digest});");
 // Evitar reconocer de nuevo toda la trayectoria en cada tick. La referencia en RAM es
 // suficiente si el puntero persistido sigue siendo el mismo; si otro lector lo avanzó, releer.
 rep("async function local(){const v=await get('catalogo',await key());if(!v||v.version!==version)return null;return {...v,...await recognize(v.material),persistent:true};}", "let cacheLocal;async function local(){const v=await get('catalogo',await key());if(!v||v.version!==version)return null;if(cacheLocal?.material.digest===v.material.digest)return cacheLocal;return cacheLocal={...v,...await recognize(v.material),persistent:true};}");
 // En el perfil estricto vigente hay una raíz y un terminal comercial. El vector emerge
 // al abrirlos. No enumerar EMIT, ni posiciones históricas. No cambiar el reconocedor.
 rep("setupSpectrum();refresh();",String.raw`setupSpectrum();refresh().then(async()=>{
 if(!S.data)return;
 const c=await Organizacion.comercio(),urls=await Organizacion.rutas(1,c.ruta),rootKey=String(RAIZ);
 // Topología: reutilizar preparación y CAS exactos de la semilla ya instalada.
 let checkingTop;
 async function actualizarRaiz(){
 if(checkingTop)return checkingTop;
 checkingTop=(async()=>{
 const old=await Localidad.activo();if(!old)throw Error('Raíz local ausente');
 if(old.id!==Organizacion.id)return {id:old.id,nuevos:0};
 const b=await Localidad.get('material',old.digest);if(!b||await Localidad.sha(b)!==old.digest)throw Error('Raíz local inválida');
 const candidate=await KipuSync.adquirir(rootKey,{bytes:b,head:{cutHash:old.id,size:b.byteLength}},reconocer);
 if(!candidate)return {id:old.id,nuevos:0};
 const staged=await Localidad.exacto(candidate.digest,candidate.bytes),t=await reconocer(staged);
 const material=await preparar(t);
 const v=await Localidad.promover({id:t.head.cutHash,digest:candidate.digest},old.id);
 if(!v)throw Error('Promoción topológica no persistida');
 return {id:v.id,nuevos:material.nuevos};
 })().finally(()=>checkingTop=null);return checkingTop;
 }
 Organizacion.actualizar=actualizarRaiz;
 let pendingRoot=false;
 function activarRaiz(){if(pendingRoot&&!S.busy&&!document.querySelector('dialog[open]')&&!document.hidden)location.reload()}
 KipuSync.observar(rootKey,async()=>{const r=await actualizarRaiz();if(r.id!==Organizacion.id){pendingRoot=true;activarRaiz()}});
 // Solo el terminal longitudinal vivo seleccionado por el reconocedor.
 const top=await reconocer(await Localidad.get('material',(await Localidad.get('version',Organizacion.id)).digest));
 if(!top.comercio.cut)KipuSync.observar(c.identidad+'@'+urls[0],async()=>{
 if(S.busy)return;
 S.busy=true;
 try{const before=S.data.head.cutHash,d=await KipuSource.load(true);if(d.warning)throw Error(d.warning);
 if(d.head.cutHash!==before){const selection=S.detail?{...S.detail}:null;activate(d);
 if(selection&&S.byPos.has(selection.pos)&&$('detailDialog').open)detail(selection.pos,Math.min(selection.photo,Math.max(0,pics(S.byPos.get(selection.pos)).length-1)));
 status('Catálogo local · '+fmt(S.products.length)+' productos · corte reconocido '+d.head.cutHash.slice(0,8),true)}
 }finally{S.busy=false;activarRaiz()}
 });
 document.addEventListener('close',activarRaiz,true);document.addEventListener('visibilitychange',activarRaiz);
 KipuSync.iniciar();
}).catch(e=>console.warn('Kipu Sync:',e.message));`);
 new vm.Script(js);const J=hash(Buffer.from(js));fs.writeFileSync(path.join(common,J),js);
 const shops=[{dir:shared,size:4412,oid:'206b852d930cdf9597c0335ec09700821db0870c'},{dir:out,size:3664,oid:'7f2085d1d5696cbdd290774e16f7e741c39aeda7'}],results=[];
 fs.mkdirSync(tmp,{recursive:true});
 const headFile=async(file,bytes)=>{const h=await (await open(bytes)).head();assert.equal(h.size,bytes.length);fs.writeFileSync(file+'.corte.json',JSON.stringify({size:h.size,cutHash:h.cutHash})+'\n');return h};
 for(const s of shops){
 const file=path.join(s.dir,'topologia.k5b'),before=fs.readFileSync(file);assert.equal(before.length,s.size);assert.equal(crypto.createHash('sha1').update('blob '+before.length+'\0').update(before).digest('hex'),s.oid);
 const t=await open(before),old=await E.abrir(t);assert.equal(old.ui[1],oldJ);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Realizacion',entidad:1,dimension:'r',valor:T.codificar({emit:J})}],'sync-longitudinal');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));assert(after.subarray(0,before.length).equals(before));assert.deepEqual(Array.from(next.ui),[old.ui[0],J]);assert.equal(next.fuente,old.fuente);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));
 fs.writeFileSync(file,after);await headFile(file,after);fs.writeFileSync(path.join(tmp,s.dir===shared?'kobalt-anterior.k5b':'medusa-anterior.k5b'),before);results.push({dir:path.relative(root,s.dir),H:old.ui[0],J,head:next.head,delta:after.length-before.length});
 // Segunda extensión para probar actualización automática sin publicar cambios de prueba.
 const h=old.ui[0],html=fs.readFileSync(path.join(s.dir,'materiales',h),'utf8').replace('</head>','<!-- prueba sync -->\n</head>'),H=hash(Buffer.from(html));fs.writeFileSync(path.join(s.dir,'materiales',H),html);
 await t.api.asignar([{tabla:'Realizacion',entidad:0,dimension:'r',valor:T.codificar({emit:H})}],'fixture-sync-ui');
 const future=Buffer.from(await t.exportar());assert(future.subarray(0,after.length).equals(after));const f=path.join(tmp,s.dir===shared?'kobalt-futuro.k5b':'medusa-futuro.k5b');fs.writeFileSync(f,future);results.at(-1).future=await headFile(f,future);results.at(-1).fixture=H;fs.renameSync(path.join(s.dir,'materiales',H),path.join(tmp,H));
 }
 const commerce=path.join(root,'trayectoria.k5b'),bytes=fs.readFileSync(commerce);assert.equal(bytes.length,983065);await headFile(commerce,bytes);
 const t=await open(bytes),rows=await t.api.preguntar({op:'filas',tabla:'Producto'}),p=rows.find(x=>Number.isSafeInteger(x.precio)&&x.precio>0&&x.tipoOrigen!=='variable_parent'&&(!Number.isSafeInteger(x.precioRebajado)||x.precioRebajado===null));assert(p);
 await t.api.asignar([{tabla:'Producto',entidad:p.posicion,dimension:'precio',valor:p.precio+1000}],'fixture-sync-precio');
 const future=Buffer.from(await t.exportar());assert(future.subarray(0,bytes.length).equals(bytes));const f=path.join(tmp,'comercio-futuro.k5b');fs.writeFileSync(f,future);const ch=await headFile(f,future);
 fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({shops:results,commerce:{head:ch,pos:p.posicion,price:p.precio+1000,delta:future.length-bytes.length}}));console.log('SYNC EXTENSION '+JSON.stringify(results));console.log('SYNC COMERCIO FIXTURE '+JSON.stringify({head:ch,pos:p.posicion,delta:future.length-bytes.length}));
})().catch(e=>{console.error(e);process.exitCode=1});
