/** QA · cartas de colección (plantilla hoodie-v4) en el LAB independiente.
 * Renderer, CSS, efectos y datos reales. Compara contra la referencia aprobada (Hyrule Hoodie V4)
 * con efectos congelados, y guarda capturas a 320, 390 y 1280 px. Sin Auth, sin Supabase.
 */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const OUT='qa/screenshots/colecciones';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
 '.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp',
 '.ttf':'font/ttf','.otf':'font/otf','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const file=resolve(ROOT,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
  if(!file.startsWith(ROOT+sep))throw Error('Fuera del repositorio');
  const bytes=await readFile(file);
  res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});
  res.end(bytes);
 }catch{res.writeHead(404);res.end('No existe')}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/qa/design-system/colecciones.html';
const FREEZE=`*,*::before,*::after{animation:none!important;transition:none!important}
.icmx-cc{--mx:50%!important;--my:30%!important;--rx:0deg!important;--ry:0deg!important;transform:none!important}
.icmx-cc-barrido,.icmx-cc-destello{display:none!important}`;
const browser=await chromium.launch(process.env.ICMX_CHROME==='true'?{headless:true,channel:'chrome'}
  :process.env.ICMX_CHROMIUM_PATH?{headless:true,executablePath:process.env.ICMX_CHROMIUM_PATH}:{headless:true});
