'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const src=__dirname,root=path.resolve(src,'../..'),out=path.join(root,'laboratorio-topologia-estricta'),materiales=path.join(out,'materiales'),tmp=path.join(root,'.estricta-prueba');
if(fs.existsSync(path.join(out,'topologia.k5b')))throw Error('Génesis ya publicada: restaurar y extender, no regenerar');
fs.mkdirSync(materiales,{recursive:true});fs.mkdirSync(tmp,{recursive:true});
const get=f=>fs.readFileSync(path.join(root,f),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const pos=get('experimentos/topologia/topologia.js'),strict=get('experimentos/topologia-estricta/estricta.js');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+pos+'\n;'+strict,ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const store=b=>{const h=hash(b);fs.writeFileSync(path.join(materiales,h),b);return h};
function adapt(s){function rep(a,b){assert(s.includes(a),'Patrón ausente '+a);s=s.replace(a,b)}
 const from=s.indexOf('const almacenamiento='),to=s.indexOf('function db()');assert(from>=0&&to>from);
 s=s.slice(0,from)+"const version=2; const config=()=>Organizacion.comercio(); const key=async()=> 'kobalt-store/'+(await config()).identidad;\n"+s.slice(to);
 rep("indexedDB.open('kobalt-store-comercio',1)","indexedDB.open('kobalt-store-estricto:'+Localidad.scope,1)");
 rep("const bytes=new Uint8Array(m.bytes);if(bytes.length<anchorSize||hex(await crypto.subtle.digest('SHA-256',bytes.subarray(0,anchorSize)))!==anchorHash)","const {longitud:anchorSize,ancla:anchorHash}=await config();const bytes=new Uint8Array(m.bytes);if(bytes.length<anchorSize||hex(await crypto.subtle.digest('SHA-256',bytes.subarray(0,anchorSize)))!==anchorHash)");
 rep("hash:x.entidad,ruta:'imagenes/kobalt_'+x.entidad+'.webp'","hash:x.entidad");
 rep("async function promote(material){","async function promote(material){const k=await key();");rep("s.get(key)","s.get(k)");rep("s.put(candidate,key)","s.put(candidate,k)");rep("get('catalogo',key)","get('catalogo',await key())");
 rep("async function load(){const old=await local();let error;","async function load(force=false){const old=await local();if(old&&!force)return {...old,warning:''};let error;");
 rep("for(const url of rutas(file))","for(const url of await Organizacion.rutas(1,(await config()).ruta))");
 rep("||image.ruta!=='imagenes/kobalt_'+hash+'.webp'","");rep("const urls=rutas(image.ruta);","const urls=await Organizacion.rutas(2,hash);");
 assert(!/raw\.githubusercontent|imagenes\/kobalt_|const file=/.test(s));return s;
}
const asign=(tabla,i,d)=>({tabla,entidad:String(i),dimension:'r',valor:T.codificar(d)});
(async()=>{
 let html=get('index.html').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'').replace(/<link rel="stylesheet"[^>]*>/g,'').replace(/<script src="[^"]+"><\/script>/g,'');
 html=html.replace('</head>','<style>'+get('ui/tienda.css')+'\n'+get('ui/tienda-05.css')+'</style></head>');
 const tienda=get('ui/tienda.js').replace('async function refresh(){','async function refresh(force=false){').replace('KipuSource.load()','KipuSource.load(force)').replace("$('refresh').onclick=refresh;","$('refresh').onclick=()=>refresh(true);");
 const bundle=[get('ui/precios-categorias.js'),adapt(get('ui/fuente.js')),get('ui/fotos-locales.js'),get('ui/agrupacion.js'),tienda].join('\n;\n');
 const H=store(Buffer.from(html)),J=store(Buffer.from(bundle)),F=store(Buffer.from(JSON.stringify({trayectorias:{'kobalt-store-05':{ruta:'../trayectoria.k5b',longitud:983065,ancla:'7de89375bb88cf3be8f9a6152937241d0b85f2d3a752a80cb0a26268ea70dc2d'}},imagenes:'../imagenes/kobalt_{id}.webp'})));
 const t=R.conectar(N,A,N.memoria());
 await t.api.asignar([asign('Raiz',0,E.q(1,'all')),asign('Raiz',1,E.q(2,'last')),asign('Raiz',2,E.q(3,'last')),asign('Realizacion',0,{emit:H}),asign('Realizacion',1,{emit:J}),asign('Comercio',0,{trajectory:'kobalt-store-05'}),asign('Adquisicion',0,{emit:F})],'genesis');
 const first=await E.abrir(t),b0=Buffer.from(await t.exportar());assert.deepEqual(Array.from(first.ui),[H,J]);
 fs.writeFileSync(path.join(out,'topologia.k5b'),b0);
 // Una nueva manifestación de una posición, sin duplicar las demás referencias.
 const J1=store(Buffer.from(bundle+'\n;document.documentElement.dataset.releasePrueba="1";\n'));
 await t.api.asignar([asign('Realizacion',1,{emit:J1})],'cambio-js');
 const next=await E.abrir(t),b1=Buffer.from(await t.exportar());assert(b1.subarray(0,b0.length).equals(b0));assert.deepEqual(Array.from(next.ui),[H,J1]);assert.deepEqual(Array.from((await E.abrir(t,first.head)).ui),[H,J]);
 fs.writeFileSync(path.join(tmp,'v1.k5b'),b1);
 // Contraejemplos: vector disperso, referencia inválida, historial con dimensión ajena.
 async function fork(){const st=N.memoria();await N.restaurar(st,new Uint8Array(b0),A.usar(N));return R.conectar(N,A,st)}
 const sparse=await fork();await sparse.api.asignar([{tabla:'Realizacion',entidad:'2',dimension:'otra',valor:'hueco'},asign('Realizacion',3,{emit:H})],'hueco');await assert.rejects(()=>E.abrir(sparse),/dimensión|consecutivo/);
 const bad=await fork();await bad.api.asignar([{tabla:'Realizacion',entidad:'1',dimension:'r',valor:'sin-referencia'}],'invalida');await assert.rejects(()=>E.abrir(bad));
 const cycle=await fork();await cycle.api.asignar([asign('Realizacion',1,E.at(1,1))],'ciclo');await assert.rejects(()=>E.abrir(cycle),/Ciclo/);
 fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({v0:b0.length,v1:b1.length,head:first.head,hashes:[H,J,F],newHash:J1}));
 const init=[core,pos,strict,get('experimentos/topologia/almacen.js').replace("const nombre='kobalt-topologia:'","const nombre='kobalt-estricta:'"),get('experimentos/topologia-estricta/iniciador.js')].join('\n;\n');
 assert(!/<\/script/i.test(init),'Cerrar script en material');
 const shell='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\' blob:; style-src \'unsafe-inline\'; img-src blob:; connect-src https://raw.githubusercontent.com; worker-src \'self\'; base-uri \'none\'; form-action \'none\'"><title>Kobalt · iniciador topológico</title></head><body><main style="font:16px system-ui;max-width:580px;margin:10vh auto;padding:20px"><h1>Kobalt Store</h1><p id="inicioEstado" role="status">Abriendo localidad…</p></main><script>'+init+'</script></body></html>';
 fs.writeFileSync(path.join(out,'index.html'),shell);
 fs.copyFileSync(path.join(src,'resolvedor.js'),path.join(out,'resolvedor.js'));
 console.log('ESTRICTA OK',JSON.stringify({v0:b0.length,v1:b1.length,delta:b1.length-b0.length,refs:7,materiales:3,html:Buffer.byteLength(html),js:Buffer.byteLength(bundle),iniciador:Buffer.byteLength(shell),corte:first.head.cutHash}));
})().catch(e=>{console.error(e);process.exitCode=1});
