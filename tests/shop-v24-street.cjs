// Offline. Same street rule in both buyer pages and the three Edge Functions.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const cases=[['Encinos 115','115','Encinos'],['Encinos 115 115','115','Encinos'],['Prolongación 5','5','Prolongación 5'],['Encinos #115','115','Encinos'],['Encinos No. 115','115','Encinos'],['Encinos, núm 115','115','Encinos'],['Encinos 115-A','115-a','Encinos'],['Encinos','115','Encinos'],['Encinos 1115','115','Encinos 1115'],['Calle 5','5','Calle 5'],['Calle 5 5','5','Calle 5'],['Av. 16','16','Av. 16'],['Calle Norte 12','12','Calle Norte 12'],['Camino 8','8','Camino'],['16 de Septiembre','16','16 de Septiembre'],['115','115','115'],['Encinos 115','','Encinos 115']];
const files=[['dist/sandbox/index.html','function renderDelivery('],['dist/venta/index.html','function renderDelivery('],['qa/supabase/functions/shop-lab-shipping/index.ts','function delivery('],['supabase/functions/shop-live-shipping/index.ts','function delivery('],['supabase/functions/shop-lab-guide/index.ts','function address(']];
for(const [p,end] of files){let src=cut(fs.readFileSync(p,'utf8'),'function streetOnly(',end);if(p.endsWith('.ts'))src=stripTypeScriptTypes(src);const c={};vm.createContext(c);vm.runInContext(src,c);
 for(const [street,number,out] of cases)assert.equal(c.streetOnly(street,number),out,p+' '+street+' | '+number)}
// Guide: old orders already saved with the number twice, and the 30-character origin limit.
const g=vm.createContext({});vm.runInContext(stripTypeScriptTypes(cut(fs.readFileSync('supabase/functions/shop-lab-guide/index.ts','utf8'),'const text=','// Never persist')),g);
const base={name:'QA Cliente',email:'qa@example.test',phone:'5555555555',street:'Encinos 115',number:'115',reference:'R'.repeat(30)};
assert.equal(g.address(base,false).street1,'Encinos 115');assert.equal(g.address({...base,street:'Sector 115',streetNumberIsName:true},false).street1,'Sector 115 115');
for(const phone of ['----------','123456789','12345678901','abc5555555555'])assert.throws(()=>g.address({...base,phone},false));assert.equal(g.address({...base,phone:'+52 555 555 5555'},false).phone,'5555555555');assert.equal(g.address(base,true).street1,'Encinos 115');
assert.throws(()=>g.address({...base,reference:'R'.repeat(31)},true),/1–30/);assert.doesNotThrow(()=>g.address({...base,reference:'R'.repeat(40)},false));assert.throws(()=>g.address({...base,reference:'R'.repeat(41)},false));
console.log('PASS: repeated street number removed once in 5 files, numbered streets kept, origin reference 30 and destination 40.');
