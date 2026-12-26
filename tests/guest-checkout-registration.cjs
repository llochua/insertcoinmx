// Offline: no requests to Supabase or payment processors.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
const shop=fs.readFileSync(path.join(root,'tienda/index.html'),'utf8');
const auth=fs.readFileSync(path.join(root,'content/auth-account.js'),'utf8');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const legal=fs.readFileSync(path.join(root,'tienda/condiciones.html'),'utf8');
const fn=shop.match(/function albumSession\(allowExpired=false\)\{[\s\S]*?\n \}\n let albumRefresh/)[0].replace(/\n let albumRefresh$/,'');
const uid='11111111-1111-4111-8111-111111111111';
const guest={id:uid,is_anonymous:true},registered={id:uid,email_confirmed_at:'verified',is_anonymous:false};
function parse(u,{albumOrigin=true,privatePreview=false,expiry=Date.now()/1000+3600,allowExpired=false}={}){
 const val=JSON.stringify({access_token:'synthetic',expires_at:expiry,user:u});
 const context={albumOrigin,privatePreview,sessionStorage:{getItem:()=>val},localStorage:{getItem:()=>val},previewStorage:'p',albumStorage:'a',Date,JSON,Number};
 return vm.runInNewContext(fn+';albumSession('+String(allowExpired)+')',context);
}
assert.equal(parse(guest).user.id,uid);
assert.equal(parse(registered).user.id,uid);
assert.equal(parse(guest,{privatePreview:true}),null);
assert.equal(parse(guest,{albumOrigin:false}),null);
assert.equal(parse(guest,{expiry:Date.now()/1000-1}),null);
assert.equal(parse(guest,{expiry:Date.now()/1000-1,allowExpired:true}).user.id,uid);
assert.equal(parse({...registered,email_confirmed_at:null}),null);
assert.equal(parse({...registered,user_metadata:{icmx_guest_upgrade:true,icmx_guest_password_set:false}}),null);
const consent=auth.match(/const LEGAL_VERSION=[\s\S]*?\nconst stageFor/)[0].replace(/\nconst stageFor$/,'');
const field={hidden:false,style:{}},box={checked:false,required:false,focus(){this.focused=true}};
const context={authMode:'signup',guestStage:'none',currentGuestUser:null,$auth:id=>id==='profileLegalConsent'?field:box,authMessage:()=>{}};
vm.createContext(context);vm.runInContext(consent,context);
const run=s=>vm.runInContext(s,context);
run('renderLegalConsent()');assert.equal(box.required,true);assert.equal(run('checkLegalConsent()'),false);
box.checked=true;assert.equal(run('checkLegalConsent()'),true);
context.authMode='login';run('renderLegalConsent()');assert.equal(field.hidden,true);assert.equal(box.required,false);assert.equal(run('checkLegalConsent()'),true);
context.authMode='signup';context.guestStage='email';box.checked=false;run('renderLegalConsent()');assert.equal(box.required,true);
context.guestStage='password';context.currentGuestUser={user_metadata:{icmx_legal_version:'2026-12-26'}};run('renderLegalConsent()');assert.equal(box.required,false);
context.currentGuestUser={user_metadata:{}};run('renderLegalConsent()');assert.equal(box.required,true);
assert.match(index,/id="profileLegalAccept" required/);
assert.match(index,/condiciones\.html#album/);assert.match(index,/condiciones\.html#privacidad/);
assert.match(legal,/id="album"/);assert.match(legal,/id="privacidad"/);assert.match(legal,/mismas probabilidades/);
assert.match(shop,/payer:\{email:payerEmail\}/);assert.doesNotMatch(shop,/Necesitas una cuenta registrada para comprar/);
console.log('PASS: official-domain guest session, private preview still registered-only, expiry and pending upgrade, registration consent and legal links, payment contact handling.');