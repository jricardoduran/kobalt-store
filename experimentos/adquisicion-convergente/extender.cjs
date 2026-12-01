'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'laboratorio-topologia-estricta'),mat=path.join(out,'materiales'),tmp=path.join(root,'.convergente-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;
vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const P=require('./paquetes.js'),top=path.join(out,'topologia.k5b'),store=b=>{const h=hash(b),p=path.join(mat,h);if(fs.existsSync(p))assert.equal(hash(fs.readFileSync(p)),h);else fs.writeFileSync(p,b);return h};
const load=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};
(async()=>{
 const b0=fs.readFileSync(top),t=await load(b0),old=await E.abrir(t);
 // Esta extensión se calcula sobre el corte vigente fijado, nunca sobre una génesis nueva.
 assert.equal(old.head.cutHash,'9228ac05098a65d2c52a70b20327853f6193fc779185599ea72cdf191f11bd02','Revisar una nueva cabeza antes de extender');
 const policy=JSON.parse(fs.readFileSync(path.join(mat,old.fuente),'utf8')),c=policy.trayectorias[old.comercio.trajectory];
 const commerce=fs.readFileSync(path.join(root,'trayectoria.k5b'));assert.equal(hash(commerce.subarray(0,c.longitud)),c.ancla);
 const commercial=await load(commerce.subarray(0,c.longitud));const images=(await commercial.api.preguntar({op:'filas',tabla:'Imagen'})).map(i=>({...i,hash:i.entidad}));
 const groups=P.dividir(images),packs=[];for(const g of groups){const parts=g.images.map(i=>{const b=fs.readFileSync(path.join(root,'imagenes','kobalt_'+i.hash+'.webp'));assert.equal(b.length,i.bytes);assert.equal(hash(b),i.hash);return b});const bytes=Buffer.concat(parts);assert.equal(bytes.length,g.bytes);packs.push({hash:store(bytes),bytes:g.bytes,images:g.images.map(i=>i.hash)})}
 let js=fs.readFileSync(path.join(mat,old.ui[1]),'utf8');assert.equal(hash(Buffer.from(js)),old.ui[1]);
 const start=js.indexOf('const pending=new Map(),hex='),end=js.indexOf('\n})();',start);assert(start>0&&end>start);
 js=js.slice(0,start)+get('experimentos/adquisicion-convergente/fotos.js')+js.slice(end);
 // El perfil de grupos debe estar disponible antes de iniciar la interfaz.
 js=get('experimentos/adquisicion-convergente/paquetes.js')+'\n;\n'+get('experimentos/adquisicion-convergente/interfaz.js')+'\n;\n'+js;
 const anchor='function setup(d){data=d;images=new Map(d.images.map(i=>[i.hash,i]));scan(document.body);}';assert(js.includes(anchor));js=js.replace(anchor,'function setup(d){data=d;images=new Map(d.images.map(i=>[i.hash,i]));scan(document.body);KipuPreparar.setup(d);}');
 const listen='return {html,setup};';assert(js.includes(listen));js=js.replace(listen,"KipuSource.onPhoto(h=>{for(const [el,s] of active)if(s.image.hash===h&&el.dataset.photoState==='error'&&el.isConnected){s.queued=false;schedule(el)}});\n"+listen);
 new vm.Script(js);const J=store(Buffer.from(js));
 const tables=await t.api.preguntar({op:'tablas'});assert.equal(tables.length,4);const ref=(tabla,entidad,d)=>({tabla,entidad:String(entidad),dimension:'r',valor:T.codificar(d)});
 // Una transacción: añade el vector de paquetes, la referencia a este y el nuevo JS.
 await t.api.asignar([ref('Realizacion',1,{emit:J}),ref('Raiz',3,{q:[[],4,0],s:'all'}),...packs.map((p,i)=>ref('Paquetes',i,{emit:p.hash}))],'paquetes-4m');
 const b1=Buffer.from(await t.exportar()),next=await E.abrir(t);assert(b1.subarray(0,b0.length).equals(b0));assert.deepEqual(Array.from(next.ui),[old.ui[0],J]);assert.equal(next.fuente,old.fuente);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs.map(x=>x.hash));
 const reopened=await E.abrir(await load(b1));assert.equal(reopened.head.cutHash,next.head.cutHash);
 fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'anterior.k5b'),b0);fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({before:b0.length,after:b1.length,old:old.head,head:next.head,J,oldJ:old.ui[1],images:images.length,packs,total:packs.reduce((n,p)=>n+p.bytes,0)}));fs.writeFileSync(top,b1);
 console.log('EXTENSION VERIFICADA '+JSON.stringify({before:b0.length,after:b1.length,delta:b1.length-b0.length,packs:packs.length,images:images.length,bytes:packs.reduce((n,p)=>n+p.bytes,0),J,head:next.head.cutHash}));
})().catch(e=>{console.error(e);process.exitCode=1});
