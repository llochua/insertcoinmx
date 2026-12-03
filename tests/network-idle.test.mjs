import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCommunityRanking} from '../content/community-ranking.mjs';
import {createPlayerRanking} from '../content/player-ranking.mjs';

test('passive navigation and countdown do not request snapshots or rankings',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const cloud=readFileSync(new URL('../content/cloud-sync.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(cloud,/\bsetInterval\s*\(/);
 const go=html.slice(html.indexOf('function go(id){'),html.indexOf('function refresh(){',html.indexOf('function go(id){')));
 assert.ok(go.includes("if(id==='scores'){communityRanking?.refresh();playerRanking?.refresh()}"));
 assert.ok(go.includes("else if(id==='album'||id==='pack')ensureCommunityData()"));
 assert.ok(html.includes('if(!communityRanking||communityInitialRequested)return;communityInitialRequested=true'));
 assert.ok(html.includes("if(['scores','album','pack'].includes(cur)||$('zoom').open)ensureCommunityData()"));
 assert.doesNotMatch(go,/cloudSync\?\.check|checkOnDemand/);
 assert.ok(go.includes('if(ngPack&&!ngRemoteForIdentity())ngRefresh(true)'));
 assert.doesNotMatch(html,/setInterval\([^\n]*ngRefresh/);
 assert.ok(html.includes('setInterval(()=>{if(!document.hidden)updatePackSelector()},1000)'));
 assert.ok(cloud.includes('async function readyForMutation()'));
 assert.ok(cloud.includes('await client.rpc(\'icmx_navidad_action\''));
});
test('ranking cache: shared requests, vote refresh and thirty idle minutes',async()=>{
 const realNow=Date.now;
 let now=1700000000000, aggregates=0, history=0, votes=0, leaderboard=0;
 Date.now=()=>now;
 try{
  const community=createCommunityRanking({request:async(name)=>{
   if(name==='icmx_community_aggregates'){aggregates++;return []}
   if(name==='icmx_community_vote'){votes++;return null}
   throw new Error(name)
  },historyRequest:async()=>{history++;return {day:'2026-12-01',positions:{}}}});
  const players=createPlayerRanking({request:async()=>{leaderboard++;return {pts:[],cards:[],designs:[],duplicates:[],ratings:[]}}});
  await Promise.all([community.refresh(),community.refresh(),players.refresh(),players.refresh()]);
  assert.deepEqual([aggregates,history,leaderboard],[1,1,1]);
  now+=60000;
  await community.refresh();await players.refresh();
  assert.deepEqual([aggregates,history,leaderboard],[1,1,1]);
  await community.vote('test','tier',1);
  assert.deepEqual([aggregates,history,leaderboard,votes],[2,1,1,1]);
  // A clock advance alone is not a request: there is no refresh timer.
  now+=1800000;
  assert.deepEqual([aggregates,history,leaderboard],[2,1,1]);
  // Explicit ranking visit after expiry refreshes once.
  await Promise.all([community.refresh(),players.refresh()]);
  assert.deepEqual([aggregates,history,leaderboard],[3,2,2]);
 }finally{Date.now=realNow}
});
