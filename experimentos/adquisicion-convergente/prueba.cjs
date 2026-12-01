'use strict';
const {chromium}=require('playwright'),http=require('node:http'),https=require('node:https'),{execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'laboratorio-topologia-estricta'),tmp=path.join(root,'.convergente-prueba'),info=JSON.parse(fs.readFileSync(path.join(tmp,'datos.json'))),raw='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/',profile=fs.mkdtempSync(path.join(os.tmpdir(),'kipu-convergente-'));
let server,canonical,c,stop=false,old=true,slow=false,corrupt=false,requests=[],aborted=0;
(async()=>{
 const key=path.join(tmp,'test-key.pem'),cert=path.join(tmp,'test-cert.pem');execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
 const packset=new Set(info.packs.map(x=>x.hash));const first=new Set(info.packs[0].images);
 canonical=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(q,r)=>{
 if(stop)return r.destroy();const rel=new URL(q.url,'https://localhost').pathname.slice(1);requests.push(rel);let f=path.resolve(root,rel);if(old&&rel==='laboratorio-topologia-estricta/topologia.k5b')f=path.join(tmp,'anterior.k5b');
 r.setHeader('Access-Control-Allow-Origin','*');r.setHeader('Cache-Control','no-store');if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();
 const name=path.basename(f),image=/^kobalt_([a-f0-9]{64})\.webp$/.exec(name),pack=packset.has(name);
 let delay=0;if(slow&&image&&first.has(image[1]))delay=5000;
 let timer;const send=()=>{if(r.destroyed)return;let b=fs.readFileSync(f);if(corrupt&&pack&&name===info.packs[0].hash){b=Buffer.from(b);b[0]^=1}r.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':b.length});r.end(b)};
 r.on('close',()=>{clearTimeout(timer);if(delay&&!r.writableEnded)aborted++});timer=setTimeout(send,delay);
 });
 await new Promise(ok=>canonical.listen(0,'127.0.0.1',ok));const canon='https://127.0.0.1:'+canonical.address().port;
 const shell=fs.readFileSync(path.join(dir,'index.html'),'utf8').replace(raw,canon+'/').replace('connect-src https://raw.githubusercontent.com;', 'connect-src '+canon+';');
 server=http.createServer((q,r)=>{if(stop)return r.destroy();if(q.url==='/resolvedor.js'){r.writeHead(200,{'Content-Type':'text/javascript'});return r.end(fs.readFileSync(path.join(dir,'resolvedor.js')))}r.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});r.end(shell)});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port+'/';
 const open=()=>chromium.launchPersistentContext(profile,{viewport:{width:390,height:844},ignoreHTTPSErrors:true});c=await open();let p=c.pages()[0]||await c.newPage();let errors=[];p.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await p.locator('#products .product-card').first().waitFor({timeout:60000});assert.equal(await p.locator('#heroCount').innerText(),'490');assert.equal(await p.locator('#heroImages').innerText(),'189')};
 await p.goto(url);await ready();await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.dataset.photoState==='indexeddb'&&i.naturalWidth>0));
 old=false;requests=[];const update=await p.evaluate(()=>Organizacion.actualizar());assert.equal(update.id,info.head.cutHash);assert.equal(update.nuevos,1);assert(requests.includes('laboratorio-topologia-estricta/materiales/'+info.J));console.log('PASS iniciador anterior adquiere solo el JS nuevo y reconoce extensión');
 // Vaciar solo fotos para forzar competencia entre dos mecanismos.
 await p.evaluate(async()=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('kobalt-store-estricto:'+Localidad.scope,1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise(ok=>{const t=db.transaction('fotos','readwrite');t.objectStore('fotos').clear();t.oncomplete=ok});db.close()});
 slow=true;await p.reload();await ready();
 // Solicitud controlada sobre una imagen del primer paquete aún no materializada.
 const sample=info.packs[0].images.at(-1);
 const photo=await p.evaluate(async h=>{const d=await KipuSource.local(),i=d.images.find(x=>x.hash===h);const b=await KipuSource.photo(i);return {size:b.size,hash:await Localidad.sha(await b.arrayBuffer())}},sample);assert.equal(photo.hash,sample);
 await p.waitForFunction(()=>KipuSource.stats().paquetes>0&&KipuSource.stats().canceladas>0,{},{timeout:60000});
 console.log('PASS convergencia y cancelación '+JSON.stringify(await p.evaluate(()=>KipuSource.stats())));
 await p.waitForFunction(async()=>{const d=await KipuSource.local();const i=d.images.at(-1);return !!await KipuSource.readPhoto(i)},{},{timeout:180000});
 // Esperar fin de preparación, comprobar cobertura exacta y que una nueva preparación no descarga.
 await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Preparar imágenes'),{},{timeout:60000});
 const coverage=await p.evaluate(async()=>{const d=await KipuSource.local();let n=0;for(const i of d.images)if(await KipuSource.readPhoto(i))n++;return n});assert.equal(coverage,info.images);
 const before=await p.evaluate(()=>KipuSource.stats());const again=await p.evaluate(async()=>KipuSource.snapshots(await KipuSource.local(),{force:true}));const after=await p.evaluate(()=>KipuSource.stats());assert.equal(again.covered,info.images);assert.equal(after.paquetes,before.paquetes);assert.equal(after.individuales,before.individuales);console.log('PASS cobertura completa '+coverage+' y cero nuevas transferencias');
 assert.deepEqual(errors,[]);await c.close();stop=true;c=await open();await c.setOffline(true);p=c.pages()[0]||await c.newPage();await p.goto(url);await ready();await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');await p.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.dataset.photoState==='indexeddb'&&i.naturalWidth>0));console.log('PASS reapertura en frío y búsqueda offline');
 await c.close();console.log('CONVERGENTE OK '+JSON.stringify({coverage,aborted,before,after}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await c?.close().catch(()=>{});server?.close();canonical?.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});setTimeout(()=>process.exit(process.exitCode||0),300)});
