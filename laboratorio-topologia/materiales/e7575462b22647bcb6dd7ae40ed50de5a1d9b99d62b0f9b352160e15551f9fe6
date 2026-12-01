'use strict';
// El DOM nunca recibe URL de red. Las fotos se solicitan al almacén por hash.
const KipuFotos=(()=>{
let data=null,images=new Map(),active=new Map(),queued=[],running=0;const max=5;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function html(p,i,eager=false){return i?'<img data-kipu-photo="'+esc(i.hash)+'" data-eager="'+(eager?'1':'0')+'" decoding="async" alt="'+esc(p.nombre)+'">':'<span class="small">Sin imagen</span>';}
function setup(d){data=d;images=new Map(d.images.map(i=>[i.hash,i]));scan(document.body);}
function cleanup(el){const s=active.get(el);if(!s)return;observer?.unobserve(el);if(s.url)URL.revokeObjectURL(s.url);active.delete(el);}
function pump(){while(running<max&&queued.length){const el=queued.shift(),s=active.get(el);if(!s||!el.isConnected)continue;running++;(async()=>{try{const b=await KipuSource.photo(s.image,s.material);if(active.get(el)!==s||!el.isConnected)return;s.url=URL.createObjectURL(b);el.src=s.url;el.dataset.photoState='indexeddb';}catch(e){if(active.get(el)===s){el.dataset.photoState='error';el.title='Imagen no disponible en IndexedDB: '+e.message;}}finally{running--;pump();}})();}}
function schedule(el){const s=active.get(el);if(!s||s.queued)return;s.queued=true;observer?.unobserve(el);queued.push(el);pump();}
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting)schedule(e.target);},{rootMargin:'300px'}):null;
function register(el){if(!data||active.has(el))return;const image=images.get(el.dataset.kipuPhoto);if(!image)return;active.set(el,{image,material:data.material});if(el.dataset.eager==='1'||!observer)schedule(el);else observer.observe(el);}
function scan(n){if(n.nodeType!==1)return;if(n.matches('img[data-kipu-photo]'))register(n);for(const el of n.querySelectorAll('img[data-kipu-photo]'))register(el);}
new MutationObserver(ms=>{for(const m of ms)for(const n of m.removedNodes)if(n.nodeType===1){if(n.matches('img[data-kipu-photo]')&&!n.isConnected)cleanup(n);for(const el of n.querySelectorAll('img[data-kipu-photo]'))if(!el.isConnected)cleanup(el);}for(const m of ms)for(const n of m.addedNodes)scan(n);}).observe(document.body,{childList:true,subtree:true});
return {html,setup};
})();
