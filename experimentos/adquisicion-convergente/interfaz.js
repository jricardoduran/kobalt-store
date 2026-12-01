// Preparación progresiva, separada de la utilización ordinaria.
const KipuPreparar=(()=>{
 let current,started=false,button,caption;
 function setup(d){current=d;if(started)return;started=true;
 const panel=document.createElement('div');panel.style.cssText='padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:12px system-ui;color:#536574;background:#f2f6fa';
 caption=document.createElement('span');caption.textContent='Preparación de imágenes locales';caption.setAttribute('role','status');
 button=document.createElement('button');button.textContent='Preparar imágenes';panel.append(caption,button);
 const status=document.querySelector('.status');if(status)status.after(panel);else document.body.prepend(panel);
 let running=false;async function start(force=false){if(running)return;running=true;button.textContent='Pausar';button.onclick=()=>{KipuSource.pauseSnapshots();button.textContent='Pausando…'};
 try{const r=await KipuSource.snapshots(current,{force,onProgress:x=>{caption.textContent='Imágenes locales '+x.covered+' / '+x.total+(x.failures?' · '+x.failures+' paquetes pendientes':'')}});
 if(r.omitido)caption.textContent='Preparación en pausa · conexión limitada o sin red';
 else if(r.ocupado)caption.textContent='Otra pestaña está preparando imágenes';
 else caption.textContent='Imágenes locales '+r.covered+' / '+r.total+(r.failures?' · '+r.failures+' paquetes pendientes':'');
 }catch(e){caption.textContent='Preparación no disponible: '+e.message}
 finally{running=false;button.textContent='Preparar imágenes';button.onclick=()=>start(true)}}
 button.onclick=()=>start(true);setTimeout(()=>start(false),500);window.addEventListener('online',()=>{if(!running)caption.textContent='Conexión disponible · preparar imágenes'});
 }
 return {setup};
})();
