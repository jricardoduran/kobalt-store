// Portada: realización posicional sin terminal comercial.
async function abrirPortada(bytes){
 const st=Nucleo.memoria();await Nucleo.restaurar(st,new Uint8Array(bytes),Ambiente.usar(Nucleo));
 const root=Recursivo.conectar(Nucleo,Ambiente,st),head=await root.head(),top=await TopologiaPosicional.abrir(root,head);
 const result=(await top.resolver({q:[[],0,0],s:'all'})).resultados;
 if(result.length!==2||result.some((x,i)=>!x.objeto.emit||x.ruta.length!==1||x.ruta[0][3]!==i))throw Error('Realización de portada inválida');
 return {head,ui:result.map(x=>x.objeto.emit)};
}
async function iniciarPortada(){
 Localidad.elegirScope('/portada/');
 RAIZ=new URL('https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/portada/topologia.k5b');
 exactos=new URL('materiales/',RAIZ);
 const sync=crearKipuSyncNodo(),key=String(RAIZ);
 async function local(){const v=await Localidad.activo();if(!v)return null;const b=await Localidad.get('material',v.digest);if(!b||await Localidad.sha(b)!==v.digest)throw Error('Portada local inválida');const t=await abrirPortada(b);if(t.head.cutHash!==v.id)throw Error('Corte local de portada inválido');return {v,bytes:b,head:t.head,t}}
 async function material(t){const h=await exacto(t.ui[0]),j=await exacto(t.ui[1]);const doc=new DOMParser().parseFromString(dec.decode(h.bytes),'text/html');
  if(doc.querySelector('script:not([type="application/ld+json"]),iframe,object,embed,base,link[rel=stylesheet]'))throw Error('Material de portada no autónomo');
  return {doc,js:j.bytes};
 }
 async function adquirir(old){const c=await sync.adquirir(key,old,abrirPortada);if(!c)return old;const t=c.recognized;await material(t);await Localidad.exacto(c.digest,c.bytes);await Localidad.promover({id:t.head.cutHash,digest:c.digest},old?.v.id);return local()}
 let current=await local();if(!current)current=await adquirir(null);
 const {doc,js}=await material(current.t);
 const sameSSR=document.documentElement.dataset.portadaSsrCorte===current.head.cutHash&&!!document.getElementById('configOpen');
 if(!sameSSR){
 document.querySelectorAll('head title,head meta[name="description"],head link[rel="canonical"],head link[rel="alternate"],head link[rel="sitemap"],head script[type="application/ld+json"],#introEstilo').forEach(x=>x.remove());
 for(const n of doc.head.querySelectorAll('title,meta[name="description"],link[rel="canonical"],link[rel="alternate"],link[rel="sitemap"],style,script[type="application/ld+json"]'))document.head.append(document.importNode(n,true));
 document.body.replaceChildren(...[...doc.body.childNodes].map(n=>document.importNode(n,true)));
 }
 delete document.documentElement.dataset.portadaSsrCorte;
 const script=document.createElement('script'),u=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
 try{await new Promise((ok,no)=>{script.onload=ok;script.onerror=()=>no(Error('JS de portada no ejecutado'));script.src=u;document.head.append(script)})}finally{URL.revokeObjectURL(u)}
 document.documentElement.dataset.portadaCorte=current.head.cutHash;
 let pending=false,updating=false,reloading=false;
 function activar(){if(pending&&!reloading&&!document.hidden&&!document.querySelector('dialog[open]')){pending=false;reloading=true;location.reload()}}
 sync.observar(key,async()=>{if(updating||reloading)return;updating=true;try{const next=await adquirir(await local());if(next&&next.head.cutHash!==current.head.cutHash){pending=true;activar()}}finally{updating=false}});
 document.addEventListener('close',activar,true);document.addEventListener('visibilitychange',activar);sync.iniciar();
}
