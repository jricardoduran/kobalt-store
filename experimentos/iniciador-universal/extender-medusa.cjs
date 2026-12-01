'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'afiliados/medusa'),mat=path.join(out,'materiales'),tmp=path.join(root,'.universal02-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};

(async()=>{
 const top=path.join(out,'topologia.k5b'),before=fs.readFileSync(top),t=await open(before),old=await E.abrir(t);
 assert.equal(before.length,3257);assert.equal(old.fuente,'788baf89e7db6b10b02c78d56fb409baf5e573c7b2260786be7a15efd261cd0b');
 const shared=path.join(root,'laboratorio-topologia-estricta/materiales'),f=fs.readFileSync(path.join(shared,old.fuente));assert.equal(hash(f),old.fuente);
 const p=JSON.parse(f);p.base='../../laboratorio-topologia-estricta/';
 const bytes=Buffer.from(JSON.stringify(p)),H=hash(bytes);
 // Localizable desde la raíz. Mismo blob Git en el almacén anterior para semillas 0.1.
 fs.writeFileSync(path.join(mat,H),bytes);fs.writeFileSync(path.join(shared,H),bytes);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Adquisicion',entidad:0,dimension:'r',valor:T.codificar({emit:H})}],'base-inmanente');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));
 assert(after.subarray(0,before.length).equals(before));assert.equal(next.fuente,H);assert.deepEqual(Array.from(next.ui),Array.from(old.ui));assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.equal((await E.abrir(t,old.head)).fuente,old.fuente);
 fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'anterior.k5b'),before);fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({H,old:old.head,head:next.head,oldF:old.fuente}));fs.writeFileSync(top,after);
 console.log('MEDUSA EXTENSION '+JSON.stringify({before:before.length,after:after.length,delta:after.length-before.length,policy:H,policyBytes:bytes.length,head:next.head}));
})().catch(e=>{console.error(e);process.exitCode=1});
