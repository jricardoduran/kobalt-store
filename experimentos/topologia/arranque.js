'use strict';
(async()=>{const s=document.getElementById('estado'),b=document.getElementById('retry');b.onclick=()=>location.reload();
 try{
 if(!('serviceWorker' in navigator))throw Error('Este navegador no permite Service Worker');
 await navigator.serviceWorker.register('sw.js',{scope:'./'});await navigator.serviceWorker.ready;
 if(!navigator.serviceWorker.controller)await new Promise((ok,no)=>{let timer=setTimeout(()=>no(Error('No se activó la semilla')),15000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);ok()},{once:true});if(navigator.serviceWorker.controller){clearTimeout(timer);ok()}});
 const local=await Localidad.activo();const force=new URL(location.href).searchParams.has('actualizar');
 if(local&&!force){location.replace('app/'+local.id+'/index.html');return}
 s.textContent='Reconociendo topología y materiales…';
 const w=new Worker('sincronizar.js');const result=await new Promise((ok,no)=>{w.onmessage=e=>{if(e.data.estado==='progreso')s.textContent=e.data.texto;else if(e.data.estado==='ok')ok(e.data);else no(Error(e.data.error))};w.onerror=e=>no(Error(e.message));w.postMessage({})}).finally(()=>w.terminate());
 location.replace('app/'+result.id+'/index.html');
 }catch(e){const old=await Localidad.activo().catch(()=>null);if(old){location.replace('app/'+old.id+'/index.html');return}s.textContent=e.message;b.hidden=false}
})();
