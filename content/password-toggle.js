/* Botón de ojito para campos de contraseña. Mismo ícono que la tienda. */
(()=>{
 const icon=paths=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
 const EYE=icon('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');
 const EYE_OFF=icon('<path d="m3 3 18 18M10 10a3 3 0 0 0 4 4M2 12s3.5-7 10-7c6.5 0 10 7 10 7M2 12s3.5 7 10 7c2 0 3.6-.7 5-1.6"/>');
 for(const input of document.querySelectorAll('input[type="password"]')){
  const wrap=document.createElement('div'),button=document.createElement('button');
  wrap.className='pass-wrap';
  button.type='button';button.className='pass-eye';
  button.setAttribute('aria-controls',input.id);
  const show=visible=>{
   input.type=visible?'text':'password';
   button.innerHTML=visible?EYE_OFF:EYE;
   button.setAttribute('aria-label',visible?'Ocultar contraseña':'Mostrar contraseña');
  };
  input.before(wrap);wrap.append(input,button);
  input.setAttribute('autocapitalize','none');input.setAttribute('spellcheck','false');
  show(false);
  // Conserva el foco del campo para que el teclado del celular no se cierre.
  button.addEventListener('pointerdown',event=>event.preventDefault());
  button.addEventListener('click',()=>show(input.type==='password'));
  // Al enviar vuelve a ocultarse, para que el navegador la reconozca como contraseña.
  input.form?.addEventListener('submit',()=>show(false),true);
 }
})();
