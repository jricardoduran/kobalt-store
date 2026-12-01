'use strict';
// Proyección exclusivamente de lectura. Posición es la coordenada devuelta por Kipu.
const KipuGrupos=(()=>{
 function normalizar(s){return String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
 function distancia(a,b){if(a.length>b.length)[a,b]=[b,a];let prev=new Uint32Array(a.length+1),next=new Uint32Array(a.length+1);for(let i=0;i<=a.length;i++)prev[i]=i;for(let j=1;j<=b.length;j++){next[0]=j;for(let i=1;i<=a.length;i++)next[i]=Math.min(next[i-1]+1,prev[i]+1,prev[i-1]+(a[i-1]===b[j-1]?0:1));[prev,next]=[next,prev];}return prev[a.length];}
 function score(a,b){if(!a||!b)return 0;return 1-distancia(a,b)/Math.max(a.length,b.length);}
 function similitud(a,b){return score(normalizar(a),normalizar(b));}
 function preparar(rows){const items=rows.slice().sort((a,b)=>a.posicion-b.posicion),seen=new Set();for(const p of items){if(!Number.isSafeInteger(p.posicion)||p.posicion<0||seen.has(p.posicion))throw Error('Coordenada Producto inválida o repetida');seen.add(p.posicion);}const norm=items.map(p=>normalizar(p.nombre)),n=items.length,cache=new Float64Array(n*n);cache.fill(-1);
 function compare(i,j){if(i===j)return 1;const k=Math.min(i,j)*n+Math.max(i,j);if(cache[k]<0)cache[k]=score(norm[i],norm[j]);return cache[k];}
 function agrupar(umbral=80){if(!Number.isFinite(umbral)||umbral<0||umbral>100)throw Error('Umbral inválido');const min=umbral/100,groups=[];for(let i=0;i<n;i++){let best=null,bestScore=-1;for(const g of groups){let s=1;for(const j of g.indices){s=Math.min(s,compare(i,j));if(s+1e-12<min)break;}if(s+1e-12>=min&&s>bestScore){best=g;bestScore=s;}}if(best){best.indices.push(i);best.min=Math.min(best.min,bestScore);}else groups.push({indices:[i],min:1});}return groups.map(g=>({representante:items[g.indices[0]],miembros:g.indices.map(i=>items[i]),min:g.min}));}
 return {agrupar};}
 return {normalizar,similitud,preparar};})();
if(typeof module!=='undefined')module.exports=KipuGrupos;
