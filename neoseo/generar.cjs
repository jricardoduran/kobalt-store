'use strict';
// Kipu NeoSEO: una proyección reproducible; no constituye productos ni modifica trayectorias.

function project(data,priceProject,imagePattern) {
 const need=(x,m)=>{if(!x)throw Error(m)}, clean=v=>(Array.isArray(v)?v.join(''):String(v??'')).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
 const prices=new Map(priceProject(data.products).map(p=>[p.entidad,p]));
 const cats=new Map(data.categories.map(c=>[c.posicion,c.nombre]));
 const imgs=new Set(data.images.map(i=>i.entidad)), by=new Map(), ids=new Set();
 for(const l of [...data.links].sort((a,b)=>a.posicion-b.posicion)){
   if(!imgs.has(l.imagen)||!/^[a-f0-9]{64}$/.test(l.imagen))continue;
   const a=by.get(l.producto)||[];if(!a.includes(l.imagen))a.push(l.imagen);by.set(l.producto,a);
 }
 return data.products.filter(p=>p.tipoOrigen!=='variable_parent').map(p=>{
   need(/^W-[1-9]\d*$/.test(p.entidad)&&!ids.has(p.entidad),'Identidad inválida');ids.add(p.entidad);
   const pr=prices.get(p.entidad),nombre=clean(p.nombre);need(pr&&nombre,'Producto incompleto');
   const precio=Number.isSafeInteger(pr.efectivo)&&pr.efectivo>=0?pr.efectivo:null;
   return {id:p.entidad,nombre, ...(p.sku?{sku:String(p.sku)}:{}), ...(clean(p.descripcion||p.descripcionCorta)?{descripcion:clean(p.descripcion||p.descripcionCorta)}:{}),
     categorias:pr.categorias.map(i=>{need(cats.has(i),'Categoría desconocida');return cats.get(i)}),
     precioCOP:precio,imagenes:(by.get(p.entidad)||[]).map(i=>imagePattern.replace('{id}',i))};
 });
}
function catalogo(data,priceProject,imagePattern){
 const productos=project(data,priceProject,imagePattern);
 if(!productos.length)throw Error('Catálogo vacío');
 return {schema:'kipu-neoseo/0.2',tienda:'Kobalt Store',moneda:'COP',trayectoria:data.identity,corte:data.head,topologia:data.top,nota:'Precio según corte; disponibilidad por confirmar. Null significa precio desconocido.',productos};
}

const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), crypto=require('node:crypto'), assert=require('node:assert/strict');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function generar(repo,out){
 const read=p=>fs.readFileSync(path.join(repo,p)), prefix='laboratorio-topologia-estricta/';
 const source=read(prefix+'index.html').toString('utf8'),a=source.indexOf('<script>')+8,b=source.indexOf('const Localidad=');
 assert(a>=8&&b>a,'Iniciador no compatible');
 const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;
 vm.runInContext(source.slice(a,b)+'\n;'+read('ui/precios-categorias.js').toString('utf8'),ctx);
 const {N,A,R,E,P}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,E:Estricta,P:KipuPreciosCategorias})',ctx);
 const open=async bytes=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(bytes),A.usar(N));return R.conectar(N,A,st)};
 const tb=read(prefix+'topologia.k5b'),top=await E.abrir(await open(tb)),tc=JSON.parse(read(prefix+'topologia.k5b.corte.json'));
 assert(tb.length===tc.size&&top.head.cutHash===tc.cutHash,'Corte topológico divergente');
 const pb=read(prefix+'materiales/'+top.fuente);assert.equal(sha(pb),top.fuente,'Política no auténtica');
 const policy=JSON.parse(pb),identity=top.comercio.trajectory,c=policy.trayectorias[identity];assert(c&&!top.comercio.cut,'Se requiere terminal comercial vivo');
 const sourcePath=path.resolve(repo,prefix,c.ruta);assert(sourcePath.startsWith(path.resolve(repo)+path.sep),'Ruta fuera del repo');
 const bytes=fs.readFileSync(sourcePath);assert(bytes.length>=c.longitud&&sha(bytes.subarray(0,c.longitud))===c.ancla,'Ancla comercial inválida');
 const root=await open(bytes),head=await root.head(),cut=JSON.parse(fs.readFileSync(sourcePath+'.corte.json'));
 assert(bytes.length===cut.size&&head.cutHash===cut.cutHash,'Corte comercial divergente');
 const [products,images,links,categories]=await Promise.all(['Producto','Imagen','ProductoImagen','Categoria'].map(tabla=>root.api.preguntar({op:'filas',tabla,corte:head})));
 const raw='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/';
 const pattern=new URL(policy.imagenes,raw+prefix).href.replace(/%7Bid%7D/ig,'{id}');assert(pattern.includes('{id}')&&new URL(pattern).origin===new URL(raw).origin,'Patrón de imágenes inválido');
 const doc=catalogo({identity,head,top:top.head,products,images,links,categories},P.project,pattern);
 const material=Buffer.from(JSON.stringify(doc)+'\n');
 const manifest={schema:doc.schema,size:material.length,sha256:sha(material),trayectoria:identity,corte:head,topologia:top.head,productos:doc.productos.length};
 fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'catalogo.json'),material);fs.writeFileSync(path.join(out,'corte.json'),JSON.stringify(manifest)+'\n');
 console.log(JSON.stringify(manifest));
}
generar(path.resolve(process.argv[2]||'.'),path.resolve(process.argv[3]||'neoseo/public')).catch(e=>{console.error(e);process.exitCode=1});
