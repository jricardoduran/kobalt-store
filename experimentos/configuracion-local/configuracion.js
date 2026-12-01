
// Configuración de utilización local. Barrera visual, no autenticación ni autoridad.
(()=>{
 const refresh=document.getElementById('refresh');
 if(!refresh)throw Error('Control comercial no encontrado');
 const trigger=document.createElement('button');
 trigger.type='button';trigger.className='sync';trigger.id='configuracion';trigger.title='Configuración';trigger.setAttribute('aria-label','Configuración');
 trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></svg><span>Configuración</span>';
 refresh.before(trigger);
 const dialog=document.createElement('dialog');dialog.id='configDialog';dialog.setAttribute('aria-labelledby','configTitle');
 dialog.innerHTML='<div class="config-inner"><div class="config-heading"><h2 id="configTitle">Configuración</h2><button type="button" id="configClose" aria-label="Cerrar configuración">×</button></div><h3>Área restringida</h3><form id="configLogin" autocomplete="off"><label>Usuario<input id="configUser" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label><label>Contraseña<input id="configPassword" type="password" autocomplete="off" required></label><p id="configError" role="alert" hidden>Usuario o contraseña incorrectos.</p><button type="submit" class="primary">Entrar</button></form><section id="configActions" hidden><p class="muted" id="configCut"></p><div id="configButtons"></div><p id="configStatus" role="status" aria-live="polite"></p><button type="button" id="configLock">Salir del área restringida</button></section></div>';
 const style=document.createElement('style');style.textContent='#configDialog{width:min(440px,calc(100% - 28px));max-height:calc(100% - 28px);padding:0;border:0;border-radius:18px;color:#17334b;background:#fff;box-shadow:0 16px 60px #18334d33}#configDialog::backdrop{background:#13294080}#configDialog [hidden]{display:none!important}#configDialog .config-inner{padding:22px;display:grid;gap:16px}#configDialog .config-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}#configDialog h2,#configDialog h3{margin:0}#configDialog h3{font-size:16px}#configDialog form,#configDialog section,#configButtons{display:grid;gap:12px}#configDialog label{display:grid;gap:6px;font-size:14px;font-weight:600}#configDialog input{width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}#configDialog button{cursor:pointer;min-height:42px;padding:9px 12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;background:#f5f8fb;color:#17334b}#configDialog button.primary{background:#17334b;color:white}#configDialog button:disabled{opacity:.55;cursor:default}#configDialog p{margin:0;font-size:13px}#configError{color:#b42318}#configClose{font-size:22px!important;min-width:42px}';
 document.head.append(style);document.body.append(dialog);
 const $=id=>document.getElementById(id),form=$('configLogin'),area=$('configActions'),msg=$('configStatus'),user=$('configUser'),password=$('configPassword'),error=$('configError');
 let unlocked=false,busy=false,next=false;
 const topology=document.createElement('button');topology.type='button';topology.id='configTopology';topology.textContent='Consultar topología';
 $('configButtons').append(refresh,topology);
 $('configCut').textContent='Topología local · '+Organizacion.id.slice(0,8);
 function lock(){unlocked=false;area.hidden=true;form.hidden=false;form.reset();error.hidden=true;msg.textContent='';}
 trigger.onclick=()=>{lock();dialog.showModal();user.focus()};
 $('configClose').onclick=()=>dialog.close();
 $('configLock').onclick=()=>{lock();user.focus()};
 dialog.addEventListener('close',lock);
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 form.onsubmit=e=>{e.preventDefault();if(user.value!=='ADMIN'||password.value!=='12345'){error.hidden=false;password.value='';password.focus();return}unlocked=true;form.reset();error.hidden=true;form.hidden=true;area.hidden=false;refresh.focus()};
 // Mantener exactamente la operación de actualización comercial existente.
 const originalRefresh=refresh.onclick;
 refresh.onclick=async e=>{if(!unlocked)return;if(!KipuRed.disponible()){msg.textContent='Sin conexión. Se conserva el catálogo local.';return}msg.textContent='Consultando catálogo…';try{await originalRefresh.call(refresh,e);msg.textContent=$('statusText').textContent}catch(err){msg.textContent='Se conserva el catálogo local.'}};
 topology.onclick=async()=>{if(!unlocked||busy)return;if(next){location.reload();return}if(!KipuRed.disponible()){msg.textContent='Sin conexión. Se conserva la topología local.';return}busy=true;topology.disabled=true;msg.textContent='Consultando topología…';try{const r=await Organizacion.actualizar();next=r.id!==Organizacion.id;topology.textContent=next?'Abrir nueva realización':'Consultar topología';msg.textContent=next?'Nueva realización reconocida localmente.':'Topología sin novedades.'}catch(e){msg.textContent='Se conserva la topología local.'}finally{busy=false;topology.disabled=false}};
 // La semilla 0.2 instalada crea su barra después de ejecutar este material.
 // Retirar solo esa presentación heredada, no el iniciador ni su capacidad.
 function retirarBarra(){for(const el of document.body.children){if(el.tagName==='DIV'&&el.firstChild?.nodeType===3&&el.firstChild.textContent.startsWith('Topología reconocida ')&&el.querySelector('button')){el.remove();return true}}return false}
 if(!retirarBarra()){const observer=new MutationObserver(()=>{if(retirarBarra())observer.disconnect()});observer.observe(document.body,{childList:true})}
})();
