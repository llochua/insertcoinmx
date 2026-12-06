/* LAB only: local test account, no Auth or network. */
(function(root){
 'use strict';
 const engine=root.ICMX_AVATAR_REWARDS,levels=root.ICMX_PLAYER1_LEVELS;
 if(!engine||!levels)throw Error('LAB reward rules unavailable');
 const entry=new URLSearchParams(location.search).get('flow')==='onboarding';
 const key=entry?'icmx-lab-entry-avatar-rewards-v1':'icmx-lab-avatar-rewards-v1';
 const uid='lab-avatar-reward-account';
 function read(){try{const x=JSON.parse(localStorage.getItem(key)||'null');return x?.state?.version===1&&Array.isArray(x.state.owned)&&Array.isArray(x.state.processed)&&Array.isArray(x.seen)?x:null}catch(_){return null}}
 function write(x){localStorage.setItem(key,JSON.stringify(x))}
 function identity(){const x=read();return x&&!x.signedOut?{id:uid,user_metadata:{icmx_avatar_id:x.selected||'moneda'}}:null}
 function profile(){const x=read();return identity()?{ini:x.profile?.ini||'LAB',handle:x.profile?.handle||'lab_player',email:x.profile?.email||'jugador@ejemplo.com'}:null}
 function setProfile(p){const x=read();if(!identity())return false;if(!/^[A-Z0-9!?*+.@#$%-]{3}$/.test(p.ini)||!/^[a-z0-9_]{3,20}$/.test(p.handle)||p.handle==='ocupado')return false;x.profile={...profile(),ini:p.ini,handle:p.handle};write(x);notify();return true}
 function login({ini='LAB',handle='lab_player',email='jugador@ejemplo.com',milestone=0}={}){const x=read()||{state:engine.initialize({prelaunchMilestone:milestone}),seen:[],selected:'moneda'};x.signedOut=false;if(!x.profile)x.profile={ini,handle,email};write(x);notify();return profile()}
 function logout(){const x=read();if(!x)return;x.signedOut=true;write(x);notify()}
 function notify(){document.dispatchEvent(new Event('icmx:lab-avatar-auth'))}
 function reset(){localStorage.removeItem(key);notify()}
 function seed(mode){
  const threshold=mode==='50'?50:mode==='24'?0:25;
  const state=engine.initialize({prelaunchMilestone:mode==='25'||mode==='50'?threshold:0});
  if(mode==='new25'||mode==='next25')state.highest=25;
  if(mode==='next25')state.count=9;
  write({state,seen:[],selected:'moneda'});notify()
 }
 function record({packId,before,after}){
  const x=read();if(!x||!identity())return null;
  const result=engine.advance(x.state,{packId,kind:'regular',committed:true,registered:true,before:engine.completedDesigns(before,levels),after:engine.completedDesigns(after,levels)});
  if(result.state!==x.state){if(!Array.isArray(x.viewed))x.viewed=[...x.state.owned];x.state=result.state;write(x)}
  return result.granted
 }
 const base=new Set('moneda pizza control cartucho bote-tinta mago gato-afk jos glitch playera rasqueta-malla arcade'.split(' '));
 root.icmxLabAvatarIdentity=identity;
 root.icmxLabAvatarRewardsGetForUser=async()=>{const x=read();return x&&identity()?{uid,owned:[...x.state.owned],seen:[...x.seen],viewed:[...(Array.isArray(x.viewed)?x.viewed:x.state.owned)]}:null};
 root.icmxLabAvatarRewardsViewForUser=async(ids)=>{const x=read();if(!identity()||!x)throw Error('Sin cuenta LAB');const viewed=new Set(Array.isArray(x.viewed)?x.viewed:x.state.owned);for(const id of ids)if(x.state.owned.includes(id))viewed.add(id);x.viewed=[...viewed];write(x);return [...x.viewed]};
 root.icmxLabAvatarRewardAckForUser=async(id)=>{const x=read();if(!identity()||!x?.state.owned.includes(id))throw Error('Recompensa no obtenida');if(!x.seen.includes(id)){x.seen.push(id);write(x)}};
 root.icmxLabAvatarSaveForUser=async(id)=>{const x=read();if(!identity()||!x||(!base.has(id)&&!x.state.owned.includes(id)))throw Error('Avatar bloqueado');x.selected=id;write(x);notify();return identity()};
 root.ICMX_LAB_AVATAR_REWARDS=Object.freeze({seed,reset,record,read,profile,setProfile,login,logout});
 window.addEventListener('storage',e=>{if(e.key===key)notify()});
})(globalThis);
