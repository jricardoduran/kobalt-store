// Preparación local automática: no modifica el DOM ni requiere controles.
const KipuPreparar=(()=>{
 let current,running=false,timer,complete=null,delay=1000;
 function schedule(ms=500){if(timer||running||!current||!KipuRed.disponible()||complete===current.head.cutHash)return;timer=setTimeout(()=>{timer=null;start()},ms)}
 async function start(){if(running||!current||!KipuRed.disponible())return;
 running=true;const d=current;
 try{const r=await KipuSource.snapshots(d);if(Number.isSafeInteger(r.total)&&r.covered===r.total&&!r.failures){complete=d.head.cutHash;delay=1000}else delay=Math.min(delay*2,60000)}
 catch{delay=Math.min(delay*2,60000)}
 finally{running=false;if(complete!==current.head.cutHash)schedule(delay)}
 }
 function setup(d){current=d;schedule()}
 window.addEventListener('offline',()=>{clearTimeout(timer);timer=null});
 window.addEventListener('online',()=>{delay=1000;schedule(0)});
 return {setup};
})();
