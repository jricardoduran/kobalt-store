'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const src=__dirname,root=path.resolve(src,'../..'),out=path.join(root,'laboratorio-topologia'),materiales=path.join(out,'materiales');
fs.mkdirSync(materiales,{recursive:true});
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'];
const get=f=>fs.readFileSync(f,'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const seedCore=core.map(x=>get(path.join(root,'kipu',x))).join('\n;\n');
const T=require('./topologia.js'),ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;
for(const f of core)vm.runInContext(get(path.join(root,'kipu',f)),ctx,{filename:f});
const {N,A,R}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo})',ctx);
const asign=(tabla,entidad,dimension,valor)=>({tabla,entidad,dimension,valor});
const store=(b)=>{const h=hash(b);fs.writeFileSync(path.join(materiales,h),b);return h};
const pathlist=(d,prefix)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?pathlist(path.join(d,e.name),prefix+e.name+'/'):[prefix+e.name]);
function rewrite(source){let s=source;
 const from=s.indexOf('const almacenamiento='),to=s.indexOf('function db()');assert(from>=0&&to>from);
 s=s.slice(0,from)+"const version=2; const config=()=>Organizacion.comercio(); const key=async()=> 'kobalt-store/'+(await config()).identidad;\n"+s.slice(to);
 s=s.replace("indexedDB.open('kobalt-store-comercio',1)","indexedDB.open('kobalt-store-topologico:'+Localidad.scope,1)");
 s=s.replace("const bytes=new Uint8Array(m.bytes);if(bytes.length<anchorSize||hex(await crypto.subtle.digest('SHA-256',bytes.subarray(0,anchorSize)))!==anchorHash)","const {longitud:anchorSize,ancla:anchorHash}=await config();const bytes=new Uint8Array(m.bytes);if(bytes.length<anchorSize||hex(await crypto.subtle.digest('SHA-256',bytes.subarray(0,anchorSize)))!==anchorHash)");
 s=s.replace("hash:x.entidad,ruta:'imagenes/kobalt_'+x.entidad+'.webp'","hash:x.entidad");
 s=s.replace("async function promote(material){","async function promote(material){const k=await key();").replace("s.get(key)","s.get(k)").replace("s.put(candidate,key)","s.put(candidate,k)");
 s=s.replace("get('catalogo',key)","get('catalogo',await key())");
 s=s.replace("for(const url of rutas(file))","for(const url of await Organizacion.rutas(1,(await config()).ruta))");
 s=s.replace("||image.ruta!=='imagenes/kobalt_'+hash+'.webp'","");
 s=s.replace("const urls=rutas(image.ruta);","const urls=await Organizacion.rutas(2,hash);");
 // Mostrar lo local primero es responsabilidad de la UI; evitar esperar red cuando offline.
 s=s.replace("const old=await local();let error;","const old=await local();if(old&&navigator.onLine===false)return {...old,mode:'IndexedDB',persistent:true,warning:'Sin conexión'};let error;");
 assert(!/raw\.githubusercontent|imagenes\/kobalt_|const file=/.test(s));return s;
}
(async()=>{
 const app=new Map([['index.html',get(path.join(root,'index.html'))],...pathlist(path.join(root,'ui'),'ui/').map(p=>[p,get(path.join(root,p))]),...pathlist(path.join(root,'kipu'),'kipu/').map(p=>[p,get(path.join(root,p))])]);
 app.set('ui/fuente.js',rewrite(app.get('ui/fuente.js')));
 app.set('ui/organizacion.js',get(path.join(src,'organizacion.js')));
 app.set('ui/localidad.js',get(path.join(src,'almacen.js')));
 app.set('index.html',app.get('index.html').replace("connect-src 'self' https://raw.githubusercontent.com;","connect-src 'self' https://raw.githubusercontent.com; worker-src 'self';").replace('<script src="ui/fuente.js">','<script src="ui/localidad.js"></script><script src="ui/organizacion.js"></script><script src="ui/fuente.js">'));
 const topo=R.conectar(N,A,N.memoria());
 // Orden constitutivo de tablas: Publicacion (0), Fuentes (1), Comercio (2).
 // La raíz Publicacion 0 apunta a la geometría 0, Archivo/referencia, todas las posiciones.
 await topo.api.asignar([asign('Publicacion','0','referencia',T.codificar({q:[[0],0,0],s:'all'})),
 ...[['materiales','./','https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/laboratorio-topologia/','materiales/{id}'],['trayectorias','../','https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/','{id}'],['imagenes','../','https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/','imagenes/kobalt_{id}.webp']].flatMap(([e,rel,rem,plantilla])=>[asign('Fuentes',e,'relativa',rel),asign('Fuentes',e,'remota',rem),asign('Fuentes',e,'plantilla',plantilla)]),
 asign('Comercio','kobalt-store-05','referencia',T.codificar({trajectory:'trayectoria.k5b'})),asign('Comercio','kobalt-store-05','ancla','7de89375bb88cf3be8f9a6152937241d0b85f2d3a752a80cb0a26268ea70dc2d'),asign('Comercio','kobalt-store-05','longitud',983065)],'organizacion');
 const asignaciones=[...app].map(([p,b])=>asign('Archivo',p,'referencia',T.codificar({emit:store(Buffer.from(b))})));
 await topo.transaccion([{op:'abrirGeo',nombre:'release0'},{op:'geo',ruta:['release0'],asignaciones}],'release-0');
 const b0=Buffer.from(await topo.exportar()),head=await topo.head();
 const check=await T.abrir(topo);assert.equal((await check.resolver({q:[[],0,0],s:'last'})).resultados.length,app.size);
 fs.writeFileSync(path.join(out,'topologia.k5b'),b0);
 for(const [a,b] of [['semilla.html','index.html'],['almacen.js','almacen.js'],['sw.js','sw.js']])fs.copyFileSync(path.join(src,a),path.join(out,b));
 fs.writeFileSync(path.join(out,'arranque.js'),get(path.join(src,'almacen.js'))+'\n;\n'+get(path.join(src,'arranque.js')));
 fs.writeFileSync(path.join(out,'sincronizar.js'),"globalThis.window=globalThis;\n"+seedCore+'\n;\n'+get(path.join(src,'topologia.js'))+'\n;\n'+get(path.join(src,'almacen.js'))+'\n;\n'+get(path.join(src,'sincronizar.js')));
 // Fixture de actualización no publicado: una sola hoja cambia; todos los demás hashes se reutilizan.
 const newer=new Map(app);newer.set('ui/tienda.js',app.get('ui/tienda.js')+'\n;document.documentElement.dataset.releasePrueba="1";\n');
 const asign2=[...newer].map(([p,b])=>asign('Archivo',p,'referencia',T.codificar({emit:store(Buffer.from(b))})));
 await topo.transaccion([{op:'abrirGeo',nombre:'release1'},{op:'geo',ruta:['release1'],asignaciones:asign2}] ,'release-1-archivos');await topo.api.asignar([asign('Publicacion','1','referencia',T.codificar({q:[[1],0,0],s:'all'}))],'publicar-1');
 const b1=Buffer.from(await topo.exportar());assert(b1.subarray(0,b0.length).equals(b0));
 const tmp=path.join(root,'.topologia-prueba');fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'v1.k5b'),b1);
 fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({head,files:app.size,newHash:hash(Buffer.from(newer.get('ui/tienda.js'))),v0:b0.length,v1:b1.length}));
 console.log('TOPOLOGIA REAL',head,app.size,'archivos; extensión',b1.length-b0.length);
})().catch(e=>{console.error(e);process.exitCode=1});
