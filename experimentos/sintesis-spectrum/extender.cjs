'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'laboratorio-topologia-estricta'),mat=path.join(out,'materiales'),tmp=path.join(root,'.spectrum-prueba');
const get=p=>fs.readFileSync(path.join(root,p),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const core=['original/k2p.js','original/k4b.js','original/k5b.js','almacen.js','nucleo.js','ambiente.js','recursivo.js'].map(p=>get('kipu/'+p)).join('\n;\n');
const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,console});ctx.window=ctx;vm.runInContext(core+'\n;'+get('experimentos/topologia/topologia.js')+'\n;'+get('experimentos/topologia-estricta/estricta.js'),ctx);
const {N,A,R,T,E}=vm.runInContext('({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',ctx);
const open=async b=>{const st=N.memoria();await N.restaurar(st,new Uint8Array(b),A.usar(N));return R.conectar(N,A,st)};
(async()=>{
 const file=path.join(out,'topologia.k5b'),before=fs.readFileSync(file),t=await open(before),old=await E.abrir(t);
 assert.equal(old.head.cutHash,'1c60a9c426e7d0cfa48f7231ba275988c5e04b1f9880a79a97c734f1af8ecfba','Reconocer nueva cabeza antes de extender');
 let js=fs.readFileSync(path.join(mat,old.ui[1]),'utf8');assert.equal(hash(Buffer.from(js)),old.ui[1]);

 let html=fs.readFileSync(path.join(mat,old.ui[0]),'utf8');assert.equal(hash(Buffer.from(html)),old.ui[0]);
 function hrep(a,b){assert(html.includes(a),a);html=html.replace(a,b)}
 hrep('<a class="brand" href="./"','<a id="brandHome" class="brand" href="#/"');
 hrep('<button id="clear"','<div id="suggestions" role="listbox" hidden></div><button id="clear"');
 hrep('</div><nav class="nav"','<button id="themeMode" class="sync" type="button" aria-label="Cambiar tema">Tema: auto</button></div><nav class="nav"');
 const ta=html.indexOf('<div class="toolbar">'),tb=html.indexOf('<p class="catalog-note"',ta);assert(ta>=0&&tb>ta);
 let toolbar=html.slice(ta,tb).replace('<div class="toolbar">','<div class="toolbar" id="filterPanel"><button id="filtersToggle" type="button" aria-expanded="false">Filtros</button>').replace('<label class="select-wrap"><span>Ordenar','<label class="select-wrap order-wrap"><span>Ordenar').replace(/<\/div>$/,'<label class="select-wrap" hidden><span>Color</span><select id="color"><option value="">Todos los colores</option></select></label><label class="select-wrap" hidden><span>Talla</span><select id="talla"><option value="">Todas las tallas</option></select></label><div class="spectrum-tools"><button id="gridView" type="button" aria-pressed="true">Cuadrícula</button><button id="listView" type="button" aria-pressed="false">Lista</button><select id="density" aria-label="Productos por fila"><option value="3">3</option><option value="4">4</option><option value="5" selected>5</option><option value="6">6</option></select></div></div>');
 html=html.slice(0,ta)+'<div id="activeChips"></div><button id="copySearch" type="button">Copiar enlace</button><p id="routeStatus" role="status"></p><input id="shareFallback" aria-label="Enlace para copiar" readonly hidden>'+html.slice(tb);
 hrep('</nav></header>','</nav>'+toolbar+'</header>');
 hrep('</head>','<style>'+get('experimentos/sintesis-spectrum/spectrum.css')+'</style></head>');
 const H=hash(Buffer.from(html));fs.writeFileSync(path.join(mat,H),html);
 function rep(a,b){assert(js.includes(a),a);js=js.replace(a,b)}
 rep(' const priced=p=>',get('experimentos/sintesis-spectrum/rutas.js')+'\n const priced=p=>');
 rep("const q=norm($('search').value),category=$('category').value,pf=$('priceFilter').value,active=S.collection!=='all'||q||category||pf;","const q=norm($('search').value),category=$('category').value,pf=$('priceFilter').value,active=S.collection!=='all'||q||category||pf||V.filters.color||V.filters.talla;");
 rep("&&collectionMatch(p)&&(!category","&&collectionMatch(p)&&['color','talla'].every(k=>!V.filters[k]||(V.attrs.get(p.posicion)?.[k]||[]).some(v=>norm(v)===V.filters[k]))&&(!category");
 rep("const mode=$('sort').value;if(mode","const mode=$('sort').value;if(mode");
 rep("$('home').hidden=!!active;","V.rows=rows.map(x=>x.p.posicion);activeChips();$('home').hidden=!!active;");
 rep("S.searchFields=new Map(S.products.map(p=>[p.posicion,[p.nombre,p.sku,p.entidad,String(p.posicion),cat(p)].map(norm)]));","V.attrs=new Map(S.products.map(p=>[p.posicion,attributes(p)]));facets();S.searchFields=new Map(S.products.map(p=>[p.posicion,[p.nombre,p.sku,p.entidad,String(p.posicion),cat(p),...V.attrs.get(p.posicion).color,...V.attrs.get(p.posicion).talla].map(norm)]));");
 rep("$('content').hidden=false;render();}","$('content').hidden=false;if(!V.initialized){V.initialized=true;applyRoute()}else render();}");
 rep("async function refresh(force=false){","async function refresh(force=false){V.identity=(await Organizacion.comercio()).identidad;");
 rep("S.detail={pos,photo};const body=","if(!V.applying&&S.detail?.pos!==pos)writeRoute(pos);S.detail={pos,photo};const body=");
 rep("Detalle de producto · '+esc(id(p))+'</span><button class=\"close-btn\" id=\"closeDetail\" aria-label=\"Cerrar detalle\">×</button>","Detalle de producto · '+esc(id(p))+'</span><div class=\"detail-nav\"><button id=\"prevProduct\" '+(V.rows.indexOf(pos)<=0?'disabled':'')+'>Anterior</button><button id=\"nextProduct\" '+(V.rows.indexOf(pos)<0||V.rows.indexOf(pos)>=V.rows.length-1?'disabled':'')+'>Siguiente</button><button class=\"close-btn\" id=\"closeDetail\" aria-label=\"Cerrar detalle\">Volver al catálogo</button></div>");
 rep('<button id="copy" class="primary">Copiar referencia</button>','<button id="copyLink" class="primary">Copiar enlace</button><button id="copy" class="primary">Copiar referencia</button>');
 rep("else if(e.target.closest('#copy'))","else if(e.target.closest('#copyLink'))await share(S.detail.pos);else if(e.target.closest('#prevProduct'))detail(V.rows[V.rows.indexOf(S.detail.pos)-1]);else if(e.target.closest('#nextProduct'))detail(V.rows[V.rows.indexOf(S.detail.pos)+1]);else if(e.target.closest('#copy'))");
 rep("if(scroll)$('catalogo').scrollIntoView({block:'start'});","writeRoute();if(scroll)$('catalogo').scrollIntoView({block:'start'});");
 rep("$('clear').hidden=true;render();","$('clear').hidden=true;for(const k of ['color','talla']){$(k).value='';V.filters[k]=''}render();");
 rep("$('search').addEventListener('input',()=>{S.limit=40;S.collection='all';$('category').value='';render();});","$('search').addEventListener('input',()=>{S.limit=40;S.collection='all';render();writeRoute(undefined,true);});");
 for(const pattern of ["$('search').value='';S.limit=40;render();$('search').focus();","S.limit=40;render();","S.limit=40;S.collection='all';render();","S.grouped=true;S.limit=40;render();","S.grouped=false;S.limit=40;render();"]){if(js.includes(pattern))js=js.replaceAll(pattern,pattern.replace('render();','render();writeRoute();'))}
 rep("S.detail=null;});refresh();","S.detail=null;if(readRoute().path.startsWith('/producto/'))writeRoute(undefined,true);});setupSpectrum();refresh();");
 new vm.Script(js);const J=hash(Buffer.from(js));fs.writeFileSync(path.join(mat,J),js);
 const packs=Array.from(await old.query(E.at(0,3)),x=>x.emit);
 await t.api.asignar([{tabla:'Realizacion',entidad:0,dimension:'r',valor:T.codificar({emit:H})},{tabla:'Realizacion',entidad:1,dimension:'r',valor:T.codificar({emit:J})}],'sintesis-spectrum');
 const after=Buffer.from(await t.exportar()),next=await E.abrir(await open(after));
 assert(after.subarray(0,before.length).equals(before));assert.deepEqual(Array.from(next.ui),[H,J]);assert.deepEqual(Array.from(await next.query(E.at(0,3)),x=>x.emit),packs);assert.equal(next.fuente,old.fuente);assert.equal(next.comercio.trajectory,old.comercio.trajectory);assert.deepEqual(Array.from((await E.abrir(t,old.head)).ui),Array.from(old.ui));
 fs.mkdirSync(tmp,{recursive:true});fs.writeFileSync(path.join(tmp,'anterior.k5b'),before);fs.writeFileSync(path.join(tmp,'datos.json'),JSON.stringify({head:next.head,H,J,oldJ:old.ui[1],packs,old:old.head}));fs.writeFileSync(file,after);
 console.log('EXTENSION SPECTRUM '+JSON.stringify({before:before.length,after:after.length,delta:after.length-before.length,J,corte:next.head.cutHash,paquetes:packs.length}))
})().catch(e=>{console.error(e);process.exitCode=1});
