// Isolated: tests no fallback, never contacts Resend or Supabase.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const source=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/shop-live-mail/index.ts'),'utf8').replace("import {render} from './template.mjs';","");
let handler,calls=0;
vm.runInNewContext(stripTypeScriptTypes(source),{Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',SHOP_LAB_RESEND_API_KEY:'re_synthetic_lab_only'})[k]},serve:f=>handler=f},fetch:()=>{calls++;throw Error('network forbidden')},Request,Response,AbortSignal,JSON,render:()=>{throw Error('unexpected render')}});
(async()=>{const r=await handler(new Request('https://example.test',{method:'POST'}));assert.deepEqual(await r.json(),{configured:false});assert.equal(calls,0);console.log('PASS: sandbox mail key cannot wake production queue; zero requests.')})().catch(e=>{console.error(e);process.exitCode=1});
