// Resumen de sobres: las invitaciones editoriales deben conducir al relato real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const context={window:{}};
vm.runInNewContext(readFileSync(new URL('../content/card-texts.js',import.meta.url),'utf8'),context);
const texts=context.window.ICMX_CARD_TEXTS;

// Ejecutar las funciones reales de producción, no una copia de su lógica.
const start=html.indexOf('const storyFor='),end=html.indexOf('const storyHtml=',start);
assert.ok(start>=0&&end>start,'Existe el módulo editorial de producción');
function fixture(){
 const store=new Map(),nodes=new Map();
 const focus={isConnected:true,focus(){this.focused=true}};
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{dataset:{},style:{setProperty(){}},open:false,complete:false,showModal(){this.open=true},focus(){this.focused=true},getAttribute(k){return this[k]}});
  return nodes.get(id);
 };
 const sandbox={
  NARRATIVAS:Object.fromEntries(Object.entries(texts).map(([id,t])=>[id,{e:t.holo,r:t.dorada}])),
  localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},
  document:{activeElement:focus,querySelectorAll:()=>[]},$,DB:{},artOf:id=>'d/'+id+'.webp',dcol:()=> '#222222',bgFromArtwork:()=>null,
  esc:v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
 };
 const api=vm.runInNewContext(html.slice(start,end)+'\n;({storyModule,storyFor,storyUnread,openEditorial,getReturn:()=>storyReturn})',sandbox);
 return {api,$,store,focus};
}
test('Los escenarios aprobados muestran una invitación solo con relato',()=>{
 const {api}=fixture();
 assert.equal(api.storyModule({d:'gatosamurai',v:'f',k:'gatosamurai_f'}),'');
 assert.match(api.storyModule({d:'abuket',v:'e',k:'abuket_e',_new:true}),/Cómo se diseñó/);
 assert.match(api.storyModule({d:'arcade',v:'r',k:'arcade_r'}),/La anécdota/);
 assert.equal(api.storyModule({d:'arcade',v:'b',k:'arcade_b'}),'');
});

test('El módulo pertenece a cada carta del resumen, también a la protagonista',()=>{
 const {api}=fixture();
 const c={d:'arcade',v:'r',k:'arcade_r',_new:true};
 const item=api.storyModule(c,'span','rc-story-cta'),hero=api.storyModule(c,'button','rh-story-cta');
 assert.match(item,/^<span [^>]*rc-story-cta[^>]*data-story-key="arcade_r"/);
 assert.doesNotMatch(item,/<button/,'No anidar botones dentro de la carta');
 assert.match(hero,/^<button type="button"[^>]*rh-story-cta[^>]*data-story-key="arcade_r"/);
 assert.match(item,/Contenido desbloqueado/);
 assert.match(html,/\$\{storyModule\(c,'span','rc-story-cta'\)\}/);
 assert.match(html,/\$\{storyModule\(H,'button','rh-story-cta'\)\}/);
 assert.match(html,/\.rs2 \.rg \.rc \.editorial-story/);
});

test('El CTA abre el relato real, conserva su origen y marca la lectura',()=>{
 const {api,$,store,focus}=fixture(),c={d:'arcade',v:'r',k:'arcade_r',n:'Arcade',_new:true};
 assert.equal(api.storyUnread(c),true);
 api.openEditorial(c);
 assert.equal($('editorialStoryReader').open,true);
 assert.equal($('editorialStoryText').textContent,texts.arcade.dorada);
 assert.equal($('editorialStoryArt').src,'d/arcade.webp');
 assert.equal(api.getReturn(),focus);
 assert.equal(api.storyUnread(c),false);
 assert.deepEqual(JSON.parse(store.get('icmx-story-read-v1')),['arcade_r']);
 assert.match(api.storyModule(c),/Volver a leer/);
 const narrative=html.indexOf('id="zNarrative"'),voting=html.indexOf('id="zVoting"');
 assert.ok(voting>=0&&narrative>voting,'Calificar sigue primero');
 assert.match(html,/if\(entry\)openEditorial\(hand\.find/);
 assert.match(html,/querySelectorAll\('\.rh-story-cta'\).*openEditorial/);
 assert.match(html,/editorialStoryReader'\)\.addEventListener\('close'[^\n]*back\.focus/);
});

test('La espera usa el contador real y conserva el acceso al álbum',()=>{
 assert.match(html,/id="sNextTime"\>\$\{ngPack\?ngClock\(\):nextPackCountdown\(\)\}<\/time>/);
 assert.match(html,/Recibirás 2 sobres nuevos en el siguiente ciclo de 6 horas/);
 assert.match(html,/refreshSummaryActions\(\)/);
 assert.match(html,/id="sAlb"/);
 assert.doesNotMatch(html,/Vista de propuesta/);
});
