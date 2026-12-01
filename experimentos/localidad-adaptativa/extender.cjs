'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'laboratorio-topologia-estricta'),mat=path.join(out,'materiales'),tmp=path.join(root,'.adaptativa-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};
(async()=>{
 const file=path.join(out,'topologia.k5b'),before=fs.readFileSync(file),t=await open(before),old=await E.abrir(t);
 assert.equal(old.head.cutHash,'4d849b3ba2aad97f0f40a9eacac43103903a7c31fac282014728f0886481f07c','Reconocer nueva cabeza antes de extender');
 let js=fs.readFileSync(path.join(mat,old.ui[1]),'utf8');assert.equal(hash(Buffer.from(js)),old.ui[1]);
 const a=js.indexOf('// Preparación progresiva, separada de la utilización ordinaria.'),b=js.indexOf('\n})();',a);assert(a>=0&&b>a);
 js=js.slice(0,a)+get('experimentos/localidad-adaptativa/red.js')+'\n;\n'+get('experimentos/localidad-adaptativa/automatico.js')+js.slice(b+6);
 const p=js.indexOf('// Sustituye exclusivamente el mecanismo de adquisición de imágenes'),q=js.indexOf('\n})();',p);assert(p>=0&&q>p);
 js=js.slice(0,p)+get('experimentos/localidad-adaptativa/fotos.js')+js.slice(q);
 function rep(a,b){assert(js.includes(a),a);js=js.replace(a,b)}
 rep("if(old&&!force)return {...old,warning:''};let error;","if(old&&(!force||!KipuRed.disponible()))return {...old,warning:!KipuRed.disponible()?'Sin conexión':''};if(!KipuRed.disponible())throw KipuRed.offline();let error;");
 rep("const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const bytes=await r.arrayBuffer();","const bytes=await KipuRed.recibir(url);");
 rep("const max=5;","const max=()=>KipuRed.lenta()?2:5;");
 rep("while(running<max&&queued.length)","while(running<max()&&queued.length)");
 // Un error offline no queda fijado a una imagen; volver a solicitar al restablecer la conectividad.
 rep("return {html,setup};","window.addEventListener('online',()=>{for(const [el,s] of active)if(el.dataset.photoState==='error'&&el.isConnected){s.queued=false;schedule(el)}pump()});\nreturn {html,setup};");
 // El botón Actualizar no inicia trabajo remoto ni reconstruye el catálogo si está desconectado.
 rep("async function refresh(force=false){if(S.busy)return;","async function refresh(force=false){if(force&&S.data&&!KipuRed.disponible()){status('Catálogo local · sin conexión',true);return}if(S.busy)return;");
 new vm.Script(js);const J=hash(Buffer.from(js));fs.writeFileSync(path.join(mat,J),js);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Realizacion',entidad:1,dimension:'r',valor:T.codificar({emit:J})}],'localidad-adaptativa');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));
 assert(after.subarray(0,before.length).equals(before));assert.deepEqual(Array.from(next.ui),[old.ui[0],J]);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.equal(next.fuente,old.fuente);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));
 fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'anterior.k5b'),before);fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({head:next.head,J,oldJ:old.ui[1],packs,old:old.head}));fs.writeFileSync(file,after);
 console.log('EXTENSION ADAPTATIVA '+JSON.stringify({before:before.length,after:after.length,delta:after.length-before.length,J,corte:next.head.cutHash,paquetes:packs.length}))
})().catch(e=>{console.error(e);process.exitCode=1});
