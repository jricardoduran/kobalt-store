'use strict';
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'laboratorio-topologia'),fixture=path.join(root,'.topologia-prueba'),info=JSON.parse(fs.readFileSync(path.join(fixture,'datos.json'))),profile=fs.mkdtempSync(path.join(os.tmpdir(),'kipu-topo-'));let newer=false,stop=false,requests=[],server;
const content=p=>({html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp'}[p.split('.').pop()]||'application/octet-stream');
(async()=>{server=http.createServer((q,r)=>{if(stop)return r.destroy();const u=new URL(q.url,'http://localhost'),rel=u.pathname.slice(1)||'index.html';requests.push(rel);let p=path.resolve(root,rel);if(rel==='laboratorio-topologia/')p=path.join(dir,'index.html');if(rel==='laboratorio-topologia/topologia.k5b'&&newer)p=path.join(fixture,'v1.k5b');if(!p.startsWith(root+path.sep))return r.writeHead(403).end();fs.readFile(p,(e,b)=>{if(e)return r.writeHead(404).end();r.writeHead(200,{'Content-Type':content(p),'Cache-Control':'no-store'});r.end(b)})});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port+'/laboratorio-topologia/';
 const open=async()=>chromium.launchPersistentContext(profile,{headless:true,viewport:{width:390,height:844}});let c=await open(),p=c.pages()[0]||await c.newPage();let errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')console.log('BROWSER',m.text())});
 await p.goto(url);await p.locator('#products .product-card').first().waitFor({timeout:90000});await p.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.dataset.photoState==='indexeddb'&&i.naturalWidth>0),null,{timeout:60000});
 assert.equal(await p.locator('#heroCount').innerText(),'490');assert.equal(await p.locator('#heroImages').innerText(),'189');
 assert.equal(await p.evaluate(async()=>Object.keys((await Localidad.activo()).files).length),info.files);
 await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');
 // Esperar a que el chequeo inicial termine para no interferir con el cierre.
 await p.waitForTimeout(2500);assert.deepEqual(errors,[]);await c.close();console.log('PASS primera adquisición, catálogo real, búsqueda, fotos en IndexedDB');
 // Cerrar realmente Chromium y reiniciar mismo perfil sin servidor ni red.
 stop=true;c=await open();await c.setOffline(true);p=c.pages()[0]||await c.newPage();errors=[];p.on('pageerror',e=>errors.push(e.message));const seen=[];p.on('response',r=>seen.push({url:r.url(),local:r.headers()['x-kipu-local']}));
 await p.goto(url);await p.locator('#products .product-card').first().waitFor({timeout:90000});await p.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.dataset.photoState==='indexeddb'&&i.naturalWidth>0),null,{timeout:60000});
 assert(seen.some(r=>r.url.includes('/app/')&&r.local==='indexeddb'));assert(seen.some(r=>r.url.endsWith('/ui/tienda.js')&&r.local==='indexeddb'));
 await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');assert.deepEqual(errors,[]);
 console.log('PASS cierre completo, reapertura en frío offline, scripts desde IndexedDB, búsqueda e imagen local');
 // Nueva publicación: solo una hoja de UI cambia, y la topología conserva su prefijo.
 stop=false;newer=true;await c.setOffline(false);await p.waitForTimeout(1500);requests=[];const result=await p.evaluate(()=>Organizacion.actualizar());const active=await p.evaluate(()=>Localidad.activo());assert.notEqual(active.id,info.head.cutHash);const materialRequests=requests.filter(x=>x.startsWith('laboratorio-topologia/materiales/'));assert(materialRequests.every(x=>x.endsWith(info.newHash)),JSON.stringify(materialRequests));
 await p.goto(url);await p.locator('#products .product-card').first().waitFor({timeout:90000});assert.equal(await p.evaluate(()=>document.documentElement.dataset.releasePrueba),'1');console.log('PASS actualización de topología y hoja única; materiales solicitados',materialRequests.length,'estado',result);
 await c.close();console.log('RESULTADO PILOTO OK');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server?.close();fs.rmSync(profile,{recursive:true,force:true});setTimeout(()=>process.exit(process.exitCode||0),500)});
