'use strict';
// La geometría del corte determina fronteras y orden; no hay inventario duplicado.
const PaquetesKipu=(()=>{
 const LIM=4*1024*1024;
 function dividir(images){const groups=[];let part=[],size=0;const seen=new Set();
 for(const i of [...images].sort((a,b)=>a.posicion-b.posicion)){
 if(!/^[a-f0-9]{64}$/.test(i.hash)||!Number.isSafeInteger(i.bytes)||i.bytes<=0||i.bytes>LIM||seen.has(i.hash))throw Error('Imagen fuera del perfil de paquetes');
 seen.add(i.hash);if(size+i.bytes>LIM){groups.push({images:part,bytes:size});part=[];size=0}part.push(i);size+=i.bytes;
 }if(part.length)groups.push({images:part,bytes:size});return groups}
 return {dividir,LIM};
})();if(typeof module!=='undefined')module.exports=PaquetesKipu;
