// El acceso local organiza la interfaz; no es autenticación de servidor.
function configurarPortada(){
 const $=id=>document.getElementById(id),dialog=$('appConfig'),form=$('configLogin'),area=$('configArea'),list=$('organizaciones'),refresh=$('configRefresh');let unlocked=false,epoch=0;
 function lock(){epoch++;unlocked=false;area.hidden=true;form.hidden=false;form.reset();$('configError').hidden=true;$('configStatus').textContent='';list.replaceChildren();refresh.disabled=false}
 async function cargar(){if(!unlocked)return;const e=++epoch;refresh.disabled=true;$('configStatus').textContent='Reconociendo directorio…';try{await Registro.portada();if(e===epoch&&unlocked)$('configStatus').textContent=list.querySelectorAll('a').length+' comercios reconocidos';}catch(err){if(e===epoch&&unlocked)$('configStatus').textContent='No se pudo actualizar el directorio: '+(err?.message||err?.name||'sin conexión');}finally{if(e===epoch)refresh.disabled=false;if(!unlocked)list.replaceChildren()}}
 $('configOpen').onclick=()=>{lock();dialog.showModal();$('configUser').focus()};
 $('configClose').onclick=()=>dialog.close();dialog.addEventListener('close',lock);
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 form.onsubmit=e=>{e.preventDefault();if($('configUser').value.trim().toUpperCase()!=='ADMIN'||$('configPassword').value!=='12345'){$('configError').hidden=false;$('configPassword').value='';$('configPassword').focus();return}unlocked=true;form.reset();form.hidden=true;area.hidden=false;cargar()};
 refresh.onclick=cargar;$('configLock').onclick=()=>{lock();$('configUser').focus()};
}
