// Production smoke test: dedicated real Auth guest identities only. Never uses existing users.
// No tokens, publishable keys, or responses are written to logs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const config=readFileSync('content/auth-account.js','utf8');
const url=config.match(/const SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
const key=config.match(/const SUPABASE_PUBLISHABLE_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
assert.ok(url==='https://ynugqxbtszhsupadqdkz.supabase.co' && key,'Expected production public configuration');
const marker='navidad-qa-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT;
async function request(path,{token,body,method='POST'}={}){
 const response=await fetch(url+path,{method,headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
 let value;try{value=await response.json()}catch{value=null}
 return {ok:response.ok,status:response.status,value};
}
async function guest(suffix){
 const r=await request('/auth/v1/signup',{body:{data:{icmx_release_qa:marker,icmx_release_qa_identity:suffix}}});
 assert.ok(r.ok,'Real guest signup HTTP '+r.status);
 const {access_token:token,user}=r.value??{};
 assert.ok(token&&user?.id&&user.is_anonymous===true,'Expected a new guest identity');
 console.log('QA guest '+suffix+' created: '+user.id);
 const check=await request('/auth/v1/user',{token,method:'GET'});
 assert.ok(check.ok&&check.value?.id===user.id,'Real Auth validation failed');
 return {token,id:user.id};
}
async function rpc(session,name,body={}){
 const r=await request('/rest/v1/rpc/'+name,{token:session.token,body});
 assert.ok(r.ok,name+' HTTP '+r.status);
 return r.value;
}
const state=s=>rpc(s,'icmx_navidad_state');
const act=(s,id,rev,action='open')=>rpc(s,'icmx_navidad_action',{p_request_id:id,p_expected_revision:rev,p_action:action});
const unauth=await request('/rest/v1/rpc/icmx_navidad_state',{body:{}});
assert.ok(!unauth.ok,'Unauthenticated access unexpectedly allowed');
const a=await guest('A'), b=await guest('B');
assert.notEqual(a.id,b.id);
const initial=await state(a);
assert.equal(initial.active,true);assert.equal(initial.revision,0);assert.deepEqual(initial.have,{});
assert.deepEqual((await state(b)).have,{});
const req=randomUUID();
const [one,two]=await Promise.all([act(a,req,0),act(a,req,0)]);
assert.deepEqual([one.status,two.status].sort(),['duplicate','issued']);
assert.equal(one.cards.length,3);assert.deepEqual(one.cards,two.cards);
assert.ok(one.cards.every(c=>/^ng(?:navidadgamer|gameover|hyrule|invaderhoodie|mainstream|neo)_[berf]$/.test(c)||c==='ngnavidadgamer_l'));
const stored=await state(a);assert.equal(stored.revision,1);
assert.equal(Object.values(stored.have).reduce((sum,n)=>sum+n,0),3);
assert.ok(stored.next>stored.serverNow);
assert.deepEqual((await state(b)).have,{});
assert.equal((await act(a,randomUUID(),0)).status,'conflict');
assert.equal((await act(a,randomUUID(),1)).status,'no_packs');
assert.equal((await act(a,randomUUID(),1,'trade')).status,'not_enough_duplicates');
assert.deepEqual((await state(a)).have,stored.have);
console.log('PASS: production Auth, isolated accounts, 3-card issuance, duplicate request, quota, revision, trade threshold, persistence, anonymous denial.');
