'use strict';
// Las UI formulan preguntas a un corte topológico; no conocen URL de GitHub ni directorios de imágenes.
const Organizacion=(()=>{
 const id=location.pathname.split('/app/').at(-1).split('/')[0],base=new URL('../../',location.href);
 const version=()=>Localidad.get('version',id);
 async function comercio(){const v=await version();if(!v)throw Error('Corte organizativo ausente');return v.comercio}
 async function rutas(coordenada,identidad){const v=await version(),p=v?.policies[coordenada];if(!p)throw Error('Coordenada de fuente ausente');const path=p.plantilla.replace('{id}',identidad);return [...new Set([new URL(path,new URL(p.relativa,base)).href,new URL(path,p.remota).href])]}
 let checking;async function actualizar(){if(checking)return checking;const w=new Worker(new URL('sincronizar.js',base));checking=new Promise((ok,no)=>{w.onmessage=e=>{if(e.data.estado==='ok')ok(e.data);else if(e.data.estado==='error')no(Error(e.data.error))};w.onerror=e=>no(Error(e.message));w.postMessage({})}).finally(()=>{w.terminate();checking=null});return checking}
 return {comercio,rutas,actualizar,id,base};
})();
window.addEventListener('DOMContentLoaded',()=>{
 const panel=document.createElement('div');panel.setAttribute('role','status');panel.style.cssText='padding:10px;text-align:center;font:13px system-ui;background:#eaf3f5;color:#15364b';panel.textContent='Topología local '+Organizacion.id.slice(0,8)+' · ';
 const b=document.createElement('button');b.textContent='Consultar actualización de UI';b.style.cssText='padding:6px 12px';panel.append(b);document.body.prepend(panel);
 async function check(){b.disabled=true;try{const r=await Organizacion.actualizar();if(r.id!==Organizacion.id){b.textContent='Nueva UI verificada · abrir';b.onclick=()=>location.assign(new URL('./',Organizacion.base));}else{b.textContent=r.warning?'Se conserva la UI local':'UI local vigente / sin novedades';b.onclick=check}}catch{b.textContent='UI local conservada';b.onclick=check}finally{b.disabled=false}}
 b.onclick=check;if(navigator.onLine!==false)setTimeout(check,1800);
 window.addEventListener('online',check);
});
