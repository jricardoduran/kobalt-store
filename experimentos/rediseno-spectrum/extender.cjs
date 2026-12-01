'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'laboratorio-topologia-estricta'),mat=path.join(out,'materiales'),tmp=path.join(root,'.rediseno-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};
(async()=>{
 const file=path.join(out,'topologia.k5b'),before=fs.readFileSync(file),t=await open(before),old=await E.abrir(t);
 assert.equal(old.head.cutHash,'05e37eaf43eb6522e5891dbcc2943bf7b362cef8c4fff5c2b2fa3a8eeb378097','Reconocer nueva cabeza antes de extender');
 assert.equal(before.length,4002);assert.equal(crypto.createHash('sha1').update('blob '+before.length+'\0').update(before).digest('hex'),'a54d2ad19c63b2a6a50d3fca67becfb02a7d4a27');
 assert.deepEqual(Array.from(old.ui),['dc5467357c28186ec9c26fcbd4003df805c537b407b0fe06384efd6b15caf386','f6ac113975b508289e83629e3032b71d93ce68ad34061671c5e9ed2b22520d42']);
 const J=old.ui[1];assert.equal(hash(fs.readFileSync(path.join(mat,J))),J);
 const html=fs.readFileSync(path.join(root,'experimentos/rediseno-spectrum/tienda.html')),H=hash(html);assert.equal(H,'6ba265ba17be742446c369ba18c1f211524cda3429ed4483c982c9ff0a5c93fd');
 assert.equal(hash(fs.readFileSync(path.join(mat,old.ui[0]))),old.ui[0]);fs.writeFileSync(path.join(mat,H),html);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Realizacion',entidad:0,dimension:'r',valor:T.codificar({emit:H})}],'rediseno-spectrum');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));
 assert(after.subarray(0,before.length).equals(before));assert.deepEqual(Array.from(next.ui),[H,J]);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.equal(next.fuente,old.fuente);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));
 fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'anterior.k5b'),before);fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({head:next.head,H,J,oldJ:old.ui[1],packs,old:old.head}));fs.writeFileSync(file,after);
 console.log('EXTENSION REDISENO '+JSON.stringify({before:before.length,after:after.length,delta:after.length-before.length,H,J,corte:next.head.cutHash,paquetes:packs.length}))
})().catch(e=>{console.error(e);process.exitCode=1});
