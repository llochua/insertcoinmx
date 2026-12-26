'use strict';
(function(g){
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // Shared by the shop checkout and administrator. No storage of email tokens or passwords.
 function mount(host,{email='',onDone,onBack}={}){
  let live=true,busy=false,flow=null,mail=email;
  const active=()=>live&&host.isConnected;
  const msg=(node,value)=>{if(active())node.textContent=value};
  function requestView(){
   if(!active())return;
   if(flow){flow.dispose();flow=null}
   host.innerHTML='<section class="recovery-view"><h3>Recupera tu contraseña</h3><p class="lead">Te enviaremos un enlace para restablecer el acceso a tu cuenta LAB.</p><form data-recovery-request><label class="field">Correo electrónico<input name="email" type="email" required autocomplete="username" value="'+escape(mail)+'"></label><div class="form-actions"><button type="submit" class="btn primary wide">Enviar correo</button><button type="button" class="text-link" data-recovery-existing>Ya tengo un enlace o código</button><p class="form-message" role="status" data-recovery-msg></p></div></form>'+(onBack?'<button type="button" class="text-link" data-recovery-back>Volver al acceso</button>':'')+'</section>';
   const f=host.querySelector('form'),b=f.querySelector('button'),status=f.querySelector('[data-recovery-msg]');
   host.querySelector('[data-recovery-existing]').addEventListener('click',()=>{if(busy||!f.reportValidity())return;mail=f.elements.email.value.trim();flow=ShopStore.beginRecovery(mail);resetView(false)});
   host.querySelector('[data-recovery-back]')?.addEventListener('click',()=>{if(!busy)onBack()});
   f.addEventListener('submit',async e=>{e.preventDefault();if(busy||!active())return;mail=f.elements.email.value.trim();busy=true;b.disabled=true;b.textContent='Enviando…';flow=ShopStore.beginRecovery(mail);
    try{await flow.request();if(active())resetView(true)}
    catch(err){msg(status,err.message);if(active()){b.disabled=false;b.textContent='Enviar correo'}}
    finally{busy=false}
   });
  }
  function resetView(requested=false){
   if(!active())return;
   host.innerHTML='<section class="recovery-view"><h3>Restablece tu contraseña</h3><p class="lead">'+(requested?'Busca el correo para ':'Usa el correo que recibiste para ')+'<strong>'+escape(mail)+'</strong>. Pega el código o la dirección del enlace (clic derecho). Si ya lo abriste, copia la dirección de la pestaña que se abrió. No lo compartas por chat.</p><form data-recovery-reset><label class="field">Enlace o código de recuperación<input name="recovery" type="password" required autocomplete="off" spellcheck="false"></label><label class="field">Nueva contraseña<input name="password" type="password" required minlength="12" autocomplete="new-password"></label><label class="field">Confirma tu contraseña<input name="confirmation" type="password" required minlength="12" autocomplete="new-password"></label><div class="form-actions"><button type="submit" class="btn primary wide">Guardar contraseña</button><p class="form-message" role="status" data-recovery-msg></p></div></form><button type="button" class="text-link" data-recovery-resend>Solicitar un nuevo correo</button></section>';
   const f=host.querySelector('form'),b=f.querySelector('button'),status=f.querySelector('[data-recovery-msg]');
   host.querySelector('[data-recovery-resend]').addEventListener('click',()=>{if(!busy)requestView()});
   f.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!active())return;
    const pw=f.elements.password.value;if(pw!==f.elements.confirmation.value){msg(status,'Las contraseñas no coinciden.');return}
    busy=true;b.disabled=true;b.textContent='Guardando…';
    try{await flow.update(f.elements.recovery.value,pw);f.reset();if(active())onDone?.(mail)}
    catch(err){msg(status,err.message);if(active()){if(flow.hasVerified()){f.elements.recovery.value='';f.elements.recovery.disabled=true;f.elements.recovery.required=false}b.disabled=false;b.textContent='Guardar contraseña'}}
    finally{busy=false}
   });
  }
  requestView();
  return {busy:()=>busy,dispose(){live=false;flow?.dispose();flow=null;host.replaceChildren()}};
 }
 g.ShopRecovery={mount};
})(globalThis);
