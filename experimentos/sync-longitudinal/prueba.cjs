'use strict';
const {chromium}=require('playwright'),http=require('node:http'),https=require('node:https'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),tmp=path.join(root,'.sync-prueba'),info=JSON.parse(fs.readFileSync(path.join(tmp,'datos.json'))),raw='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/',profile=fs.mkdtempSync(path.join(os.tmpdir(),'sync-'));
let server,canonical,c,phase=0,stop=false,requests=[],bad=false;
(async()=>{
 const key=path.join(tmp,'key'),cert=path.join(tmp,'cert');execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
 canonical=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(q,r)=>{
 const rel=new URL(q.url,'https://localhost').pathname.slice(1);if(stop)return r.destroy();
 let f=path.resolve(root,rel);
 for(const [i,shop] of info.shops.entries()){
 const top=shop.dir+'/topologia.k5b',suffix=i?'medusa':'kobalt';
 if(phase===0&&rel===top)f=path.join(tmp,suffix+'-anterior.k5b');
 if(phase>=3&&(rel===top||rel===top+'.corte.json'))f=path.join(tmp,suffix+'-futuro.k5b'+(rel.endsWith('.json')?'.corte.json':''));
 if(rel===shop.dir+'/materiales/'+shop.fixture)f=path.join(tmp,shop.fixture);
 }
 if(phase>=2&&(rel==='trayectoria.k5b'||rel==='trayectoria.k5b.corte.json'))f=path.join(tmp,'comercio-futuro.k5b'+(rel.endsWith('.json')?'.corte.json':''));
 r.setHeader('Access-Control-Allow-Origin','*');r.setHeader('Cache-Control','no-store');
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();
 let b=fs.readFileSync(f),status=200;const range=q.headers.range;
 if(range){const m=/^bytes=(\d+)-(\d+)$/.exec(range);if(!m||+m[2]>=b.length||+m[1]>+m[2])return r.writeHead(416).end();const size=b.length;b=b.subarray(+m[1],+m[2]+1);status=206;r.setHeader('Content-Range','bytes '+m[1]+'-'+m[2]+'/'+size);if(bad&&rel==='trayectoria.k5b'){b=Buffer.from(b);b[0]^=1}}
 if(bad&&rel==='trayectoria.k5b'&&!range&&q.method!=='HEAD'){b=Buffer.from(b);b[0]^=1}
 requests.push({rel,method:q.method,range,status,bytes:q.method==='HEAD'?0:b.length});
 r.writeHead(status,{'Content-Type':'application/octet-stream','Content-Length':b.length});r.end(q.method==='HEAD'?undefined:b);
 });
 await new Promise(ok=>canonical.listen(0,'127.0.0.1',ok));const canon='https://127.0.0.1:'+canonical.address().port;
 // Entradas reales sin modificaciones de producción. Solo adaptar origen para laboratorio.
 const shell=dir=>fs.readFileSync(path.join(root,dir,'index.html'),'utf8').replace(raw,canon+'/').replace('connect-src https://raw.githubusercontent.com;', 'connect-src '+canon+';');
 server=http.createServer((q,r)=>{if(stop)return r.destroy();const dir=q.url.startsWith('/afiliados/medusa/')?'afiliados/medusa':'laboratorio-topologia-estricta';if(q.url.endsWith('/resolvedor.js'))return r.writeHead(200,{'Content-Type':'text/javascript'}).end(fs.readFileSync(path.join(root,dir,'resolvedor.js')));r.writeHead(200,{'Content-Type':'text/html'}).end(shell(dir))});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 const open=()=>chromium.launchPersistentContext(profile,{viewport:{width:390,height:844},ignoreHTTPSErrors:true});c=await open();let p=c.pages()[0]||await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const poll=async(fn,ms=45000)=>{const until=Date.now()+ms;while(Date.now()<until){if(await fn())return;await new Promise(ok=>setTimeout(ok,250))}throw Error('No se reconoció el corte esperado')};
 const ready=async p=>{await p.locator('#products .product-card').first().waitFor({timeout:60000});assert.equal(await p.locator('#heroCount').innerText(),'490')};
 await p.goto(base+'/afiliados/medusa/');await ready(p);phase=1;
 await p.getByRole('button',{name:'Configuración',exact:true}).click();await p.locator('#configUser').fill('ADMIN');await p.locator('#configPassword').fill('12345');await p.getByRole('button',{name:'Entrar',exact:true}).click();await p.locator('#configTopology').click();await p.getByRole('button',{name:'Abrir nueva realización',exact:true}).waitFor();await p.locator('#configTopology').click();await ready(p);
 await p.waitForFunction(()=>typeof KipuSync!=='undefined'&&KipuSync.vector().length===2);assert.equal(await p.evaluate(()=>Organizacion.id),info.shops[1].head.cutHash);
 console.log('PASS última actualización manual desde semilla instalada; vector de dos trayectorias');
 await p.locator('#filtersToggle').click();await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');
 await p.locator('#copySearch').focus();await p.locator('#products [data-open]').first().click();await p.locator('#detailDialog').waitFor({state:'visible'});const link=p.url(),name=await p.locator('#detailTitle').innerText();
 // El intervalo real de 30s se comprueba, no se sustituye con llamadas manuales.
 await p.waitForFunction(()=>KipuSync.stats().iguales>=2,{}, {timeout:50000});assert.equal(await p.evaluate(()=>KipuSync.stats().bytes),0);
 console.log('PASS igualdad: cero bytes de trayectoria; '+JSON.stringify(await p.evaluate(()=>KipuSync.stats())));
 phase=2;bad=true;await p.waitForFunction(()=>KipuSync.stats().errores>=1,{}, {timeout:55000});assert.equal(await p.locator('#detailTitle').innerText(),name);assert.notEqual(await p.evaluate(async()=> (await KipuSource.local()).head.cutHash),info.commerce.head.cutHash);
 bad=false;const beforeOffline=requests.length;await c.setOffline(true);await p.waitForTimeout(300);await c.setOffline(false);await poll(async()=>await p.evaluate(async h=>(await KipuSource.local()).head.cutHash===h,info.commerce.head.cutHash),95000);assert.equal(await p.evaluate(async pos=>(await KipuSource.local()).products.find(p=>p.posicion===pos).precio,info.commerce.pos),info.commerce.price);
 assert.equal(p.url(),link);assert.equal(await p.locator('#detailTitle').innerText(),name);assert(requests.some(x=>x.rel==='trayectoria.k5b'&&x.status===206&&x.bytes===info.commerce.delta));
 console.log('PASS rango comercial, rechazo de corrupción, reintento, precio y detalle preservados');
 phase=3;await poll(async()=>await p.evaluate(async h=>(await Localidad.activo()).id===h,info.shops[1].future.cutHash),50000);assert.equal(await p.evaluate(()=>Organizacion.id),info.shops[1].head.cutHash);assert.equal(await p.locator('#detailTitle').innerText(),name);assert(requests.some(x=>x.rel==='afiliados/medusa/topologia.k5b'&&x.status===206&&x.bytes===info.shops[1].future.size-info.shops[1].head.size));
 await p.locator('#closeDetail').click();await p.waitForFunction(h=>Organizacion.id===h,info.shops[1].future.cutHash,{timeout:40000});await ready(p);assert.equal(await p.locator('#search').inputValue(),'fuente agua');console.log('PASS topología automática por sufijo, activación al cerrar detalle, pregunta conservada');
 const k=await c.newPage();await k.goto(base+'/laboratorio-topologia-estricta/');await ready(k);await k.waitForFunction(()=>typeof KipuSync!=='undefined'&&KipuSync.vector().length===2);assert.equal(await k.evaluate(()=>Organizacion.id),info.shops[0].future.cutHash);assert.equal(await k.title(),'Kobalt Store — Catálogo y ofertas');assert.equal(await k.evaluate(async()=> (await KipuSource.local()).head.cutHash),info.commerce.head.cutHash);await k.close();
 await p.evaluate(()=>navigator.serviceWorker.ready);await c.setOffline(true);const n=requests.length;await p.reload();await ready(p);await p.waitForTimeout(1000);assert.equal(requests.length,n);assert.equal(await p.locator('#search').inputValue(),'fuente agua');assert.deepEqual(errors,[]);await c.close();stop=true;c=await open();await c.setOffline(true);p=c.pages()[0]||await c.newPage();await p.goto(link);await ready(p);await p.locator('#detailDialog').waitFor({state:'visible'});assert.equal(await p.locator('#detailTitle').innerText(),name);console.log('PASS ambas tiendas, offline y reapertura fría');
 await c.close();console.log('SYNC OK');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await c?.close().catch(()=>{});server?.close();canonical?.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});setTimeout(()=>process.exit(process.exitCode||0),300)});
