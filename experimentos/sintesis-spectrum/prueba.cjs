'use strict';
const {chromium}=require('playwright'),http=require('node:http'),https=require('node:https'),{execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'laboratorio-topologia-estricta'),tmp=path.join(root,'.spectrum-prueba'),info=JSON.parse(fs.readFileSync(path.join(tmp,'datos.json'))),raw='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/',profile=fs.mkdtempSync(path.join(os.tmpdir(),'kipu-adaptativa-'));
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
 const ready=async()=>{await p.locator('#products .product-card').first().waitFor({timeout:60000});assert.equal(await p.locator('#heroCount').innerText(),'490');await p.waitForFunction(()=>document.querySelector('#configuracion')&&!Array.from(document.body.children).some(e=>e.firstChild?.nodeType===3&&e.firstChild.textContent.startsWith('Topología reconocida ')))};
 async function enter(pass='12345'){await p.locator('#configUser').fill('ADMIN');await p.locator('#configPassword').fill(pass);await p.getByRole('button',{name:'Entrar',exact:true}).click()}
 async function config(){await p.getByRole('button',{name:'Configuración',exact:true}).click();await p.locator('#configLogin').waitFor({state:'visible'});}

 await p.goto(url);await ready();assert.equal(await p.locator('#refresh').isVisible(),false);
 await p.locator('#filtersToggle').click();await p.locator('#individual').click();await p.locator('#search').fill('fuente agua');assert.equal(await p.locator('#resultCount').innerText(),'27 productos');const search=p.url();assert(search.includes('q=fuente+agua'));assert(await p.locator('#suggestions button').count()>0);
 await p.locator('#listView').click();assert(await p.locator('#products').evaluate(e=>e.classList.contains('spectrum-list')));
 await p.locator('#products [data-open]').first().click();await p.locator('#detailDialog').waitFor({state:'visible'});const product=p.url(),name=await p.locator('#detailTitle').innerText();assert(product.includes('#/producto/'));assert(product.includes('t=kobalt-store-05'));
 await p.goBack();await p.locator('#detailDialog').waitFor({state:'hidden'});assert.equal(await p.locator('#search').inputValue(),'fuente agua');await p.goForward();await p.locator('#detailDialog').waitFor({state:'visible'});assert.equal(await p.locator('#detailTitle').innerText(),name);
 await p.evaluate(()=>navigator.serviceWorker.ready);await c.setOffline(true);await p.reload();await ready();await p.locator('#detailDialog').waitFor({state:'visible'});assert.equal(await p.locator('#detailTitle').innerText(),name);await p.locator('#closeDetail').click();assert.equal(await p.locator('#resultCount').innerText(),'27 productos');
 if(!(await p.locator('#filterPanel').evaluate(e=>e.classList.contains('expanded'))))await p.locator('#filtersToggle').click();assert(await p.locator('#filterPanel').evaluate(e=>e.classList.contains('expanded')));assert.equal(await p.locator('#search').evaluate(e=>getComputedStyle(e).fontSize),'16px');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await config();await enter('1234');assert(await p.locator('#configError').isVisible());await enter();const n=requests.length;await p.locator('#refresh').click();await p.getByText('Sin conexión. Se conserva el catálogo local.',{exact:true}).waitFor();await p.locator('#configTopology').click();await p.getByText('Sin conexión. Se conserva la topología local.',{exact:true}).waitFor();assert.equal(requests.length,n);await p.locator('#configClose').click();
 assert.deepEqual(errors,[]);console.log('PASS búsqueda lógica, enlace producto, atrás/adelante, recarga offline, lista, filtros móvil y configuración');
 await c.close();stop=true;c=await open();await c.setOffline(true);p=c.pages()[0]||await c.newPage();await p.goto(product);await ready();await p.locator('#detailDialog').waitFor({state:'visible'});assert.equal(await p.locator('#detailTitle').innerText(),name);console.log('PASS enlace directo de producto en reapertura fría offline');
 await c.close();console.log('SPECTRUM OK')

})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await c?.close().catch(()=>{});server?.close();canonical?.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});setTimeout(()=>process.exit(process.exitCode||0),300)});
