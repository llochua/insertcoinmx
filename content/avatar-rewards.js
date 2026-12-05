/* Insert Coin MX — LAB ONLY. Pure avatar reward rules, not wired to production. */
(function(root){
const api=(function buildRewards(){
 const sets=Object.freeze([
 Object.freeze({threshold:25,avatars:Object.freeze([["cd-pirata","CD pirata"],["memory-card","Memory Card"],["mando-arcade","Mando arcade"],["token","Token"]].map(Object.freeze))}),
 Object.freeze({threshold:50,avatars:Object.freeze([["ranura-25c","Ranura 25¢"],["crt","CRT"],["cassette","Cassette"],["corazon-pixelado","Corazón pixelado"]].map(Object.freeze))})
 ]);
 const ids=new Set(sets.flatMap(s=>s.avatars.map(a=>a[0])));
 function completedDesigns(have,levels){
  const stages=levels.progress(have);
  if(!stages[0]?.complete)return 0;
  return stages[1]?.complete?50:25;
 }
 function available(milestone,owned){return sets.filter(s=>s.threshold<=milestone).flatMap(s=>s.avatars.map(a=>a[0])).filter(id=>!owned.includes(id));}
 function initialize({prelaunchMilestone=0}={}) {
  return {version:1,owned:[],count:0,launchDue:prelaunchMilestone>=25,highest:prelaunchMilestone>=50?50:prelaunchMilestone>=25?25:0,processed:[]};
 }
 // Pure prototype. In production only the server may call this after a successful,
 // authoritative regular pack transaction. Persist state + grant atomically with pack ID.
 function advance(state,{packId,kind,committed,registered=false,before,after,random=Math.random}){
  if(!state||state.version!==1)throw new Error("Initialize state from verified launch snapshot first");
  if(registered!==true||kind!=="regular"||committed!==true||typeof packId!=="string"||!packId||state.processed.includes(packId))return {state,granted:null};
  const owned=[...new Set(state.owned.filter(x=>ids.has(x)))];
  const highest=Math.max(state.highest,before,after);
  const next={...state,owned,highest,processed:[...state.processed,packId]};
  const pending=available(Math.max(state.highest,before),owned);
  if(!pending.length){next.count=0;return {state:next,granted:null};}
  next.count=state.count+1;
  if(!state.launchDue&&next.count<10)return {state:next,granted:null};
  const roll=random();
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new Error("Invalid random draw");
  const granted=pending[Math.floor(roll*pending.length)];
  next.owned.push(granted);
  next.count=0;next.launchDue=false;
  return {state:next,granted};
 }
 return Object.freeze({sets,completedDesigns,available,initialize,advance});
})();
if(typeof module==='object'&&module.exports)module.exports=api;else root.ICMX_AVATAR_REWARDS=api;
})(globalThis);
