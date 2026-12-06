'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||path.join(root,'entrega-universal'));fs.mkdirSync(out,{recursive:true});
const legacy=path.join(__dirname,'../afiliados-continuidad');
const get=n=>fs.readFileSync(path.join(legacy,n),'utf8');
const source=fs.readFileSync(path.join(root,'afiliados/medusa/index.html'),'utf8');
const a=source.indexOf('<script>')+8,b=source.lastIndexOf('</script>');assert(a>7&&b>a);let js=source.slice(a,b);
function rep(a,b){assert(js.includes(a),a);js=js.replace(a,b)}
// El mismo reconocedor y núcleo; la única decisión adicional es el nombre de la organización.
rep("const base=new URL('./',typeof document!=='undefined'?document.currentScript?.src||location.href:location.href);\n const scope=base.pathname.includes('/app/')?base.pathname.split('/app/')[0]+'/':base.pathname;","let scope;");
rep("const nombre='kobalt-estricta:'+scope;","let nombre;function elegirScope(s){scope=s;nombre='kobalt-estricta:'+s}");
rep("activo,scope,nombre};","activo,elegirScope,get scope(){return scope},get nombre(){return nombre}};");
rep("const RAIZ=new URL('https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/afiliados/medusa/topologia.k5b');\nconst BASE=new URL('../../laboratorio-topologia-estricta/',RAIZ),dec=new TextDecoder(),exactos=new URL('materiales/',BASE),visuales=new URL('materiales/',RAIZ);","let RAIZ,BASE,exactos,visuales,legacyBase;const dec=new TextDecoder();");
// La política exacta de adquisición se alcanza primero desde la propia raíz.
// El campo base histórico del registro solo permite abrir cortes locales 0.1.
rep("const p=await exacto(t.fuente),f=JSON.parse(dec.decode(p.bytes)),c=f.trayectorias?.[t.comercio.trajectory];",String.raw`const localPolicy=new URL('materiales/',RAIZ);
 let p;try{p=await exacto(t.fuente,localPolicy)}catch(e){if(!legacyBase)throw e;p=await exacto(t.fuente,new URL('materiales/',legacyBase))}
 const f=JSON.parse(dec.decode(p.bytes)),c=f.trayectorias?.[t.comercio.trajectory];
 const base=new URL(f.base??legacyBase??'./',RAIZ);
 if(base.origin!==RAIZ.origin||base.protocol!=='https:'||base.username||base.password||base.search||base.hash||!base.pathname.endsWith('/'))throw Error('Base topológica inválida');
 const comunes=new URL('materiales/',base);`);
rep("new URL(r,BASE);if(u.protocol","new URL(r,base);if(u.protocol");
rep("js=await exacto(t.ui[1]);","js=await exacto(t.ui[1],comunes);");
rep("return {html:html.bytes,js:js.bytes,nuevos:","return {base,comunes,html:html.bytes,js:js.bytes,nuevos:");
rep("const m=await mp;","const m=await mp;BASE=m.base;exactos=m.comunes;");
rep("const recibir=async url=>{const r=await fetch","const recibir=async url=>{if(navigator.onLine===false)throw Error('Sin conexión');const r=await fetch");
rep("if('serviceWorker' in navigator)navigator.serviceWorker.register('resolvedor.js',{scope:'./'}).catch(()=>{});","// El resolvedor universal se registra una sola vez desde la raíz del dominio.");
rep("ejecutar().catch(e=>estado('No se pudo abrir la localidad: '+e.message));",String.raw`async function iniciarUniversal(){
 if('serviceWorker' in navigator&&navigator.onLine!==false)navigator.serviceWorker.register('/resolvedor.js',{scope:'/'}).catch(()=>{});
 if(Registro.id===''){await iniciarPortada();return}
 document.getElementById('intro').dataset.loading='';
 document.getElementById('introTitulo').textContent='Kobalt App';document.getElementById('introTexto').textContent='Abriendo tu tienda…';
 if(Registro.id===null){estado('Ruta no reconocida. Regresa al inicio.');return}
 const r=await Registro.elegir();Localidad.elegirScope(r.scope);document.getElementById('introTitulo').textContent=r.nombre;document.getElementById('introTexto').textContent='Abriendo tu tienda…';document.getElementById('organizaciones').hidden=true;
 RAIZ=new URL(r.topologia);legacyBase=r.base;BASE=new URL('./',RAIZ);exactos=new URL('materiales/',BASE);visuales=exactos;
 await ejecutar();
}
iniciarUniversal().catch(e=>estado('No se pudo abrir la organización: '+e.message));`);
js=get('registro.js').replace("const nombre=k=>k.split","const nombre=k=>k==='click-and-go'?'Click & Go!':k.split")+'\n;\n'+fs.readFileSync(path.join(__dirname,'reconocer.js'),'utf8')+'\n;\n'+js;assert(!/<\/script/i.test(js));
const head=source.slice(0,source.indexOf('<body>')).replace('connect-src https://raw.githubusercontent.com;',"connect-src 'self' https://raw.githubusercontent.com;").replace('<title>Medusa · iniciador topológico</title>','<title>Kobalt.app</title>');
const intro='</head><body><main id="intro" style="font:16px system-ui;max-width:600px;margin:10vh auto;padding:24px"><a href="/">Kobalt.app</a><h1 id="introTitulo">Kobalt.app</h1><p id="introTexto">Abriendo localidad…</p><div id="organizaciones" hidden></div><p id="inicioEstado" role="status">Reconociendo…</p></main><script id="kipu-iniciador">';
// El CSS de portada se elimina antes de ejecutar una realización.
js=js.replace("document.title=doc.title;","document.getElementById('introEstilo')?.remove();document.title=doc.title;");
fs.writeFileSync(path.join(out,'index.html'),head.replace('</head>','')+intro+js+'</script></body></html>');
fs.copyFileSync(path.join(legacy,'.htaccess'),path.join(out,'.htaccess'));
fs.writeFileSync(path.join(out,'resolvedor.js'),get('resolvedor.js').replace('Entrada universal 0.3.','Entrada universal 0.5.'));
console.log('UNIVERSAL GENERADO '+JSON.stringify({files:fs.readdirSync(out),bytes:fs.statSync(path.join(out,'index.html')).size,sourceSha:crypto.createHash('sha256').update(source).digest('hex')}));

for(const n of ['index.php','.htaccess','robots.txt'])fs.copyFileSync(path.join(__dirname,n),path.join(out,n));
const m=JSON.parse(fs.readFileSync(path.join(root,'portada/topologia.k5b.corte.json'),'utf8'));const material=fs.readFileSync(path.join(root,'portada/materiales',m.html),'utf8');assert.equal(crypto.createHash('sha256').update(material).digest('hex'),m.html);fs.writeFileSync(path.join(out,'portada-inicial.json'),JSON.stringify({manifest:m,html:material})+'\n');
