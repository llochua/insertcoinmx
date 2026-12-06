/* LAB visual aislado · interfaz de recompensas equivalente a MAIN.
 * Solo guarda una preferencia cosmética. Nunca toca el progreso ni sus respaldos.
 * Invitado: localStorage separado. Cuenta simulada: localStorage LAB exclusivamente.
 */
const AVATAR_CATALOG = Object.freeze([
 ['moneda','Moneda'],['pizza','Pizza'],['control','Control'],
 ['cartucho','Cartucho'],['bote-tinta','Bote de tinta'],['mago','Mago'],
 ['gato-afk','Gato AFK'],['jos','Jos'],['glitch','Glitch'],
 ['playera','Playera'],['rasqueta-malla','Rasqueta y malla'],['arcade','Arcade']
]);
const AVATAR_ALLOW = new Set(AVATAR_CATALOG.map(([id])=>id));
const REWARD_CATALOG=Object.freeze([['cd-pirata','CD pirata'],['memory-card','Memory Card'],['mando-arcade','Mando arcade'],['token','Token'],['ranura-25c','Ranura 25¢'],['crt','CRT'],['cassette','Cassette'],['corazon-pixelado','Corazón pixelado']]);
const REWARD_ALLOW=new Set(REWARD_CATALOG.map(([id])=>id));
let rewardOwned=new Set(),rewardSeen=new Set(),rewardRequest=0,rewardDialog=null,rewardBusy=false;
const visibleAvatars=()=>[...AVATAR_CATALOG,...REWARD_CATALOG.filter(([id])=>rewardOwned.has(id))];
const GUEST_AVATAR_KEY = 'icmx-lab-design-avatar-v1';
const $avatar = id=>document.getElementById(id);
const allowed = id=>typeof id==='string'&&(AVATAR_ALLOW.has(id)||rewardOwned.has(id));
const guestAvatar = ()=>{
 try{const id=localStorage.getItem(GUEST_AVATAR_KEY);return AVATAR_ALLOW.has(id)?id:'moneda'}
 catch(_){return 'moneda'}
};
const srcAvatar = (id,size)=>'assets/avatars/'+(allowed(id)?id:'moneda')+'-'+(REWARD_ALLOW.has(id)&&allowed(id)?320:size)+'.webp';
let accountUser = null;
let currentAvatar = guestAvatar();
let draftAvatar = currentAvatar;
let savingAvatar = false;

