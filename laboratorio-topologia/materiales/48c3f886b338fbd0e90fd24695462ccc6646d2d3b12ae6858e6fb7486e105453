'use strict';
// Adaptador de importación parcial. No modifica núcleo, no accede a red.
const KipuPreciosCategorias=(()=>{
 const own=(o,k)=>Object.hasOwn(o,k),nat=x=>Number.isSafeInteger(x)&&x>=0,id=x=>nat(x)&&x>0,eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(c,m)=>{if(!c)throw Error(m);};
 const declarations={dimensiones:{Producto:{precioRebajado:'arbol',categorias:'arbol'},Categoria:{padre:'arbol'}}};
 const type=x=>x==='variable'||x==='variable_parent'?'variable_parent':x;
 const opt=(x,label)=>{need(x===null||nat(x),label+' debe ser natural COP o null (no rango ni fracción)');return x;};
 function prices(p){const x=p.prices;need(x&&typeof x==='object'&&typeof x.is_on_sale==='boolean'&&own(x,'regular_price')&&own(x,'sale_price')&&own(x,'price'),'Precios incompletos');
 const n=opt(x.regular_price,'Normal'),s=opt(x.sale_price,'Rebajado'),e=opt(x.price,'Efectivo');
 if(n===null){need(s===null&&e===null&&!x.is_on_sale,'Precio ausente incoherente');return [null,null];}
 if(x.is_on_sale){need(s!==null&&s<n&&e===s,'Rebaja activa incoherente');return [n,s];}
 need(e===n,'Precio efectivo no derivable: revisar descuentos/plugins');need(s===null||s>=n,'Rebaja configurada pero inactiva: revisar política');return [n,null];}
 function project(rows){return rows.map(p=>{const n=own(p,'precio')?p.precio:undefined,r=p.precioRebajado;need(r===undefined||Array.isArray(r)&&r.length<=1&&r.every(nat),'Rebaja local inválida');const sale=r?.[0];need(sale===undefined||n!==undefined&&sale<n,'Rebaja local incoherente');return {posicion:p.posicion,entidad:p.entidad,normal:n,rebajado:sale,efectivo:sale??n,categorias:p.categorias??[]};});}
 function cat(x){need(x&&id(x.id)&&typeof x.name==='string'&&x.name.length>0&&new TextEncoder().encode(x.name).length<=4096&&nat(x.parent_id),'Categoría inválida');return {id:x.id,name:x.name,parent:x.parent_id};}
 async function plan(root,source,{host='kobalt.store'}={}){
 const cut=await root.head(),schema=await root.api.preguntar({op:'esquema',corte:cut});
 need(schema.Producto?.precio?.clase==='natural'&&schema.Categoria?.nombre?.clase==='texto'&&!schema.Producto.precioAsignado,'Se requiere el perfil mínimo 05, no el legado 04');
 for(const [t,ds] of Object.entries(declarations.dimensiones))for(const [d,k] of Object.entries(ds))need(!schema[t]?.[d]||schema[t][d].clase===k,'Dominio incompatible: '+t+'.'+d);
 need(source&&Array.isArray(source.items)&&source.count===source.items.length,'Count/items incoherentes');
 const u=new URL(source.site_url);need(!u.username&&!u.password&&[host,'www.'+host].includes(u.hostname),'Origen Woo distinto del esperado');
 need(source.store?.currency==='COP'&&nat(source.store.price_decimals),'Moneda/decimales no reconocidos; se esperan valores enteros COP en unidades principales');
 const products=await root.api.preguntar({op:'filas',tabla:'Producto',corte:cut}),cats=await root.api.preguntar({op:'filas',tabla:'Categoria',corte:cut});
 project(products);
 const by=new Map(products.map(p=>[p.entidad,p])),known=new Map(cats.map(c=>[c.entidad,c])),src=new Map(),catalog=new Map(),issues=[],effects=[],matched=[],stats={source:source.items.length,matched:0,unknown:0,parents:0,localMissing:0,newCategories:0,changedProducts:0,priceChanges:0,categoryChanges:0};
 for(const p of source.items){need(p&&id(p.woo_id)&&!src.has(p.woo_id),'WooID inválido o repetido');src.set(p.woo_id,p);need(Array.isArray(p.categories),'Categorías ausentes: '+p.woo_id);for(const raw of p.categories){const c=cat(raw),old=catalog.get(c.id);need(!old||eq(old,c),'Categoría contradictoria '+c.id);catalog.set(c.id,c);}}
 for(const p of products){if(p.tipoOrigen==='variable_parent')continue;const m=/^W-([1-9]\d*)$/.exec(p.entidad);need(m&&id(Number(m[1])),'Identidad Woo local inválida '+p.entidad);if(!src.has(Number(m[1])))stats.localMissing++;}
 for(const p of source.items){const local=by.get('W-'+p.woo_id);if(!local){stats.unknown++;continue;}if(local.tipoOrigen==='variable_parent'){stats.parents++;continue;}if(!['simple','variation'].includes(local.tipoOrigen)||type(p.product_type)!==local.tipoOrigen){issues.push({woo_id:p.woo_id,reason:'Tipo de producto divergente'});continue;}
 stats.matched++;try{const [n,s]=prices(p);if(n===null&&own(local,'precio'))throw Error('Retirar precio normal requiere operación explícita no soportada por vector natural');const ids=[...new Set(p.categories.map(x=>x.id))];matched.push({p,local,n,s,ids});}catch(e){issues.push({woo_id:p.woo_id,reason:e.message});}}
 // Cierre de ancestros: se conocen desde toda la exportación; no inventar raíces.
 const needed=new Set(),active=new Set();
 function visit(i){need(!active.has(i),'Ciclo de categorías '+i);if(needed.has(i))return;const x=catalog.get(i);need(x,'Categoría/ancestro no disponible en fuente: '+i);active.add(i);if(x.parent)visit(x.parent);active.delete(i);needed.add(i);}
 for(const m of matched)for(const i of m.ids)visit(i);
 const positions=new Map(cats.map(c=>[c.entidad,c.posicion]));let next=cats.length;
 const put=(tabla,entidad,dimension,valor)=>effects.push({tabla,entidad,dimension,valor});
 for(const i of needed){const k='W-'+i,c=catalog.get(i),old=known.get(k);if(!old){positions.set(k,next++);stats.newCategories++;put('Categoria',k,'nombre',c.name);}else if(old.nombre!==c.name)put('Categoria',old.posicion,'nombre',c.name);}
 // Las raíces iniciales se omiten; [] es una retirada explícita, nunca un default.
 for(const i of needed){const k='W-'+i,c=catalog.get(i),old=known.get(k),parent=c.parent?[positions.get('W-'+c.parent)]:[];if(parent.length||own(old??{},'padre'))if(!eq(old?.padre,parent))put('Categoria',old?old.posicion:k,'padre',parent);}
 const knownPositions=new Set(positions.values()),candidateParents=new Map(cats.map(c=>[c.posicion,c.padre??[]]));for(const i of needed){const c=catalog.get(i);candidateParents.set(positions.get('W-'+i),c.parent?[positions.get('W-'+c.parent)]:[]);}
 for(const [p,x] of candidateParents){need(Array.isArray(x)&&x.length<=1&&x.every(y=>nat(y)&&knownPositions.has(y)),'Padre local inválido');const seen=new Set([p]);let q=x[0];while(q!==undefined){need(!seen.has(q),'Ciclo en geometría candidata');seen.add(q);q=candidateParents.get(q)?.[0];}}
 for(const {local,n,s,ids} of matched){const before=effects.length,p=local.posicion;if(n!==null&&local.precio!==n){put('Producto',p,'precio',n);stats.priceChanges++;}const desired=s===null?[]:[s];if((desired.length||own(local,'precioRebajado'))&&!eq(local.precioRebajado,desired)){put('Producto',p,'precioRebajado',desired);stats.priceChanges++;}const list=ids.map(i=>positions.get('W-'+i)).sort((a,b)=>a-b);need(list.every(x=>nat(x)&&knownPositions.has(x)),'Referencia de categoría inválida');if((list.length||own(local,'categorias'))&&!eq(local.categorias,list)){put('Producto',p,'categorias',list);stats.categoryChanges++;}if(effects.length>before)stats.changedProducts++;}
 const missing={dimensiones:{}};for(const [t,ds] of Object.entries(declarations.dimensiones))for(const [d,k] of Object.entries(ds))if(!schema[t]?.[d]&&effects.some(e=>e.tabla===t&&e.dimension===d))(missing.dimensiones[t]??={})[d]=k;
 return {cut,stats,issues,effects,declaration:missing,unmatchedLocal:products.filter(p=>p.tipoOrigen!=='variable_parent'&&!src.has(Number(p.entidad.slice(2)))).map(p=>p.posicion),policy:'COP enteros, rebaja activa coherente, solo coincidencias por WooID, categorías como conjunto ordenado por posición'};
 }
 async function apply(root,p){need(!p.issues.length,'Plan bloqueado: resolver inconsistencias primero');need(eq(await root.head(),p.cut),'Corte cambió; recalcular plan');if(!p.effects.length)return await root.head();
 // Solo ejecutar sobre una copia candidata aislada. Publicación y autorización son externas.
 if(Object.keys(p.declaration.dimensiones).length)await root.api.importar(p.declaration,'esquema-precios-'+p.cut.cutHash);
 await root.api.asignar(p.effects,'importacion-precios-'+p.cut.cutHash);
 return root.head();}
 return {plan,apply,project};
})();if(typeof module!=='undefined')module.exports=KipuPreciosCategorias;
