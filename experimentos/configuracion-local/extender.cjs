'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'laboratorio-topologia-estricta'),mat=path.join(out,'materiales'),tmp=path.join(root,'.configuracion-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};
(async()=>{
 const file=path.join(out,'topologia.k5b'),before=fs.readFileSync(file),t=await open(before),old=await E.abrir(t);
 assert.equal(old.head.cutHash,'e82c04dfd6beeb01be0b7b4b3e7d876fd8fa0be21cc0c32fe0e806f0dc375375','Reconocer nueva cabeza antes de extender');
 let js=fs.readFileSync(path.join(mat,old.ui[1]),'utf8');assert.equal(hash(Buffer.from(js)),old.ui[1]);
 js+='\n;\n'+get('experimentos/configuracion-local/configuracion.js');
 new vm.Script(js);const J=hash(Buffer.from(js));fs.writeFileSync(path.join(mat,J),js);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Realizacion',entidad:1,dimension:'r',valor:T.codificar({emit:J})}],'configuracion-local');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));
 assert(after.subarray(0,before.length).equals(before));assert.deepEqual(Array.from(next.ui),[old.ui[0],J]);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.equal(next.fuente,old.fuente);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));
 fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'anterior.k5b'),before);fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({head:next.head,J,oldJ:old.ui[1],packs,old:old.head}));fs.writeFileSync(file,after);
 console.log('EXTENSION CONFIGURACION '+JSON.stringify({before:before.length,after:after.length,delta:after.length-before.length,J,corte:next.head.cutHash,paquetes:packs.length}))
})().catch(e=>{console.error(e);process.exitCode=1});
