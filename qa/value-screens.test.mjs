import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {collectionPoints,VARIANT_POINTS} from '../content/community-value.mjs';

const html=readFileSync('index.html','utf8');
const css=readFileSync('content/community-value-ui.css','utf8');
const renderer=readFileSync('content/card-renderer.js','utf8');
const runtime=readFileSync('content/card-runtime.js','utf8');
const shellGen=readFileSync('cartas/generar-shells.py','utf8');
const key=pat=>assert.ok(html.includes(pat),'Falta en index.html: '+pat);

test('Conservar High Scores arcade con Coleccionistas y POP',()=>{
 for(const id of ['scoreCardCount','scorePopPanel','scoreRankColumn','scoreDataScope','scoreTopTitle'])
  key('id="'+id+'"');
 for(const view of ['pts','pop'])key('data-record-view="'+view+'"');
 assert.match(html,/<section class="view" id="scores">[\s\S]*?HIGH SCORES[\s\S]*?TOP 10/);
 assert.match(html,/rank-empty/);
 const section=html.slice(html.indexOf('<section class="view" id="scores">'),html.indexOf('<section class="view" id="profile"'));
 assert.doesNotMatch(section,/id="bkExp"|id="bkImp"|RESPALDO DE TU PROGRESO|BONUS STATS|data-score-metric/);
});
test('Valor y POP sobre la imagen, con reacciones antes de la narrativa y sin fórmula duplicada',()=>{
 key('id="profileValuePoints"');
 key('id="fDesignValue"');
 key('id="communityRankRows"');
 for(const id of ['zVoting','zRate','zLikeStatus','zNarrative','zDesignPopularity'])key('id="'+id+'"');
 key('content/card-runtime.js?v=');
 key('content/card-renderer.js?v=');
 key('content/card-data-adapter.js?v=');
 const zoomStart=html.indexOf('<dialog class="zoom" id="zoom"');
 const zoom=html.slice(zoomStart,html.indexOf('</dialog>',zoomStart));
 assert.ok(zoomStart>=0&&zoom.includes('id="zRate"')&&zoom.includes('id="zNarrative"'));
 assert.ok(zoom.indexOf('id="zRate"')<zoom.indexOf('id="zNarrative"'),'Reacciones antes de la narrativa');
 assert.doesNotMatch(zoom,/zCommunityFormula|zLikeYes|zLikeNo/,'Sin fórmula ni botones de Like duplicados');
 assert.match(html,/const TN=\['Me encantaaaa','Me gusta','Está bien','No me gusta'\]/);
 assert.match(html,/previous===r\?null:r/,'Segundo toque retira la reacción');
 assert.doesNotMatch(html,/id="zVariantPoints"|id="zGoty"|class="icmx-card-value"/);
 assert.match(renderer,/field:'pop'/);
 assert.match(html,/ICMX_CARD_RUNTIME\?\.mount\(fx,card,updateCardValueUI\(card\)\)/);
 assert.match(css,/#zoom \.icmx-card-value-note/);
 assert.doesNotMatch(html,/738 POP|480 PTS/);
});
test('Los sobres distinguen una primera obtención de una repetida',()=>{
 key("c._new?(c.ng?'+'+NG_POINTS[v]+' PTS':valueVariantPoints(v)===null?");
 key(":'0 PTS'}</div>${baseHtml(c)}");
 assert.deepEqual({...VARIANT_POINTS},{b:10,e:25,r:50,f:100});
});
test('El historial actual de PTS se calcula mediante el motor existente',()=>{
 const start=html.indexOf('let communityValueEngine=null;');
 const end=html.indexOf('const PRUEBA=false;',start);
 assert.ok(start>=0&&end>start);
 const section=html.slice(start,end);
 const catalog=[
  {k:'abuket_b',bx:false,img:'abuket'},
  {k:'abuket_e',bx:false,img:'abuket_e'},
  {k:'arcade_f',bx:false,img:'arcade_f'},
  {k:'bonus_b',bx:true,img:'bonus'}
 ];
 const seasonal={have:{}},NG_POINTS={b:10,e:25,r:50,f:100,l:250};
 const ctx={S:{have:{abuket_b:3,abuket_e:2,bonus_b:5}},CARDS:catalog,window:{},
  VL:['b','e','r','f'],NG_POINTS,ngRead:()=>seasonal,ngHave:()=>seasonal.have,
  ngPoints:()=>Object.keys(seasonal.have).reduce((n,k)=>n+NG_POINTS[k.at(-1)],0)};
 vm.createContext(ctx);
 vm.runInContext(section+'\nglobalThis.testAPI={setEngine:(v)=>communityValueEngine=v,points:collectionPointsLocal,update:updateCardValueUI};',ctx);
 ctx.testAPI.setEngine({collectionPoints,VARIANT_POINTS});
 assert.equal(ctx.testAPI.points(),35);
 ctx.S.have.abuket_b=1;ctx.S.have.abuket_e=1;
 assert.equal(ctx.testAPI.points(),35,'Canjear copias conserva los puntos');
 assert.equal(ctx.testAPI.update({k:'abuket_b',v:'b',bx:false}).points,10);
 assert.equal(ctx.testAPI.update({k:'abuket_e',v:'e',bx:false}).points,25);
 assert.equal(ctx.testAPI.update({k:'arcade_f',v:'f',bx:false}).points,100);
 assert.equal(ctx.testAPI.update({k:'bonus_b',v:'b',bx:true}).points,null);
 assert.equal(ctx.testAPI.update({k:'abuket_b',v:'b',bx:false}).pop,null);
 ctx.S.have={arcade_f:1};assert.equal(ctx.testAPI.points(),100);
 ctx.S.have={};assert.equal(ctx.testAPI.points(),0);
 seasonal.have={nggameover_b:3,ngnavidadgamer_l:1};
 assert.equal(ctx.testAPI.points(),260,'Las cartas de temporada y Legendary cuentan una vez');
 seasonal.have.ngnavidadgamer_b=1;ctx.S.have={navidadgamer_b:1};
 catalog.push({k:'navidadgamer_b',bx:false,img:'navidadgamer'});
 assert.equal(ctx.testAPI.points(),270,'La misma variante original no puntúa dos veces');
 assert.equal(ctx.testAPI.update({k:'ngnavidadgamer_l',v:'l',bx:false}).points,250);
});
test('El nuevo renderer elimina los parches: un solo pie SVG sobre shell sin tinta',()=>{
 assert.match(shellGen,/def vaciar_pie_inferior\(marco\):/);
 assert.match(shellGen,/x0, x1 = 39, 921/);
 assert.match(shellGen,/y0, y1 = 1226, 1299/);
 assert.match(shellGen,/quality = 91 if path.parent.name == 'cs2' else 88/);
 assert.match(renderer,/type:'footer-plate'/);
 assert.match(renderer,/data-icmx-footer-plate/);
 assert.match(renderer,/field:'collection-number'/);
 assert.match(renderer,/field:'pop'/);
 assert.match(runtime,/drawInto/);
 assert.match(runtime,/svg\.icmx-data/);
 assert.doesNotMatch(html,/content\/card-value-overlay\.js\?v=/);
 assert.doesNotMatch(html,/ICMX_CARD_VALUE\.mount\(/);
 assert.doesNotMatch(css,/\.fx>canvas\.icmx-card-face-values/);
});

test('La ficha publica únicamente Tier, sin Like derivado',()=>{
 assert.match(html,/communityVote\(id,'tier',next\)/);
 assert.doesNotMatch(html,/communityVote\([^\n]*,'like',/);
});

test('POP remains secondary and GOTY remains only a reaction',()=>{
 assert.doesNotMatch(renderer,/etiqueta_goty|— GOTY/);
 assert.match(renderer,/data-icmx-pop-icon/);
 assert.match(html,/<div class="fv" id="fVers"><\/div><section id="fDesignValue"/);
 assert.doesNotMatch(html,/class="pop-meter"|class="pop-sources"/);
});

test('Invitación real: una elección por sobre regular en Común, Holo o Dorada sin voto; Arte Especial no',()=>{
 const a=html.indexOf('function choosePackRating('),b=html.indexOf('// Pausa de lectura',a);
 assert.ok(a>=0&&b>a);
 const choose=new Function('DB','storyFor','editorialDesignId',html.slice(a,b)+';return choosePackRating')({a:{},b:{},bonus:{bx:true},navidadgamer:{}},()=>false,c=>c.ng?(c.original==='navidadgamer'?'navidadgamer':null):c.d);
 const base={v:'b',d:'a',_new:false},cards=[{v:'e',d:'a'},base,{v:'r',d:'b'},{v:'f',d:'b'},{v:'l',d:'b'},{v:'b',d:'bonus'},{v:'b',d:'b',ng:true}];
 assert.equal(choose(cards,{},()=>.30),-1);
 assert.equal(choose(cards,{},()=>.299),0);
 assert.equal(choose(cards,{a:0},()=>0),2);
 assert.equal(choose([{v:'f',d:'a'},{v:'l',d:'a'}],{},()=>0),-1);
 const seasonal={v:'b',d:'ngnavidadgamer',ng:true,original:'navidadgamer'};
 assert.equal(choose([seasonal],{},()=>0),0);
 assert.equal(choose([seasonal],{navidadgamer:0},()=>0),-1);
 assert.equal(choose([{...seasonal,v:'e'}],{},()=>0),0);
 assert.equal(choose([{...seasonal,d:'nggameover',original:'gameover'}],{},()=>0),-1);
 assert.match(html,/packRatingIndex=choosePackRating\(hand,S.rate\)/);
 assert.doesNotMatch(html,/labForceRating|data-lab-action="rating"/);
 assert.match(html,/const PRUEBA=false;/);
});

test('Navidad Gamer usa los textos originales y el mismo formato de revelación',()=>{
 const scope={window:{}};vm.runInNewContext(readFileSync('content/card-texts.js','utf8'),scope);
 const a=html.indexOf('const CARD_TEXTS='),b=html.indexOf('const storyLabel=',a);
 const api=new Function('window',html.slice(a,b)+';return {editorialDesignId,storyFor}')(scope.window);
 const card={ng:true,original:'navidadgamer',d:'ngnavidadgamer'};
 assert.match(api.storyFor({...card,v:'e'}),/ugly sweaters/);
 assert.match(api.storyFor({...card,v:'r'}),/gorrito de Santa/);
 assert.equal(api.storyFor({...card,v:'b'}),'');
 assert.equal(api.storyFor({...card,original:'gameover',v:'e'}),'');
 assert.equal(api.editorialDesignId(card),'navidadgamer');
 assert.match(html,/disc on dx editorial-reveal-v2 v-/);
 assert.match(html,/!\['b','e','r'\]\.includes\(c\.v\)\)return/);
 assert.match(html,/c\.ng\?'\+'\+NG_POINTS\[v\]\+' PTS'/);
});
