// Cartas de colección (plantilla hoodie-v4): datos, valores, separación de recursos y manifiesto.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const context={};
vm.runInNewContext(read('content/card-renderer.js'),context);
vm.runInNewContext(read('content/card-data-adapter.js'),context);
const R=context.ICMX_CARD_RENDERER,A=context.ICMX_CARD_DATA;
const rarezas=JSON.parse(read('cartas/colecciones/rarezas.json'));
const manifiesto=JSON.parse(read('cartas/colecciones/manifiesto.json'));
const colecciones=fs.readdirSync(path.join(root,'cartas/colecciones'))
  .filter(n=>fs.existsSync(path.join(root,'cartas/colecciones',n,'coleccion.json')))
  .map(n=>JSON.parse(read('cartas/colecciones/'+n+'/coleccion.json')));
const navidad=colecciones.find(c=>c.id==='navidad-gamer');
const card=(v,extra={})=>({...A.resolveCollection({d:'hyrule',v},{collection:navidad}).card,...extra});
const texts=layers=>layers.filter(l=>l.type==='text').map(l=>l.text);

test('API de colecciones expuesta sin tocar la del álbum',()=>{
  for(const k of ['create','renderData','makeLayers','shellKey','createCollection','makeCollectionLayers','assertCollection'])
    assert.equal(typeof R[k],'function',k);
  assert.equal(typeof A.resolveCollection,'function');
  assert.equal(R.COLLECTION_GEOMETRY.template,'hoodie-v4');
});
test('valores y estrellas = sistema existente (10/25/50/100 · 0/1/2/3)',()=>{
  assert.deepEqual(rarezas.orden,['b','e','r','f']);
  for(const v of rarezas.orden){
    assert.equal(rarezas.rarezas[v].valor,R.pointsOf(v,{}),'valor '+v);
    assert.equal(rarezas.rarezas[v].valor,A.POINTS[v]);
    const layers=R.makeCollectionLayers(card(v),v,{});
    assert.ok(texts(layers).includes(String(A.POINTS[v])),'Valor '+v);
    assert.equal(layers.find(l=>l.type==='cc-mark').stars,rarezas.rarezas[v].estrellas);
    assert.ok(texts(layers).includes(rarezas.rarezas[v].nombre));
  }
});
test('los hoodies no tienen POP ni GOTY (ni capa ni dato)',()=>{
  for(const v of ['b','e','r','f']){
    const layers=R.makeCollectionLayers(card(v),v,{pop:43});
    assert.ok(!layers.some(l=>l.type==='pop-icon'||l.field==='pop'));
    assert.ok(!texts(layers).some(t=>/GOTY|TOP|#43/.test(t)));
  }
  assert.throws(()=>R.makeCollectionLayers(card('e',{pop:12}),'e',{}),/POP/);
  assert.throws(()=>R.makeCollectionLayers(card('e',{goty:1}),'e',{}),/GOTY/);
});
test('todos los textos variables salen de los datos',()=>{
  const layers=R.makeCollectionLayers(card('e',{nombre:'Game Over Hoodie',historia:'Otra historia',titulo:'Nuevo título',capitulo:'04',numero:'03/06'}),'e',{points:31});
  const t=texts(layers);
  for(const s of ['Game Over Hoodie','OTRA HISTORIA','Nuevo título','04','Colección 03/06','31','Holo','NAVIDAD GAMER'])assert.ok(t.includes(s),s);
  const pill=layers.find(l=>l.type==='cc-pill');assert.equal(pill.text,'GAMER');
});
test('Común lleva subtítulo; Holo/Dorada/Especial capítulo y título',()=>{
  const b=texts(R.makeCollectionLayers(card('b'),'b',{}));
  assert.ok(b.includes('COLECCIÓN DE TEMPORADA'));assert.ok(!b.includes('THE WRONG HERO'));
  const f=texts(R.makeCollectionLayers(card('f'),'f',{}));
  assert.ok(f.includes('THE WRONG HERO'));assert.ok(f.includes('03'));assert.ok(f.includes('El guardián'));
  assert.throws(()=>R.makeCollectionLayers(card('r',{capitulo:''}),'r',{}),/capítulo/);
});
test('sin número el pie dice «Colección»',()=>{
  assert.ok(texts(R.makeCollectionLayers(card('b',{numero:''}),'b',{})).includes('Colección'));
});
test('la ilustración es independiente de los datos',()=>{
  const a=card('r'),b=card('r',{nombre:'Otro',titulo:'Otro',numero:'01/06'});
  assert.equal(a.arte,b.arte);
  assert.equal(a.arte,'cartas/colecciones/navidad-gamer/arte/hyrule_r.webp');
  assert.throws(()=>R.assertCollection({...a,arte:'../x.webp'},'r'),/arte/);
  assert.throws(()=>R.assertCollection({...a,arte:'https://x.y/z.webp'},'r'),/arte/);
});
test('Arte Especial usa la geometría a sangre (pestaña y pastilla propias)',()=>{
  const G=R.COLLECTION_GEOMETRY,f=R.makeCollectionLayers(card('f'),'f',{}),b=R.makeCollectionLayers(card('b'),'b',{});
  assert.equal(f.find(l=>l.type==='cc-tab').y,G.tab.especial.y);
  assert.equal(b.find(l=>l.type==='cc-tab').y,G.tab.y);
  assert.equal(f.find(l=>l.type==='cc-pill').x,G.pill.especial.x);
});
test('evento apagado y datos válidos en todas las colecciones',()=>{
  for(const c of colecciones){
    assert.equal(c.evento?.activo,false,c.id);
    assert.equal(c.plantilla,'hoodie-v4');
    for(const d of c.disenos)for(const v of ['b','e','r','f']){
      const res=A.resolveCollection({d:d.id,v},{collection:c});
      R.assertCollection(res.card,v);
    }
  }
});
test('manifiesto al día: cada carta con su arte y huella',()=>{
  const esperadas=colecciones.flatMap(c=>c.disenos.flatMap(d=>['b','e','r','f'].map(v=>c.id+'/'+d.id+'/'+v)));
  assert.deepEqual(manifiesto.cartas.map(x=>x.clave),esperadas);
  for(const x of manifiesto.cartas){
    const file=path.join(root,x.arte);
    assert.ok(fs.existsSync(file),x.arte);
    const hash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    assert.equal(hash,x.sha256,'huella '+x.arte+' (corre construir.py)');
    assert.equal(x.valor,A.POINTS[x.rareza]);
  }
});
test('el álbum no cambia: makeLayers sigue igual para una carta normal',()=>{
  const sample={id:'sonic',nombre:'Sonic',categoria:'GAMER',ref:'Sonic the Hedgehog',ref2:'',
    linea:'Corre.',frase:'Gotta go fast.',numero:'092/109',tipo:'Álbum',full:'F32',version_original:'comun'};
  const layers=R.makeLayers(sample,'b',{});
  assert.ok(layers.every(l=>!String(l.type).startsWith('cc-')));
  assert.ok(layers.some(l=>l.field==='pop'));
});


test('Navidad Gamer: cinco números independientes y 20 cartas',()=>{
  assert.deepEqual(navidad.disenos.map(d=>d.numero),['01/05','02/05','03/05','04/05','05/05']);
  for(const d of navidad.disenos)for(const v of rarezas.orden){
    const x=A.resolveCollection({d:d.id,v},{collection:navidad});
    const t=texts(R.makeCollectionLayers(x.card,v,x.options));
    assert.ok(t.includes('Colección '+d.numero));
    assert.ok(t.includes(String(A.POINTS[v])));
  }
  assert.equal(manifiesto.cartas.filter(x=>x.coleccion==='navidad-gamer').length,20);
});
