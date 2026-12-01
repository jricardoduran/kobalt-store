'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||path.join(root,'entrega-universal'));fs.mkdirSync(out,{recursive:true});
const get=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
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
rep("const t=old.t,m=await preparar(t);","const t=old.t,m=await preparar(t);BASE=m.base;exactos=m.comunes;");
rep("const recibir=async url=>{const r=await fetch","const recibir=async url=>{if(navigator.onLine===false)throw Error('Sin conexión');const r=await fetch");
rep("if('serviceWorker' in navigator)navigator.serviceWorker.register('resolvedor.js',{scope:'./'}).catch(()=>{});","// El resolvedor universal se registra una sola vez desde la raíz del dominio.");
rep("ejecutar().catch(e=>estado('No se pudo abrir la localidad: '+e.message));",String.raw`async function iniciarUniversal(){
 if('serviceWorker' in navigator&&navigator.onLine!==false)navigator.serviceWorker.register('/resolvedor.js',{scope:'/'}).catch(()=>{});
 if(Registro.id===null){estado('Ruta no reconocida. Regresa al inicio.');return}
 if(!Registro.id){await Registro.portada();return}
 const r=await Registro.elegir();Localidad.elegirScope(r.scope);document.getElementById('introTitulo').textContent=r.nombre;document.getElementById('introTexto').textContent='Abriendo tu tienda…';document.getElementById('organizaciones').hidden=true;
 RAIZ=new URL(r.topologia);legacyBase=r.base;BASE=new URL('./',RAIZ);exactos=new URL('materiales/',BASE);visuales=exactos;
 await ejecutar();
}
iniciarUniversal().catch(e=>estado('No se pudo abrir la organización: '+e.message));`);
js=get('registro.js')+'\n;\n'+js;assert(!/<\/script/i.test(js));
const head=source.slice(0,source.indexOf('<body>')).replace('connect-src https://raw.githubusercontent.com;',"connect-src 'self' https://raw.githubusercontent.com;").replace('<title>Medusa · iniciador topológico</title>','<title>Kobalt App</title>');
const intro=String.raw`<style id="introEstilo">
:root{font-family:system-ui,sans-serif;color-scheme:light dark}body:has(#intro){margin:0;min-height:100vh;background:radial-gradient(ellipse at 100% 0,#7755dc25,transparent 60%),#f7f6f3;color:#17243b}#intro{max-width:680px;margin:auto;padding:clamp(24px,7vw,80px) 24px}#intro .wordmark{font-size:15px;letter-spacing:.22em;font-weight:850;text-decoration:none;color:inherit;display:inline-block;margin-bottom:60px}#intro .wordmark b{color:#008ec7}#intro h1{font-size:clamp(42px,7vw,76px);line-height:1.03;letter-spacing:-.055em;margin:0;max-width:620px}#intro p{font-size:17px;line-height:1.6;color:#56647b}#intro .accent{height:4px;width:90px;background:linear-gradient(90deg,#0284c7,#7c3aed,#ea580c);border-radius:4px;margin:24px 0}#organizaciones{display:grid;gap:10px;margin:28px 0}#organizaciones[hidden]{display:none}#organizaciones a{display:grid;grid-template-columns:1fr auto;align-items:center;padding:18px 20px;border:1px solid #cbd5e1;border-radius:16px;text-decoration:none;background:#fff9;color:#17243b}#organizaciones a strong{font-size:18px}#organizaciones a small{grid-column:1;color:#65748a}#organizaciones a span{grid-column:2;grid-row:1/3;font-size:22px}#inicioEstado{font-size:14px!important}#intro footer{margin-top:50px;font-size:12px;color:#65748a}@media(prefers-color-scheme:dark){body:has(#intro){background:radial-gradient(ellipse at 100% 0,#7755dc33,transparent 60%),#111521;color:#f4f4f7}#intro p,#intro footer{color:#aab6ca}#organizaciones a{background:#1e2738;border-color:#344159;color:#fff}#organizaciones a small{color:#acb8cd}}
</style></head><body><main id="intro"><a class="wordmark" href="/">KOBALT<b>.APP</b></a><h1 id="introTitulo">Estamos creando algo genial para ti.</h1><div class="accent"></div><p id="introTexto">Una nueva forma de descubrir comercios. Diferentes tiendas, un universo de posibilidades.</p><div id="organizaciones"></div><p id="inicioEstado" role="status">Abriendo localidad…</p><footer>Kobalt App · Conocimiento que permanece contigo.</footer></main><script>`;
// El CSS de portada se elimina antes de ejecutar una realización.
js=js.replace("document.title=doc.title;","document.getElementById('introEstilo')?.remove();document.title=doc.title;");
fs.writeFileSync(path.join(out,'index.html'),head.replace('</head>','')+intro+js+'</script></body></html>');
for(const n of ['.htaccess','resolvedor.js'])fs.copyFileSync(path.join(__dirname,n),path.join(out,n));
console.log('UNIVERSAL GENERADO '+JSON.stringify({files:fs.readdirSync(out),bytes:fs.statSync(path.join(out,'index.html')).size,sourceSha:crypto.createHash('sha256').update(source).digest('hex')}));