await mkdir(OUT,{recursive:true});
// Espera a que las 4 ilustraciones estén cargadas Y decodificadas (el renderer usa decoding='async':
// `complete` puede ser verdadero antes de que la imagen se pinte). Falla con el archivo exacto si alguna no carga.
const ready=async page=>{
  await page.waitForFunction(()=>{
    const cards=[...document.querySelectorAll('.icmx-cc')];
    return cards.length===4&&cards.every(c=>c.querySelector('.icmx-cc-arte')?.complete)&&document.fonts.status==='loaded';
  },null,{timeout:15000});
  const bad=await page.evaluate(async()=>{
    const ims=[...document.querySelectorAll('.icmx-cc .icmx-cc-arte')];
    const res=await Promise.allSettled(ims.map(im=>im.decode()));
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    return ims.filter((im,i)=>res[i].status==='rejected'||!im.naturalWidth).map(im=>im.currentSrc||im.src);
  });
  assert.deepEqual(bad,[],'ilustraciones sin cargar');
};
try{
 // 1) Comportamiento y capturas por ancho
 for(const [width,height] of [[320,700],[390,844],[1280,900]]){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2});
  const page=await context.newPage(),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  page.on('requestfailed',r=>{if(!/^https?:\/\/(?!127\.0\.0\.1)/.test(r.url()))errors.push('falló '+r.url());});
  await context.route(/https?:\/\/(?!127\.0\.0\.1)/,route=>{external.push(route.request().url());route.abort();});
  assert.equal((await page.goto(url,{waitUntil:'domcontentloaded'}))?.status(),200);
  await ready(page);await page.selectOption('#dis','hyrule');await ready(page);await page.waitForTimeout(400);
  const info=await page.evaluate(()=>[...document.querySelectorAll('.icmx-cc')].map(c=>{
    const f=n=>c.querySelector('[data-icmx-field="'+n+'"]');
    const leader=c.querySelector('[data-icmx-cc="leader"]');
    return {variant:c.dataset.variant,collection:c.dataset.collection,
      nombre:f('cc-nombre')?.textContent,points:f('points')?.textContent,rareza:f('cc-rareza')?.textContent,
      pop:!!c.querySelector('[data-icmx-field="pop"],[data-icmx-pop-icon]'),
      leaderX:+leader.getAttribute('x'),labelX:+f('points-label').getAttribute('x'),
      shell:!!c.querySelector('.icmx-shell'),art:c.querySelector('.icmx-cc-arte').currentSrc.split('/').slice(-3).join('/'),
      estrellas:c.querySelectorAll('[data-icmx-cc="mark"] path').length};
  }));
  assert.deepEqual(info.map(x=>x.variant),['b','e','r','f']);
  assert.deepEqual(info.map(x=>x.points),['10','25','50','100'],'valores existentes');
  assert.deepEqual(info.map(x=>x.rareza),['Común','Holo','Dorada','Arte Especial']);
  assert.deepEqual(info.map(x=>x.estrellas),[0,1,2,3]);
  for(const x of info){
    assert.equal(x.collection,'navidad-gamer');assert.equal(x.nombre,'Hyrule Hoodie');
    assert.equal(x.pop,false,'sin POP');assert.equal(x.shell,false,'sin shell horneado');
    assert.ok(x.leaderX>200&&x.leaderX<330,'guía después de la etiqueta: '+x.leaderX);
    assert.ok(x.labelX>700&&x.labelX<880,'«Valor» alineado a la derecha: '+x.labelX);
    assert.equal(x.art,'navidad-gamer/arte/hyrule_'+x.variant+'.webp');
  }
  // Texto dinámico: cambiar el nombre redibuja sin tocar la ilustración.
  await page.fill('#nombre','Game Over Hoodie');await page.waitForTimeout(300);
  assert.equal(await page.locator('.icmx-cc [data-icmx-field="cc-nombre"]').first().textContent(),'Game Over Hoodie');
  await page.fill('#nombre','Hyrule Hoodie');await ready(page);await page.waitForTimeout(300);
  const cargadas=new Set();
  for(const [id,number] of [['gameover','01/05'],['hyrule','02/05'],['invaderhoodie','03/05'],['mainstream','04/05'],['neo','05/05']]){
    await page.selectOption('#dis',id);await ready(page);
    const rows=await page.evaluate(()=>[...document.querySelectorAll('.icmx-cc')].map(c=>{const im=c.querySelector('.icmx-cc-arte');return {v:c.dataset.variant,point:c.querySelector('[data-icmx-field="points"]')?.textContent,labels:[...c.querySelectorAll('svg text')].map(t=>t.textContent),src:im.currentSrc,w:im.naturalWidth,h:im.naturalHeight};}));
    assert.deepEqual(rows.map(x=>x.point),['10','25','50','100']);
    for(const x of rows){
      assert.ok(x.labels.includes('Colección '+number),id+' '+x.v);
      assert.ok(x.src.endsWith('/'+id+'_'+x.v+'.webp'),'arte de '+id+'_'+x.v+': '+x.src);
      assert.ok(x.w>=600&&x.h>=900,'ilustración sin cargar o incompleta: '+id+'_'+x.v+' ('+x.w+'×'+x.h+')');
      cargadas.add(id+'_'+x.v);
    }
    await page.screenshot({path:`${OUT}/navidad-${id}-${width}.png`,fullPage:width>500});
  }
  assert.equal(cargadas.size,20,'las 20 ilustraciones de Navidad Gamer cargadas ('+width+' px)');
  await page.selectOption('#dis','hyrule');await ready(page);
  assert.deepEqual(errors,[],'sin errores de página');
  assert.deepEqual(external,[],'sin peticiones externas');
  await page.screenshot({path:`${OUT}/lab-${width}.png`,fullPage:width>500});
  await context.close();
 }
 // 2) Fidelidad contra la referencia aprobada (efectos congelados, 960×1340)
 const context=await browser.newContext({viewport:{width:2300,height:1100},deviceScaleFactor:2});
 const page=await context.newPage();
 await page.goto(url);await ready(page);await page.selectOption('#dis','hyrule');await ready(page);await page.fill('#numero','');await ready(page);await page.addStyleTag({content:FREEZE});await page.waitForTimeout(600);
 const cards=page.locator('.icmx-cc');
 for(const [i,v] of ['b','e','r','f'].entries()){
  const shot=await cards.nth(i).screenshot({path:`${OUT}/renderer-hyrule-${v}.png`});
  const diff=await page.evaluate(async([b64,ref])=>{
    const load=src=>new Promise((ok,ko)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=ko;im.src=src;});
    const [a,b]=await Promise.all([load('data:image/png;base64,'+b64),load(ref)]);
    const px=im=>{const c=document.createElement('canvas');c.width=960;c.height=1340;const x=c.getContext('2d');x.drawImage(im,0,0,960,1340);return x.getImageData(0,0,960,1340).data;};
    const A=px(a),B=px(b);let sum=0,big=0;
    for(let i=0;i<A.length;i+=4){const d=(Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2]))/3;sum+=d;if(d>40)big++;}
    return {mean:sum/(A.length/4),big:big/(A.length/4)};
  },[shot.toString('base64'),'qa/screenshots/colecciones/referencia-hyrule-v4-'+v+'.webp']);
  console.log(`Hyrule ${v}: diferencia media ${diff.mean.toFixed(2)} · píxeles distintos ${(diff.big*100).toFixed(2)} %`);
  assert.ok(diff.mean<6,'diferencia media contra V4 ('+v+'): '+diff.mean);
  assert.ok(diff.big<.01,'píxeles distintos contra V4 ('+v+'): '+diff.big);
 }
 await context.close();
 console.log('✓ Cartas de colección: 4 rarezas, valores, sin POP/GOTY, datos dinámicos y fidelidad V4 (320/390/1280).');
}finally{await browser.close();server.close();}
