'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'afiliados/medusa'),mat=path.join(out,'materiales'),tmp=path.join(root,'.footer-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};


(async()=>{for(const arg of process.argv.slice(2)){const f=path.resolve(root,arg);assert(f.startsWith(root+path.sep)&&f.endsWith('.k5b'));const b=fs.readFileSync(f),h=await (await open(b)).head();assert.equal(h.size,b.length);fs.writeFileSync(f+'.corte.json',JSON.stringify({size:h.size,cutHash:h.cutHash})+'\n');console.log(arg,h)}})().catch(e=>{console.error(e);process.exitCode=1});
