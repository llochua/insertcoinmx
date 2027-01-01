/* Insert Coin MX · Hoodie Ranger · carta de colección (plantilla ranger-v1: Común, Holo, Dorada, Arte Especial y Legendary).
 * Una imagen fija por carta (marco, fondo y prenda) y los datos en SVG encima.
 * Movimiento y brillo como las demás cartas (ICMX_COLLECTION_FX: cursor, dedo y giroscopio), pero solo con
 * transform: el navegador no repinta la carta. Las miniaturas van quietas.
 * No lee ni escribe progreso, Auth ni Supabase. Los datos llegan de ICMX_COLLECTION_DATA.resolveCollection.
 */
(function(root){
'use strict';
const NS='http://www.w3.org/2000/svg',RAREZA={b:'Común',e:'Holo',r:'Dorada',f:'Arte Especial',l:'Legendary'},MARCA={b:'●',e:'★',r:'◆',f:'✦',l:'★★★★'},TINTA='#17161b',CLARO='#ffffff';
const AV='AV,"Avenir Next",sans-serif',NUM='AVK,AV,"Avenir Next",sans-serif';
const COLOR={rangeramarilla:'Amarilla',rangerazul:'Azul',rangernegra:'Negra',rangerroja:'Roja',rangerrosa:'Rosa',rangerverde:'Verde',rangerseis:'Los seis'};
function texto(svg,valor,x,y,tam,o={}){
  const t=document.createElementNS(NS,'text');
  const a={x,y,'font-size':tam,'font-family':o.familia||AV,'font-weight':o.peso||700,'text-anchor':o.ancla||'start','letter-spacing':o.esp||0,fill:o.color};
  for(const k in a)t.setAttribute(k,a[k]);
  for(const [v,p] of Array.isArray(valor)?valor:[[valor]]){const s=document.createElementNS(NS,'tspan');s.textContent=v;if(p)s.setAttribute('font-weight',p);t.appendChild(s);}
  svg.appendChild(t);return t;
}
function datosComun(svg,card,variant,options){
  const color=card.id==='rangeramarilla'?TINTA:CLARO;
  texto(svg,card.categoria,131.5,84,27,{ancla:'middle',esp:1.6,color:'#131217'});
  texto(svg,card.numero.slice(0,2),479,1019,54,{ancla:'middle',esp:-1.5,familia:NUM,peso:400,color});
  texto(svg,card.nombre,480,1167,78,{ancla:'middle',esp:-1.6,color});
  texto(svg,card.subtitulo.toLocaleUpperCase('es-MX'),483,1215,26,{ancla:'middle',esp:6,color});
  texto(svg,[['Colección ',600],[card.numero,700]],64,1284,25,{color});
  texto(svg,'● '+RAREZA[variant],480,1284,25,{ancla:'middle',color});
  texto(svg,'Valor '+options.points,896,1284,25,{ancla:'end',color});
}
// Ilustradas: el arte manda. Los datos van solo en la franja de abajo, fuera de la ilustración.
function datosIlustrada(svg,card,variant,options){
  const color=TINTA;
  texto(svg,card.numero.slice(0,2),479.5,1184,34,{ancla:'middle',esp:-1,familia:NUM,peso:400,color:variant==='r'?'#ffdf7e':card.id==='rangeramarilla'?TINTA:CLARO});
  texto(svg,COLOR[card.id].toLocaleUpperCase('es-MX'),64,1192,20,{esp:4,color});
  texto(svg,card.nombre,62,1238,45,{esp:-.8,color});
  texto(svg,card.historia.toLocaleUpperCase('es-MX'),896,1192,20,{ancla:'end',esp:3,color});
  texto(svg,card.titulo,896,1238,Math.min(45,Math.round(660/card.titulo.length)),{ancla:'end',esp:-.8,color});
  texto(svg,[['Colección ',600],[card.numero,700]],64,1290,24,{color});
  texto(svg,MARCA[variant]+' '+RAREZA[variant],480,1290,24,{ancla:'middle',color});
  texto(svg,'Valor '+options.points,896,1290,24,{ancla:'end',color});
}
// Arte Especial: la ilustración va completa. Datos chicos en las esquinas de abajo, a los lados del personaje.
function datosEspecial(svg,card,variant,options){
  const color=CLARO,der={ancla:'end',color};
  texto(svg,COLOR[card.id].toLocaleUpperCase('es-MX'),50,1228,17,{esp:3.4,color});
  texto(svg,card.nombre,49,1262,30,{esp:-.4,color});
  texto(svg,[['Colección ',600],[card.numero,700]],50,1295,20,{color});
  texto(svg,card.historia.toLocaleUpperCase('es-MX'),911,1228,17,{...der,esp:2.6});
  texto(svg,card.titulo,910,1262,30,{...der,esp:-.4});
  texto(svg,[[MARCA[variant]+' '+RAREZA[variant],700],[' · Valor '+options.points,600]],910,1295,18.5,der);
}
// Legendary: nada sobre los seis. El título vive en el cielo, como en un cartel.
function datosLegendary(svg,card,variant,options){
  const o={ancla:'middle',color:CLARO};
  texto(svg,card.nombre.toLocaleUpperCase('es-MX'),484,142,22,{...o,esp:7.5});
  texto(svg,card.titulo,480,220,82,{...o,esp:-2.3});
  texto(svg,[['Colección ',600],[card.numero,700],['  ·  ',600],[MARCA[variant]+' '+RAREZA[variant],700],['  ·  Valor '+options.points,600]],480,269,24,o);
}
function create(card,variant='b',options={}){
  if(!RAREZA[variant])throw Error('Rareza sin plantilla en Hoodie Ranger');
  if(!/^\d{2}\/\d{2}$/.test(card.numero||''))throw Error('Número inválido');
  const base=String(options.assetRoot||''),raiz=!base||base.endsWith('/')?base:base+'/';
  const nodo=document.createElement('figure');
  nodo.className='icmx-ranger';nodo.dataset.cardId=card.id;nodo.dataset.variant=variant;
  nodo.setAttribute('role','img');
  nodo.setAttribute('aria-label',card.nombre+(variant==='l'?' · ':' ')+COLOR[card.id]+' · '+RAREZA[variant]+' · '+card.numero+' · Valor '+options.points);
  const img=document.createElement('img');
  img.alt='';img.decoding='async';img.draggable=false;img.width=960;img.height=1340;
  img.onerror=()=>{nodo.dataset.error='missing-art';};
  img.src=raiz+(options.quality==='thumb'?card.arte.replace('/arte/','/thumb/'):card.arte);
  const svg=document.createElementNS(NS,'svg');
  svg.setAttribute('viewBox','0 0 960 1340');svg.setAttribute('aria-hidden','true');
  (variant==='b'?datosComun:variant==='f'?datosEspecial:variant==='l'?datosLegendary:datosIlustrada)(svg,card,variant,options);
  if(variant!=='b'){const m=document.createElement('i');m.className='icmx-ranger-lamina';nodo.append(m);}
  nodo.append(img);
  // Puntos de lámina de las Arte Especial del álbum: sobre la ilustración, bajo los textos.
  if((variant==='f'||variant==='l')&&options.quality!=='thumb'&&options.effects!==false)
    for(const c of variant==='l'?['icmx-ranger-puntos icmx-ranger-puntos-fijos','icmx-ranger-puntos']:['icmx-ranger-puntos']){const d=document.createElement('i');d.className=c;nodo.append(d);}
  nodo.append(svg);
  if(options.quality!=='thumb'&&options.effects!==false){
    for(const c of ['icmx-ranger-luz','icmx-ranger-barrido']){const d=document.createElement('i');d.className=c;nodo.append(d);}
    nodo.classList.add('icmx-ranger-viva');
    if(root.ICMX_COLLECTION_FX)root.ICMX_COLLECTION_FX.attach(nodo);
  }
  return nodo;
}
// El número es de la carta, no del diseño: vive en cada rareza de coleccion.json.
function resolve(input,options){
  const design=(options.collection.disenos||[]).find(d=>d.id===input.d),face=design&&design.cartas[input.v];
  // El adaptador del sitio aún no conoce la rareza «l»: se le pasa la misma cara con una clave que sí acepta y su valor.
  if(input.v==='l'&&face)return root.ICMX_COLLECTION_DATA.resolveCollection({d:input.d,v:'f'},{...options,points:options.points??250,
    collection:{...options.collection,disenos:[{...design,cartas:{f:face}}]},editorialOverrides:{...options.editorialOverrides,numero:face.numero}});
  return root.ICMX_COLLECTION_DATA.resolveCollection(input,{...options,editorialOverrides:{...options.editorialOverrides,numero:face?face.numero:''}});
}
root.ICMX_RANGER_CARD=Object.freeze({create,resolve});
})(typeof window!=='undefined'?window:globalThis);
