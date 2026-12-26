'use strict';
(function(g){
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // Shared by the shop checkout and administrator. No storage of email tokens or passwords.
 function mount(host,{email='',onDone,onBack,begin=ShopStore.beginRecovery,accountLabel='tienda',direct=null}={}){
  let live=true,busy=false,flow=direct,mail=email;
  const active=()=>live&&host.isConnected;
  const msg=(node,value)=>{if(active())node.textContent=value};
  function requestView(){
   if(!active())return;
   if(flow){flow.dispose();flow=null}
   host.innerHTML='<section class="recovery-view"><h3>Recupera tu contraseña</h3><p class="lead">Te enviaremos un enlace para restablecer el acceso a tu cuenta '+escape(accountLabel)+'.</p><form data-recovery-request><label class="field">Correo electrónico<input name="email" type="email" required autocomplete="username" value="'+escape(mail)+'"></label><div class="form-actions"><button type="submit" class="btn primary wide">Enviar correo</button><button type="button" class="text-link" data-recovery-existing>Ya tengo un enlace o código</button><p class="form-message" role="status" data-recovery-msg></p></div></form>'+(onBack?'<button type="button" class="text-link" data-recovery-back>Volver al acceso</button>':'')+'</section>';
   const f=host.querySelector('form'),b=f.querySelector('button'),status=f.querySelector('[data-recovery-msg]');
   host.querySelector('[data-recovery-existing]').addEventListener('click',()=>{if(busy||!f.reportValidity())return;mail=f.elements.email.value.trim();flow=begin(mail);resetView(false)});
   host.querySelector('[data-recovery-back]')?.addEventListener('click',()=>{if(!busy)onBack()});
   f.addEventListener('submit',async e=>{e.preventDefault();if(busy||!active())return;mail=f.elements.email.value.trim();busy=true;b.disabled=true;b.textContent='Enviando…';flow=begin(mail);
    try{await flow.request();if(active())resetView(true)}
    catch(err){msg(status,err.message);if(active()){b.disabled=false;b.textContent='Enviar correo'}}
    finally{busy=false}
   });
  }
  function resetView(requested=false){
   if(!active())return;
   host.innerHTML='<section class="recovery-view"><h3>Restablece tu contraseña</h3><p class="lead">'+(direct?'Enlace verificado para <strong>'+escape(mail)+'</strong>. Define tu nueva contraseña.':(requested?'Busca el correo para ':'Usa el correo que recibiste para ')+'<strong>'+escape(mail)+'</strong>. Abre el enlace del correo para definir tu nueva contraseña en LAB. Si te lleva al álbum, copia el enlace original sin abrirlo y pégalo aquí.')+'</p><form data-recovery-reset>'+(direct?'':'<label class="field">Enlace o código de recuperación<input name="recovery" type="password" required autocomplete="off" spellcheck="false" placeholder="Pega el enlace o código"></label>')+'<label class="field">Nueva contraseña<input name="password" type="password" required minlength="12" autocomplete="new-password"></label><label class="field">Confirma tu contraseña<input name="confirmation" type="password" required minlength="12" autocomplete="new-password"></label><div class="form-actions"><button type="submit" class="btn primary wide">Guardar contraseña</button><p class="form-message" role="status" data-recovery-msg></p></div></form><button type="button" class="text-link" data-recovery-resend>Solicitar un nuevo correo</button></section>';
   const f=host.querySelector('form'),b=f.querySelector('button'),status=f.querySelector('[data-recovery-msg]');
   for(const input of [f.elements.password,f.elements.confirmation]){const wrap=document.createElement('div');wrap.className='qa-password';input.before(wrap);wrap.append(input);const toggle=document.createElement('button');toggle.type='button';toggle.className='qa-eye';toggle.setAttribute('aria-label','Mostrar contraseña');toggle.setAttribute('aria-pressed','false');const draw=shown=>{toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(shown?'<path d="m3 3 18 18"/>':'')+'</svg>'};draw(false);toggle.addEventListener('click',()=>{const shown=input.type==='password';input.type=shown?'text':'password';toggle.setAttribute('aria-label',shown?'Ocultar contraseña':'Mostrar contraseña');toggle.setAttribute('aria-pressed',String(shown));draw(shown)});wrap.append(toggle)}
   host.querySelector('[data-recovery-resend]').addEventListener('click',()=>{if(!busy){if(direct){onBack?.();return}requestView()}});
   f.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!active())return;
    const pw=f.elements.password.value;if(pw!==f.elements.confirmation.value){msg(status,'Las contraseñas no coinciden.');return}
    busy=true;b.disabled=true;b.textContent='Guardando…';
    try{await flow.update(f.elements.recovery?.value||'',pw);f.reset();if(active())onDone?.(mail)}
    catch(err){msg(status,err.message);if(active()){if(flow.hasVerified()&&f.elements.recovery){f.elements.recovery.value='';f.elements.recovery.disabled=true;f.elements.recovery.required=false}b.disabled=false;b.textContent='Guardar contraseña'}}
    finally{busy=false}
   });
  }
  if(direct)resetView(false);else requestView();
  return {busy:()=>busy,dispose(){live=false;flow?.dispose();flow=null;host.replaceChildren()}};
 }
 g.ShopRecovery={mount};
})(globalThis);
