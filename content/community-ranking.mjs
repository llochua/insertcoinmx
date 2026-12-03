import {rankDesigns,popularityTrend} from './community-value.mjs?v=20261130rank';
/** Shared five-minute read cache; mutations always refresh aggregates, not daily history. */
export function createCommunityRanking({request,historyRequest=null,onChange=()=>{}}){
 const TTL=300000;
 let sequence=0,state={status:'idle',rows:[],aggregates:[]},active=null,refreshedAt=-Infinity,historyAt=-Infinity,historyValue=null;
 async function readHistory(){
  if(!historyRequest)return null;
  if(Date.now()-historyAt<TTL)return historyValue;
  try{historyValue=await historyRequest();historyAt=Date.now();return historyValue}catch(_){return null}
 }
 const publish=next=>{state=next;onChange(state)};
 return {
  get state(){return state},
  get(id){return state.rows.find(row=>row.id===id)||null},
  async refresh(force=false){
   while(active){if(!force)return active;await active;}
   if(!force&&['ready','disabled'].includes(state.status)&&Date.now()-refreshedAt<TTL)return state;
   const seq=++sequence;
   if(state.status!=='ready')publish({...state,status:'loading'});
   active=(async()=>{try{
    const [rows,history]=await Promise.all([request('icmx_community_aggregates'),readHistory()]);
    if(!Array.isArray(rows))throw Error('Invalid ranking response');
    const validHistory=!!history&&typeof history.day==='string'&&history.positions&&typeof history.positions==='object'&&!Array.isArray(history.positions)&&Object.values(history.positions).every(p=>Number.isSafeInteger(p)&&p>0);
    const ranked=rankDesigns(rows).map(r=>({...r,trend:popularityTrend(r.position,validHistory?history.positions[r.id]:null,validHistory)}));
    if(seq===sequence){refreshedAt=Date.now();publish({status:rows.length?'ready':'disabled',rows:ranked,aggregates:rows,historyDay:validHistory?history.day:null});}
   }catch(e){if(seq===sequence)publish({...state,status:'offline'})}
   return state;})();
   try{return await active}finally{active=null}
  },
  async vote(design,channel,value){
   if(channel!=='tier')throw Error('Unsupported vote channel');
   await request('icmx_community_vote',{p_design:design,p_channel:channel,p_value:value});
   return this.refresh(true);
  },
  async reta(day,matches){
   if(!validRetaMatches(matches))throw Error('Incomplete Reta ballot');
   await request('icmx_community_reta',{p_day:day,p_matches:matches});
   return this.refresh(true);
  }
 };
}
export function validRetaMatches(matches){
 if(!Array.isArray(matches)||matches.length!==7)return false;
 const seen=new Set();let champion=null;
 for(const m of matches){
  if(!m||!['winner','loser'].every(k=>typeof m[k]==='string'&&/^[a-z0-9]{1,40}$/.test(m[k]))||m.winner===m.loser)return false;
  if(champion===null){seen.add(m.winner);seen.add(m.loser)}
  else{
   const challenger=m.winner===champion?m.loser:m.loser===champion?m.winner:null;
   if(!challenger||seen.has(challenger))return false;
   seen.add(challenger);
  }
  champion=m.winner;
 }
 return seen.size===8;
}
