'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'afiliados/medusa'),mat=path.join(out,'materiales'),tmp=path.join(root,'.medusa-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};

(async()=>{
 const shared=path.join(root,'laboratorio-topologia-estricta'),before=fs.readFileSync(path.join(shared,'topologia.k5b')),old=await E.abrir(await open(before));
 assert.equal(before.length,4170);assert.deepEqual(Array.from(old.ui),['e5e153c24020d99b7c244e9641b4e3c3a0485fd212a3343c09e9c2d0e3232ae1','f6ac113975b508289e83629e3032b71d93ce68ad34061671c5e9ed2b22520d42']);
 const exact=h=>{const b=fs.readFileSync(path.join(shared,'materiales',h));assert.equal(hash(b),h);return b};
 const J=old.ui[1],F=old.fuente,packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);assert.equal(packs.length,33);exact(J);exact(F);for(const h of packs)exact(h);
 assert(!fs.existsSync(path.join(out,'topologia.k5b')),'Medusa ya tiene historia: extender, no regenerar');
 fs.mkdirSync(mat,{recursive:true});fs.mkdirSync(tmp,{recursive:true});
 let html=exact(old.ui[0]).toString('utf8');
 function rep(a,b){assert(html.includes(a),a);html=html.replace(a,b)}
 // Los dos originales SVG quedan intactos; se embeben como símbolos para no requerir otra adquisición ni relajar CSP.
 const logo=(n,id)=>{const s=fs.readFileSync(path.join(out,'marca',n),'utf8');assert(!/<script|<foreignObject|onload=|href=|url\(/i.test(s));const m=s.match(/<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);assert(m);return '<symbol id="'+id+'" viewBox="'+m[1]+'">'+m[2]+'</symbol>'};
 const a=html.indexOf('<body><svg'),b=html.indexOf('</svg>',a)+6;assert(a>=0&&b>a);
 html=html.slice(0,a)+'<body><svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>'+logo('medusa-fondo-claro.svg','medusa-claro')+logo('medusa-fondo-oscuro.svg','medusa-oscuro')+'</defs></svg>'+html.slice(b);
 const mark='<svg class="brand-mark" viewBox="0 0 840 845" aria-hidden="true"><use class="medusa-light" href="#medusa-claro" width="840" height="845"/><use class="medusa-dark" href="#medusa-oscuro" width="840" height="845"/></svg>';
 const beforeLogo='<svg class="brand-mark" viewBox="0 0 48 48" aria-hidden="true"><use href="#klogo" width="48" height="48"/></svg><span>KOBALT<strong>STORE</strong></span>';
 assert.equal(html.split(beforeLogo).length,3);html=html.replaceAll(beforeLogo,mark);
 html=html.replaceAll('Kobalt Store','Medusa').replaceAll('Explora Kobalt','Descubre Medusa').replace('Grandes hallazgos. <strong>Mejores precios.</strong>','Un mar de <strong>posibilidades.</strong>').replace('Descubre nuestras categorías, compara precios y encuentra la opción que más te guste.','Encuentra pequeños y grandes descubrimientos para tu día a día. Explora, elige y comparte tus favoritos.').replace('Un catálogo, muchas formas de descubrirlo.','Descubre a tu manera.').replace('<b>Arquitectura Kipu</b><p>Lectura local · Imágenes verificadas · Variantes autónomas</p>','<b>Catálogo asociado</b><p>Productos de Kobalt Store presentados por Medusa. Disponibilidad y compra sujetas a confirmación.</p>');
 // Paleta de los SVG, con contraste para texto y botones.
 const css=String.raw`
:root{--canvas:#fff8fc;--base:#fff;--subtle:#fff3fa;--muted-bg:#f9eaf4;--raised:#fff;--glass:rgb(255 248 252/.96);--ink:#1a0b2e;--ink-2:#462b51;--ink-3:#765e7c;--ink-4:#806b85;--primary:#b40060;--secondary:#7520c7;--info:#8e2cf5;--ok:#08796f;--spectrum:linear-gradient(105deg,#b40060,#7520c7);--f-display:"Avenir Next","Segoe UI",system-ui,sans-serif}
:root[data-k-theme=dark]{--canvas:#110b1d;--base:#1d142a;--subtle:#21172e;--muted-bg:#302039;--raised:#291b37;--glass:rgb(17 11 29/.96);--ink:#fff5fd;--ink-2:#eed6e9;--ink-3:#c1a6c7;--ink-4:#a68cab;--primary:#ff73bb;--secondary:#c69aff;--info:#ff0a7e;--spectrum:linear-gradient(105deg,#c40068,#7623c4)}
.brand-mark,.footer-brand .brand-mark{width:64px;height:64px;filter:none}.brand:hover .brand-mark{transform:none}.medusa-dark{display:none}[data-k-theme=dark] .medusa-light{display:none}[data-k-theme=dark] .medusa-dark{display:block}
.hero{background:#241138}.hero::before{background:conic-gradient(from 210deg at 70% 55%,#ff0a7e,#8e2cf5,#00cdbe,#0a84ff,#ff0a7e);opacity:.52}.hero::after{background:radial-gradient(80% 90% at 12% 50%,#241138 28%,#24113899 65%,transparent)}.hero h1 strong{background:linear-gradient(100deg,#ff79bd,#c9a2ff,#79efe5);background-clip:text;-webkit-background-clip:text;color:transparent}.eyebrow::before{background:#ff79bd}.deal-tag{background:#b40060}.tag{color:#7520c7}.hero p{color:#f1d9ec}.hero-meta{color:#cbb5d7}.product-card .media,.collection .media,.detail-main{background:#f8f4f7}.media img{mix-blend-mode:normal}.product-card{border-radius:18px}.hero{min-height:360px}.hero-visual{min-height:300px}
@media(max-width:720px){.brand-mark{width:46px;height:46px}.header-inner{gap:6px}.hero{min-height:0}.hero-visual{min-height:205px}.hero h1{font-size:34px}.hero-copy{gap:12px}.header-inner .brand>span{display:none}}
`;
 rep('</style></head>',css+'\n</style></head>');assert(!/data:image|<script|<link rel="stylesheet"/i.test(html));
 const H=hash(Buffer.from(html));fs.writeFileSync(path.join(mat,H),html);
 // Génesis independiente, mismo perfil posicional; no copiar binario comercial, JS, imágenes ni paquetes.
 const t=R.conectar(N,A,N.memoria()),asign=(tabla,entidad,d)=>({tabla,entidad:String(entidad),dimension:'r',valor:T.codificar(d)});
 await t.api.asignar([asign('Raiz',0,E.q(1,'all')),asign('Raiz',1,E.q(2,'last')),asign('Raiz',2,E.q(3,'last')),asign('Raiz',3,E.q(4,'all')),asign('Realizacion',0,{emit:H}),asign('Realizacion',1,{emit:J}),asign('Comercio',0,old.comercio),asign('Adquisicion',0,{emit:F}),...packs.map((h,i)=>asign('Paquetes',i,{emit:h}))],'genesis-medusa');
 const bytes=Buffer.from(await t.exportar()),next=await E.abrir(await open(bytes));assert.deepEqual(Array.from(next.ui),[H,J]);assert.equal(next.fuente,F);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);
 fs.writeFileSync(path.join(out,'topologia.k5b'),bytes);
 let shell=fs.readFileSync(path.join(shared,'index.html'),'utf8');
 function sh(a,b){assert(shell.includes(a),a);shell=shell.replace(a,b)}
 sh("main/laboratorio-topologia-estricta/topologia.k5b');","main/afiliados/medusa/topologia.k5b');");
 sh("const BASE=new URL('./',RAIZ),dec=new TextDecoder(),exactos=new URL('materiales/',BASE);","const BASE=new URL('../../laboratorio-topologia-estricta/',RAIZ),dec=new TextDecoder(),exactos=new URL('materiales/',BASE),visuales=new URL('materiales/',RAIZ);");
 sh("async function exacto(h){","async function exacto(h,origen=exactos){");
 sh("recibir(new URL(h,exactos))","recibir(new URL(h,origen))");
 sh("const html=await exacto(t.ui[0]),js=await exacto(t.ui[1]);","const html=await exacto(t.ui[0],visuales),js=await exacto(t.ui[1]);");
 shell=shell.replace('<title>Kobalt · iniciador topológico</title>','<title>Medusa · iniciador topológico</title>').replace('<h1>Kobalt Store</h1>','<h1>Medusa</h1>');
 fs.writeFileSync(path.join(out,'index.html'),shell);fs.copyFileSync(path.join(shared,'resolvedor.js'),path.join(out,'resolvedor.js'));
 const info={bytes:bytes.length,head:next.head,H,J,F,packs:packs.length,commerce:next.comercio.trajectory,original:hash(before)};
 fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify(info));console.log('MEDUSA GENESIS '+JSON.stringify(info));
})().catch(e=>{console.error(e);process.exitCode=1});
