'use strict';
const {chromium}=require('playwright'),http=require('node:http'),https=require('node:https'),{execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'laboratorio-topologia-estricta'),tmp=path.join(root,'.adaptativa-prueba'),info=JSON.parse(fs.readFileSync(path.join(tmp,'datos.json'))),raw='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/',profile=fs.mkdtempSync(path.join(os.tmpdir(),'kipu-adaptativa-'));
let server,canonical,c,stop=false,slow=false,delayCommerce=false,requests=[],aborted=0;
(async()=>{
 const key=path.join(tmp,'test-key.pem'),cert=path.join(tmp,'test-cert.pem');execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
 canonical=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(q,r)=>{
 const rel=new URL(q.url,'https://localhost').pathname.slice(1);requests.push(rel);if(stop)return r.destroy();let f=path.resolve(root,rel);
 r.setHeader('Access-Control-Allow-Origin','*');r.setHeader('Cache-Control','no-store');if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();
 const wait=delayCommerce&&rel==='trayectoria.k5b'?10000:slow&&rel.startsWith('imagenes/')?100:0;
 const timer=setTimeout(()=>{if(r.destroyed)return;const b=fs.readFileSync(f);r.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':b.length});r.end(b)},wait);r.on('close',()=>{clearTimeout(timer);if(wait&&!r.writableEnded)aborted++})
 });
 await new Promise(ok=>canonical.listen(0,'127.0.0.1',ok));const canon='https://127.0.0.1:'+canonical.address().port;
 const shell=fs.readFileSync(path.join(dir,'index.html'),'utf8').replace(raw,canon+'/').replace('connect-src https://raw.githubusercontent.com;', 'connect-src '+canon+';');
 server=http.createServer((q,r)=>{if(stop)return r.destroy();if(q.url==='/resolvedor.js'){r.writeHead(200,{'Content-Type':'text/javascript'});return r.end(fs.readFileSync(path.join(dir,'resolvedor.js')))}r.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});r.end(shell)});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port+'/';
 const open=()=>chromium.launchPersistentContext(profile,{viewport:{width:390,height:844},ignoreHTTPSErrors:true});c=await open();let p=c.pages()[0]||await c.newPage();let errors=[];p.on('pageerror',e=>errors.push(e.message));
 // Simula la señal de red lenta sin afirmar una medición física de 2G.
 await p.addInitScript(()=>{Object.defineProperty(navigator,'connection',{configurable:true,get:()=>({effectiveType:window.__tipoRed||'2g',saveData:false})})});
 slow=true;await p.goto(url);await p.locator('#products .product-card').first().waitFor({timeout:60000});assert.equal(await p.locator('#heroCount').innerText(),'490');
 assert.equal(await p.getByRole('button',{name:'Preparar imágenes',exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'Pausar',exact:true}).count(),0);assert.equal(await p.getByText('Preparación de imágenes locales',{exact:true}).count(),0);
 await p.waitForFunction(()=>KipuSource.stats().guardadas>=12);const count=await p.evaluate(()=>KipuSource.stats());assert.equal(count.paquetes,0);assert(count.individuales>0);console.log('PASS 2G declarada: adquisición automática individual, sin controles '+JSON.stringify(count));
 await p.evaluate(()=>navigator.serviceWorker.ready);await c.setOffline(true);await p.waitForFunction(()=>navigator.onLine===false);
 const n=requests.length;const start=Date.now();await p.locator('#refresh').click();await p.getByRole('button',{name:'Consultar topología',exact:true}).click();await p.getByRole('button',{name:'Se conserva la localidad',exact:true}).waitFor({timeout:2000});await p.waitForTimeout(400);assert.equal(requests.length,n);assert(Date.now()-start<3000);
 await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');console.log('PASS sin red: ambos botones sin solicitudes remotas, búsqueda local');
 slow=false;await p.evaluate(()=>window.__tipoRed='4g');await c.setOffline(false);await p.waitForFunction(()=>KipuSource.stats().paquetes>0,{},{timeout:60000});
 // Interrumpir una actualización comercial activa; debe salir sin esperar a la respuesta.
 delayCommerce=true;const before=requests.filter(x=>x==='trayectoria.k5b').length;await p.locator('#refresh').click();await p.waitForFunction(()=>document.getElementById('refresh').disabled);for(let i=0;i<100&&requests.filter(x=>x==='trayectoria.k5b').length===before;i++)await new Promise(ok=>setTimeout(ok,30));assert(requests.filter(x=>x==='trayectoria.k5b').length>before);
 await c.setOffline(true);await p.waitForFunction(()=>!document.getElementById('refresh').disabled,{},{timeout:3000});console.log('PASS interrupción de actualización comercial activa');
 delayCommerce=false;await c.setOffline(false);
 await p.waitForFunction(async()=>{const d=await KipuSource.local();return !!await KipuSource.readPhoto(d.images.at(-1))},{},{timeout:180000});
 // Comprobar todas, no solo la última.
 let coverage=0;for(let i=0;i<30;i++){coverage=await p.evaluate(async()=>{let n=0;for(const i of (await KipuSource.local()).images)if(await KipuSource.readPhoto(i))n++;return n});if(coverage===1650)break;await p.waitForTimeout(500)}assert.equal(coverage,1650);console.log('PASS reanudación automática y cobertura '+coverage);
 assert.deepEqual(errors,[]);await c.close();stop=true;c=await open();await c.setOffline(true);p=c.pages()[0]||await c.newPage();await p.goto(url);await p.locator('#products .product-card').first().waitFor({timeout:60000});await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');await p.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.dataset.photoState==='indexeddb'&&i.naturalWidth>0));console.log('PASS reapertura offline; sin panel');
 await c.close();console.log('ADAPTATIVA OK '+JSON.stringify({coverage,aborted}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await c?.close().catch(()=>{});server?.close();canonical?.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});setTimeout(()=>process.exit(process.exitCode||0),300)});
