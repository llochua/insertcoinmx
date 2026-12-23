/* Librería de cuentas (supabase-js 2.95.3) servida desde el propio sitio.
   Si esa copia falla se intenta el CDN. Al reintentar se cambia la URL porque
   algunos navegadores recuerdan un import fallido hasta recargar la página. */
let attempt=0;
export async function loadSupabaseSdk(){
 const retry=attempt++?'?r='+attempt:'';
 try{return await import('../assets/vendor/supabase-js-2.95.3.mjs'+retry)}
 catch(_){return import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm'+retry)}
}
