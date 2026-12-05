const assert=require('node:assert/strict');
const levels=require('../../content/player1-levels.js');
const rewards=require('../../content/avatar-rewards.js');
const inv=n=>Object.fromEntries(levels.levels.flatMap(l=>l.designs).slice(0,n).map(id=>[id+'_b',1]));
const step=(s,id,before,after=before,kind='regular',committed=true,random=()=>0,registered=true)=>rewards.advance(s,{packId:String(id),kind,committed,registered,before,after,random});
function run(){
assert.equal(rewards.completedDesigns(inv(24),levels),0);
assert.equal(rewards.completedDesigns(inv(25),levels),25);
assert.equal(rewards.completedDesigns(inv(49),levels),25);
assert.equal(rewards.completedDesigns(inv(50),levels),50);
const legacy=inv(25);delete legacy.ochentas_b;legacy.invader_e=1;
assert.equal(rewards.completedDesigns(legacy,levels),25);
const extras=inv(24);extras.ngnavidadgamer_b=1;extras.x_l=1;
assert.equal(rewards.completedDesigns(extras,levels),0);
for(const milestone of [25,50]){
 let s=rewards.initialize({prelaunchMilestone:milestone});const grants=[];
 for(let i=1;i<=85;i++){const r=step(s,i,milestone);s=JSON.parse(JSON.stringify(r.state));if(r.granted)grants.push([i,r.granted]);}
 const n=milestone===25?4:8;
 assert.deepEqual(grants.map(g=>g[0]),Array.from({length:n},(_,i)=>1+i*10));
 assert.equal(new Set(grants.map(g=>g[1])).size,n);
 assert.equal(s.count,0);
 assert.equal(step(s,1,milestone).state,s);
 assert.equal(step(s,86,milestone,milestone,'event').state,s);
 assert.equal(step(s,86,milestone,milestone,'regular',false).state,s);
}
let s=rewards.initialize();
s=step(s,'cross',0,25).state;assert.equal(s.count,0);
for(let i=1;i<=9;i++){const r=step(s,i,25);assert.equal(r.granted,null);s=r.state;}
const tenth=step(s,10,25);assert.ok(tenth.granted);s=tenth.state;
for(let i=11;i<=40;i++)s=step(s,i,25).state;
assert.equal(s.owned.length,4);s=step(s,41,25,50).state;
for(let i=42;i<=51;i++)s=step(s,i,50).state;
assert.equal(s.owned.length,5);
let guest=rewards.initialize();
for(let i=1;i<=40;i++){const r=step(guest,'guest'+i,50,50,'regular',true,()=>0,false);assert.equal(r.state,guest);assert.equal(r.granted,null);}
for(let i=1;i<=9;i++){const r=step(guest,'registered'+i,50);assert.equal(r.granted,null);guest=r.state;}
const first=step(guest,'registered10',50);assert.ok(first.granted);assert.equal(first.state.highest,50);
console.log('Avatar reward regression suite: PASS');
}
run();