function avatarMessage(text){
 const el=$avatar('avatarNote');if(el)el.textContent=text;
}
function paintAvatarImages(){
 for(const id of ['homePlayerAvatarImage','profileAvatarImage']){
  const el=$avatar(id);if(!el)continue;
  el.onerror=null;
  el.src=srcAvatar(currentAvatar,128);
  el.srcset=REWARD_ALLOW.has(currentAvatar)?srcAvatar(currentAvatar,320)+' 320w':srcAvatar(currentAvatar,128)+' 128w, '+srcAvatar(currentAvatar,320)+' 320w';
  el.sizes=id==='profileAvatarImage'?'54px':'48px';
  el.style.visibility='visible';
  el.onerror=()=>{el.onerror=null;el.removeAttribute('srcset');el.src='coin.png'};
 }
}
function paintAvatarChoice(){
 const av=visibleAvatars().find(x=>x[0]===draftAvatar)||AVATAR_CATALOG[0];
 $avatar('avatarPreviewImage').src=srcAvatar(av[0],320);
 $avatar('avatarPreviewImage').alt='Avatar '+av[1];
 $avatar('avatarPreviewName').textContent=av[1];
 $avatar('avatarGrid').querySelectorAll('[data-avatar]').forEach(btn=>{
  btn.setAttribute('aria-pressed',String(btn.dataset.avatar===draftAvatar));
 });
 $avatar('avatarSave').disabled=savingAvatar||draftAvatar===currentAvatar;
}
function paintAvatarDiscovery(){
 const count=rewardOwned.size, available=$avatar('avatarAvailableCount'), total=$avatar('avatarCollectionCount'), jump=$avatar('avatarRewardCount'), hint=$avatar('avatarAccountHint'), profile=$avatar('profileAvatarDiscovery'), sets=$avatar('avatarRewardSets');
 if(available)available.textContent=String(12+count);
 if(total)total.textContent=count+'/8';
 if(jump)jump.textContent=count+'/8 ›';
 if(hint)hint.hidden=!!accountUser;
 if(profile)profile.textContent=count===8?'20 disponibles · colección completa':(12+count)+' disponibles · '+(8-count)+' por descubrir';
 if(!sets)return;
 const groups=globalThis.ICMX_AVATAR_REWARDS?.sets||[],highest=globalThis.ICMX_LAB_AVATAR_REWARDS?.read()?.state?.highest||0;
 const lock='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
 sets.innerHTML=groups.map(g=>{const owned=g.avatars.filter(([id])=>rewardOwned.has(id)).length;const status=owned===4?'Completado':accountUser&&highest>=g.threshold?'En sobres normales':'Completa '+g.threshold+' diseños';return '<div class="avatar-set"><div class="avatar-set-heading"><strong>'+g.threshold+' diseños · '+owned+'/4</strong><span>'+status+'</span></div><div class="avatar-reward-slots">'+g.avatars.map(([id,name])=>rewardOwned.has(id)?'<div class="avatar-reward-slot earned"><img src="'+srcAvatar(id,320)+'" alt="'+name+' obtenido" loading="lazy"></div>':'<div class="avatar-reward-slot" role="img" aria-label="Avatar bloqueado">'+lock+'</div>').join('')+'</div></div>'}).join('');
}
$avatar('avatarRewardJump')?.addEventListener('click',()=>$avatar('avatarCollection')?.scrollIntoView({block:'start',behavior:'auto'}));
function paintAvatarGrid(){
 $avatar('avatarGrid').innerHTML=visibleAvatars().map(([id,name])=>
  '<button type="button" class="avatar-option" data-avatar="'+id+'" aria-pressed="'+(id===draftAvatar)+'" aria-label="Elegir avatar '+name+'">'+
   '<img src="'+srcAvatar(id,128)+'" loading="lazy" decoding="async" width="128" height="128" alt="">'+
   '<span>'+name+'</span></button>').join('');
 paintAvatarDiscovery();
}
function openAvatarPicker(){
 draftAvatar=currentAvatar;
 paintAvatarGrid();
 refreshRewards();
 avatarMessage(accountUser
  ? 'LAB · Tu elección se guardará en la cuenta simulada.'
  : 'Como invitado, el avatar se guarda únicamente en este dispositivo.');
 paintAvatarChoice();
 go('avatarSelect');
 const scroller=$avatar('avatarSelect').querySelector('.avatar-scroller');
 if(scroller)scroller.scrollTop=0;
}
function setAvatarIdentity(user){
 if(accountUser?.id!==user?.id){
  rewardOwned=new Set();rewardSeen=new Set();rewardRequest++;
  if(rewardDialog?.open)rewardDialog.close();
 }
 accountUser=user&&typeof user.id==='string'?user:null;
 const fromAccount=accountUser?.user_metadata?.icmx_avatar_id;
 currentAvatar=accountUser?(allowed(fromAccount)?fromAccount:'moneda'):guestAvatar();
 if(!savingAvatar){
  draftAvatar=currentAvatar;
  if($avatar('avatarGrid')?.children.length){paintAvatarGrid();paintAvatarChoice();}
 }
 paintAvatarImages();
 paintAvatarDiscovery();
 if($avatar('avatarSelect')?.classList.contains('on')&&!savingAvatar){
  avatarMessage(accountUser
   ? 'LAB · Avatar de la cuenta simulada. No afecta tu cuenta real.'
   : 'Avatar de invitado. La elección queda solamente en este dispositivo.');
 }
}
$avatar('profileAvatarButton')?.addEventListener('click',openAvatarPicker);
$avatar('profileAvatarChange')?.addEventListener('click',openAvatarPicker);
$avatar('avatarBack')?.addEventListener('click',()=>{if(!savingAvatar)go('profile')});
$avatar('avatarGrid')?.addEventListener('click',event=>{
 const option=event.target.closest('[data-avatar]');
 if(!option||savingAvatar||!allowed(option.dataset.avatar))return;
 draftAvatar=option.dataset.avatar;
 paintAvatarChoice();
});
$avatar('avatarSave')?.addEventListener('click',async()=>{
 if(savingAvatar||draftAvatar===currentAvatar)return;
 const chosen=draftAvatar;
 const beforeUser=accountUser?.id||null;
 savingAvatar=true;paintAvatarChoice();
 avatarMessage('GUARDANDO AVATAR…');
 try{
  if(beforeUser){
   if(typeof globalThis.icmxLabAvatarSaveForUser!=='function')throw new Error('Sin servicio de cuenta');
   const user=await globalThis.icmxLabAvatarSaveForUser(chosen);
   if(accountUser?.id!==beforeUser||user?.id!==beforeUser||user?.user_metadata?.icmx_avatar_id!==chosen)
    throw new Error('No se confirmó la identidad o el avatar');
   accountUser=user;
  }else{
   if(accountUser)throw new Error('La sesión cambió durante el guardado');
   localStorage.setItem(GUEST_AVATAR_KEY,chosen);
  }
  currentAvatar=chosen;draftAvatar=chosen;
  paintAvatarImages();
  avatarMessage(beforeUser?'Avatar guardado en la cuenta LAB.':'Avatar guardado en este dispositivo.');
  go('profile');
 }catch(_error){
  avatarMessage(beforeUser
   ? 'No se confirmó el cambio en tu cuenta. Tu avatar anterior se conserva.'
   : 'No fue posible guardar el avatar en este dispositivo. Tu selección anterior se conserva.');
 }finally{
  savingAvatar=false;paintAvatarChoice();
 }
});
document.addEventListener('icmx:lab-avatar-auth',()=>{
 const user=globalThis.icmxLabAvatarIdentity();
 if(accountUser?.id!==user?.id||accountUser?.user_metadata?.icmx_avatar_id!==user?.user_metadata?.icmx_avatar_id){
  setAvatarIdentity(user);
 }
});
async function refreshRewards(){
 const uid=accountUser?.id;
 if(!uid||typeof globalThis.icmxLabAvatarRewardsGetForUser!=='function')return false;
 const request=++rewardRequest;
 try{
  const data=await globalThis.icmxLabAvatarRewardsGetForUser();
  if(request!==rewardRequest||accountUser?.id!==uid||data?.uid!==uid)return false;
  rewardOwned=new Set(data.owned.filter(id=>REWARD_ALLOW.has(id)));
  rewardSeen=new Set(data.seen.filter(id=>rewardOwned.has(id)));
  const old=currentAvatar,chosen=accountUser?.user_metadata?.icmx_avatar_id;
  currentAvatar=allowed(chosen)?chosen:'moneda';
  if(draftAvatar===old||!allowed(draftAvatar))draftAvatar=currentAvatar;
  if(currentAvatar!==old)paintAvatarImages();
  paintAvatarDiscovery();
  if($avatar('avatarSelect')?.classList.contains('on')){paintAvatarGrid();paintAvatarChoice();}
  return true;
 }catch(_){return false;}
}
function ensureRewardDialog(){
 if(rewardDialog)return rewardDialog;
 const d=document.createElement('dialog');d.id='icmxAvatarReward';d.setAttribute('aria-labelledby','icmxAvatarRewardTitle');
 d.innerHTML='<div class="icmx-reward-kicker">RECOMPENSA DE COLECCIONISTA</div><h2 id="icmxAvatarRewardTitle">¡Nuevo avatar!</h2><img class="icmx-reward-img" alt=""><strong class="icmx-reward-name"></strong><p>Ya disponible en tu perfil.</p><button type="button" class="icmx-reward-use">USAR AVATAR</button><button type="button" class="icmx-reward-next">CONTINUAR</button><p class="icmx-reward-error" role="status"></p>';
 document.body.appendChild(d);
 async function finish(use){
  if(rewardBusy||!d.open)return;
  const id=d.dataset.avatar,uid=accountUser?.id;
  if(!uid||!rewardOwned.has(id)){d.close();return;}
  rewardBusy=true;d.querySelectorAll('button').forEach(el=>el.disabled=true);
  const note=d.querySelector('.icmx-reward-error');note.textContent='';
  try{
   if(use){
    const saved=await globalThis.icmxLabAvatarSaveForUser(id);
    if(saved?.id!==uid||accountUser?.id!==uid||saved?.user_metadata?.icmx_avatar_id!==id)throw Error('No se confirmó el avatar');
    accountUser=saved;currentAvatar=id;draftAvatar=id;paintAvatarImages();
   }
   if(accountUser?.id!==uid){d.close();return;}
   try{await globalThis.icmxLabAvatarRewardAckForUser(id);}catch(_){}
   if(accountUser?.id===uid)rewardSeen.add(id);
   if(d.open)d.close();
  }catch(_){note.textContent='No se pudo cambiar el avatar. Puedes hacerlo desde tu perfil.';}
  finally{rewardBusy=false;d.querySelectorAll('button').forEach(el=>el.disabled=false);}
 }
 d.querySelector('.icmx-reward-use').onclick=()=>finish(true);
 d.querySelector('.icmx-reward-next').onclick=()=>finish(false);
 d.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
 rewardDialog=d;return d;
}
function maybeRevealReward(){
 if(!accountUser||!$avatar('pack')?.classList.contains('on')||!$avatar('sum')?.classList.contains('on')||$avatar('p1LevelUp')?.open||rewardDialog?.open)return;
 const next=REWARD_CATALOG.find(([id])=>rewardOwned.has(id)&&!rewardSeen.has(id));if(!next)return;
 const d=ensureRewardDialog(),[id,name]=next;d.dataset.avatar=id;
 const img=d.querySelector('.icmx-reward-img');img.src=srcAvatar(id,320);img.alt=name;
 d.querySelector('.icmx-reward-name').textContent=name;d.querySelector('.icmx-reward-error').textContent='';
 d.showModal();d.querySelector('.icmx-reward-next').focus({preventScroll:true});
}
document.addEventListener('icmx:avatar-reward-summary',async()=>{if(await refreshRewards())maybeRevealReward();});
$avatar('p1LevelUp')?.addEventListener('close',maybeRevealReward);
document.addEventListener('icmx:lab-avatar-auth',()=>{refreshRewards();});
setAvatarIdentity(globalThis.icmxLabAvatarIdentity());
document.documentElement.dataset.icmxAvatarReady='true';
refreshRewards();
