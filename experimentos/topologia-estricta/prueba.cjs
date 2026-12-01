'use strict';
const {chromium}=require('playwright'),http=require('node:http'),https=require('node:https'),{execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'laboratorio-topologia-estricta'),tmp=path.join(root,'.estricta-prueba'),info=JSON.parse(fs.readFileSync(path.join(tmp,'datos.json'))),raw='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/',profile=fs.mkdtempSync(path.join(os.tmpdir(),'kipu-estricta-'));
let newer=false,stop=false,server,canonicalServer,canonicalOrigin,requests=[],c;
(async()=>{
 const key=path.join(tmp,'test-key.pem'),cert=path.join(tmp,'test-cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
 canonicalServer=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(q,r)=>{
 if(stop)return r.destroy();const rel=new URL(q.url,'https://localhost').pathname.slice(1);requests.push(rel);
 let f=path.resolve(root,rel);if(rel==='laboratorio-topologia-estricta/topologia.k5b'&&newer)f=path.join(tmp,'v1.k5b');
 r.setHeader('Access-Control-Allow-Origin','*');r.setHeader('Cache-Control','no-store');
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();
 r.writeHead(200,{'Content-Type':'application/octet-stream'});r.end(fs.readFileSync(f))
 });
 await new Promise(ok=>canonicalServer.listen(0,'127.0.0.1',ok));canonicalOrigin='https://127.0.0.1:'+canonicalServer.address().port;
 // Solo el entorno de prueba sustituye la coordenada física inicial y la CSP. El artefacto publicado queda intacto.
 const testShell=fs.readFileSync(path.join(dir,'index.html'),'utf8').replace(raw,canonicalOrigin+'/').replace('connect-src https://raw.githubusercontent.com;', 'connect-src '+canonicalOrigin+';');
 server=http.createServer((q,r)=>{if(stop)return r.destroy();const u=new URL(q.url,'http://localhost'),m=/^\/(pages|godaddy)\/(index\.html|resolvedor\.js)?$/.exec(u.pathname);if(!m)return r.writeHead(404).end();const name=m[2]||'index.html';r.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript':'text/html','Cache-Control':'no-store'});r.end(name==='index.html'?testShell:fs.readFileSync(path.join(dir,name)))});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
 const open=()=>chromium.launchPersistentContext(profile,{viewport:{width:390,height:844},ignoreHTTPSErrors:true});c=await open();let p=c.pages()[0]||await c.newPage();
 let errors=[];p.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await p.locator('#products .product-card').first().waitFor({timeout:60000});assert.equal(await p.locator('#heroCount').innerText(),'490');assert.equal(await p.locator('#heroImages').innerText(),'189');await p.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.dataset.photoState==='indexeddb'&&i.naturalWidth>0),null,{timeout:60000});await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos')};
 for(const mount of ['pages','godaddy']){if(mount==='godaddy'){await p.close();p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));}requests=[];await p.goto(origin+'/'+mount+'/');await ready();assert.equal(requests.filter(x=>!x.startsWith('imagenes/'))[0],'laboratorio-topologia-estricta/topologia.k5b');assert.equal(requests.filter(x=>x.includes('/materiales/')).length,3);assert.deepEqual(errors,[]);await p.evaluate(async()=>{await navigator.serviceWorker.ready});console.log('PASS '+mount+' primera adquisición desde única raíz, 490 productos, 189 ofertas, 27 búsqueda')}
 await c.close();stop=true;c=await open();await c.setOffline(true);p=c.pages()[0]||await c.newPage();errors=[];p.on('pageerror',e=>errors.push(e.message));const response=await p.goto(origin+'/godaddy/');assert.equal(response.headers()['x-kipu-entrada'],'local');await ready();assert.deepEqual(errors,[]);console.log('PASS reapertura en frío sin servidor; iniciador local, HTML y JS Blob/IndexedDB');
 stop=false;await c.setOffline(false);newer=true;requests=[];const res=await p.evaluate(()=>Organizacion.actualizar());assert.equal(res.nuevos,1);assert.equal(requests.filter(x=>x.includes('/materiales/')).length,1);assert(requests.some(x=>x.endsWith(info.newHash)));await p.reload();await ready();assert.equal(await p.evaluate(()=>document.documentElement.dataset.releasePrueba),'1');assert.deepEqual(errors,[]);console.log('PASS una referencia actualizada, un material adquirido; '+JSON.stringify(res));
 await c.close();console.log('PILOTO ESTRICTO OK')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await c?.close().catch(()=>{});server?.close();canonicalServer?.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});setTimeout(()=>process.exit(process.exitCode||0),300)});
