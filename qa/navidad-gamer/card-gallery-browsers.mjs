import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),out=path.join(root,'qa-output');
await mkdir(out,{recursive:true});
const sha=async name=>{const b=await readFile(name);return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
for(const [file,expected] of Object.entries({
 'qa/design-system/legendary/frame.webp':'2dde17af242b6fa319da022149cef5936478829e',
 'qa/design-system/legendary-lab.css':'7f8171042a83fd602959f4d987e08f6935d0cf33',
 'qa/design-system/legendary-lab.js':'9d7add89899a43fde3714ebbbe0189c793c9f0ea',
 'qa/design-system/legendary/navidadgamer.webp':'8d20d22d98f5e0275999814f003ea0739f6e2070'
}))assert.equal(await sha(file),expected,file);
const manifest=JSON.parse(await readFile('qa/navidad-gamer/manifest.json','utf8'));
assert.equal(manifest.enabled,false);
assert.equal(manifest.packShare,null);
assert.equal(manifest.existingDesign.legendaryPreview.enabledInPacks,false);
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.css':'text/css','.otf':'font/otf'};
const server=createServer(async(req,res)=>{try{const name=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!name.startsWith(root+path.sep)||!(await stat(name)).isFile())throw Error('file');res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream'});res.end(await readFile(name))}catch{res.writeHead(404);res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
const url='http://127.0.0.1:'+server.address().port+'/qa/navidad-gamer/cards.html';
try{
 browser=await chromium.launch({headless:true,...(process.env.ICMX_CHROME==='true'?{channel:'chrome'}:{})});
 for(const [label,width,height] of [['mobile',390,844],['desktop',1440,1000]]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(()=>document.querySelectorAll('.tile').length===5&&!document.querySelector('.tile[data-ready="pending"]'),null,{timeout:30000});
  await page.evaluate(()=>document.fonts.ready);
  const checks=await page.locator('.tile').evaluateAll(tiles=>tiles.map(t=>{const f=t.querySelector('.fx'),im=f.querySelector('img'),b=f.getBoundingClientRect(),legend=f.querySelector('.lg-data');return {ready:t.dataset.ready,label:t.querySelector('.label').textContent,ratio:b.width/b.height,src:new URL(im.src).pathname,visible:getComputedStyle(f).visibility,images:[...f.querySelectorAll('img')].map(i=>[i.complete,i.naturalWidth,i.naturalHeight]),legend:legend?[...legend.querySelectorAll('text')].map(t=>t.textContent):null,svg:f.querySelectorAll('svg.icmx-data').length,hasPop:!!legend?.textContent.includes('POP')}}));
  console.log(label,JSON.stringify(checks));
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow');
  for(const row of checks){assert.equal(row.ready,'true',JSON.stringify(row));assert.equal(row.visible,'visible');assert.ok(Math.abs(row.ratio-960/1340)<0.005);assert.ok(row.images.every(i=>i[0]&&i[1]>0&&i[2]>0))}
  for(let i=0;i<4;i++){assert.equal(checks[i].svg,1);assert.match(checks[i].src,/^\/cs\//)}
  assert.deepEqual(checks[4].legend,['★★★★','LEGENDARY','Navidad Gamer','250 PTS']);
  assert.equal(checks[4].hasPop,false);
  assert.equal(checks[4].src,'/qa/design-system/legendary/navidadgamer.webp');
  assert.equal(checks[4].images.length,2);
  await page.screenshot({path:path.join(out,label+'-gallery.png'),fullPage:true,animations:'disabled'});
  await page.locator('.tile').last().locator('.fx').screenshot({path:path.join(out,label+'-legendary.png'),animations:'disabled'});
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await page.route('**/qa/design-system/legendary/frame.webp',r=>r.abort());
 await page.goto(url);
 await page.waitForFunction(()=>document.querySelectorAll('.tile').length===5&&!document.querySelector('.tile[data-ready="pending"]'));
 assert.equal(await page.locator('.tile').last().getAttribute('data-ready'),'false');
 assert.equal(await page.locator('.tile').last().locator('.fx').evaluate(el=>getComputedStyle(el).visibility),'hidden');
 assert.equal(await page.locator('.tile[data-ready="true"]').count(),4);
 await page.close();
 console.log('PASS: source identity, event disabled, five rarities, two viewports, fail-closed Legendary');
}finally{await browser?.close();server.close()}
