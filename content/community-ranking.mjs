import {rankDesigns,popularityTrend} from './community-value.mjs?v=20261130rank';
/** One request per refresh, never substitutes local votes for global data. */
export function createCommunityRanking({request,historyRequest=null,onChange=()=>{}}){
 let sequence=0,state={status:'idle',rows:[],aggregates:[]};
 const publish=next=>{state=next;onChange(state)};
 return {
  get state(){return state},
  get(id){return state.rows.find(row=>row.id===id)||null},
  async refresh(){
   const seq=++sequence;
   if(state.status!=='ready')publish({...state,status:'loading'});
   try{
    const [rows,history]=await Promise.all([request('icmx_community_aggregates'),historyRequest?Promise.resolve().then(historyRequest).catch(()=>null):null]);
    if(!Array.isArray(rows))throw Error('Invalid ranking response');
    const validHistory=!!history&&typeof history.day==='string'&&history.positions&&typeof history.positions==='object'&&!Array.isArray(history.positions)&&Object.values(history.positions).every(p=>Number.isSafeInteger(p)&&p>0);
    const ranked=rankDesigns(rows).map(r=>({...r,trend:popularityTrend(r.position,validHistory?history.positions[r.id]:null,validHistory)}));
    if(seq===sequence)publish({status:rows.length?'ready':'disabled',rows:ranked,aggregates:rows,historyDay:validHistory?history.day:null});
   }catch(e){if(seq===sequence)publish({...state,status:'offline'})}
   return state;
  },
  async vote(design,channel,value){
   if(channel!=='tier')throw Error('Unsupported vote channel');
   await request('icmx_community_vote',{p_design:design,p_channel:channel,p_value:value});
   return this.refresh();
  },
  async reta(day,matches){
   if(!validRetaMatches(matches))throw Error('Incomplete Reta ballot');
   await request('icmx_community_reta',{p_day:day,p_matches:matches});
   return this.refresh();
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
