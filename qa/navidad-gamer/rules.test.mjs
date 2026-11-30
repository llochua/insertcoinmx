import assert from 'node:assert/strict';
import fs from 'node:fs';
import {active,eventKeys,eventProgress,eventVisible,chooseEventCard} from './rules.mjs';
const raw=JSON.parse(fs.readFileSync(new URL('./manifest.json',import.meta.url),'utf8'));
const e={...raw,enabled:true,packShare:1};
const start=Date.parse(e.startsAt),end=Date.parse(e.endsAt);
assert(!active(raw,start));assert(!active(e,start-1));assert(active(e,start));assert(active(e,end-1));assert(!active(e,end));
assert.equal(eventKeys(e).length,23);assert.equal(new Set(eventKeys(e)).size,23);assert(eventKeys(e).every(k=>/^[a-z0-9]{1,40}_[berf]$/.test(k)));assert.equal(eventProgress(e,{gameoverhoodie_b:3,neohoodie_f:1,gameover_b:4}).owned,2);assert(eventVisible(e,{gameoverhoodie_b:1},end));assert(!eventVisible(e,{},end));
for(const v of ['b','e','r','f']){assert(chooseEventCard(e,v,'original_'+v,()=>0,start).endsWith('_'+v));assert.equal(chooseEventCard(e,v,'original_'+v,()=>0,end),'original_'+v);assert.equal(chooseEventCard(raw,v,'original_'+v,()=>0,start),'original_'+v);}
assert.equal(chooseEventCard({...e,packShare:null},'b','original_b',()=>0,start),'original_b');
console.log('Navidad Gamer staged rules OK');
