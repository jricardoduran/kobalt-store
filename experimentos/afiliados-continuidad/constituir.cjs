'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'afiliados/medusa'),mat=path.join(out,'materiales'),tmp=path.join(root,'.universal02-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};

(async()=>{
 const dest=path.join(root,'afiliados/afiliados.k5b'),tmp=path.join(root,'.afiliados-prueba');fs.mkdirSync(tmp,{recursive:true});assert(!fs.existsSync(dest),'Génesis existente: restaurar y extender');
 const t=R.conectar(N,A,N.memoria()),assign=(entidad,valor,origen)=>t.api.asignar([{tabla:'Afiliados',entidad,dimension:'raiz',valor}],origen);
 const K='../laboratorio-topologia-estricta/topologia.k5b',M='medusa/topologia.k5b';
 await assign('kobalt-store',K,'alta-kobalt');const c1=await t.head(),b1=Buffer.from(await t.exportar());
 await assign('medusa',M,'alta-medusa');const c2=await t.head(),b2=Buffer.from(await t.exportar());
 assert(b2.subarray(0,b1.length).equals(b1));const restored=await open(b2);
 const rows=await restored.api.preguntar({op:'filas',tabla:'Afiliados'});assert.deepEqual(JSON.parse(JSON.stringify(rows)),[{entidad:'kobalt-store',posicion:0,raiz:K},{entidad:'medusa',posicion:1,raiz:M}]);assert.equal((await restored.api.preguntar({op:'filas',tabla:'Afiliados',corte:c1})).length,1);
 const v=await restored.api.preguntar({op:'vector',tabla:'Afiliados',dimension:'raiz'});assert.deepEqual(JSON.parse(JSON.stringify(T.seleccionar(v,'last'))),[[1,M]]);
 fs.writeFileSync(dest,b2);fs.writeFileSync(path.join(tmp,'c1.k5b'),b1);
 await assign('prueba',M,'alta-prueba');const b3=Buffer.from(await t.exportar()),c3=await t.head();fs.writeFileSync(path.join(tmp,'c3.k5b'),b3);
 await assign('prueba',K,'nueva-raiz-prueba');const b4=Buffer.from(await t.exportar());fs.writeFileSync(path.join(tmp,'c4.k5b'),b4);
 assert(b4.subarray(0,b3.length).equals(b3));assert.equal((await t.api.preguntar({op:'fila',tabla:'Afiliados',entidad:'prueba',corte:c3})).raiz,M);const changed=await t.api.preguntar({op:'fila',tabla:'Afiliados',entidad:'prueba'});assert.equal(changed.raiz,K);assert.equal(changed.posicion,2);
 await t.api.asignar([{tabla:'Afiliados',entidad:'hueco',dimension:'otra',valor:'x'}],'contraejemplo');fs.writeFileSync(path.join(tmp,'invalido.k5b'),Buffer.from(await t.exportar()));
 console.log('AFILIADOS GENESIS '+JSON.stringify({c1,c2,bytes:b2.length,sha256:hash(b2),rows}));console.log('PASS cortes históricos, LAST, prefijo, reemplazo estable');
})().catch(e=>{console.error(e);process.exitCode=1});
