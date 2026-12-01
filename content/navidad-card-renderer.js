/* Insert Coin MX · CardRenderer v2 (piloto; no reemplaza el render de producción).
 * Composición: WebP SIN datos (cs/cs2) + capas SVG + datos inmutables.
 * No escribe progreso, no consulta Supabase y no crea cartas coleccionables.
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const VARIANTS = Object.freeze({b:'comun',e:'holo',r:'dorada',f:'full'});
  const DEFAULT_POINTS = Object.freeze({b:10,e:25,r:50,f:100});
  const COLORS = Object.freeze({b:'#191200',e:'#131111',r:'#191203',f:'#ffffff'});
  const NAMES = Object.freeze({b:'Común',e:'Holo',r:'Dorada',f:'Arte Especial'});
  const CSS_ID = 'icmx-card-renderer-css';
  let maskSequence = 0;

  function assertData(card, variant) {
    if (!card || !/^[a-z0-9]{1,40}$/.test(String(card.id || ''))) throw Error('ID de carta inválido');
    if (!Object.prototype.hasOwnProperty.call(VARIANTS, variant)) throw Error('Rareza inválida');
    if (variant === 'f' && !card.full) throw Error('La carta no tiene versión Full');
    for (const key of ['nombre','categoria','ref','linea','frase']) {
      if (typeof card[key] !== 'string') throw Error('Falta el dato: '+key);
    }
    if (!/^(GAMER|ANIME|PELÍCULAS|CARICATURAS|OTROS)$/.test(card.categoria)) throw Error('Categoría inválida');
  }
  function shellKey(card, variant) {
    if (variant === 'f' && card.releaseFullLabel) return card.releaseFullLabel;
    if (variant === 'f') return card.fullKey || 'F_'+card.id;
    const original = card.version_original || 'comun';
    return VARIANTS[variant] === original ? card.id : card.id+'_'+variant;
  }
  function cleanRoot(rootPath) {
    const value=String(rootPath||'');
    return !value?'':(value.endsWith('/')?value:value+'/');
  }
  function numLabel(card, variant, opts) {
    if (card.tipo !== 'Álbum') return 'BONUS';
    if (variant === 'f') return card.full
      ? String(card.full).replace(/^F/,'F').padStart(3,'0')+'/'+(opts.unknownAlbumTotal?'???':String(opts.fullTotal || 0).padStart(2,'0'))
      : 'BONUS';
    // El número es dato editorial; no integra las claves de progreso.
    return String(card.numero || '').trim() || '—';
  }
  function pointsOf(variant, options) {
    const explicit = options.points;
    return Number.isSafeInteger(explicit) && explicit >= 0 && explicit <= 999999
      ? explicit : DEFAULT_POINTS[variant];
  }
  function popOf(options) {
    return Number.isSafeInteger(options.pop) && options.pop > 0 && options.pop <= 1000
      ? '#'+String(options.pop) : '—';
  }
  function el(name, attrs, content) {
    const node = document.createElementNS(NS,name);
    for (const [key,val] of Object.entries(attrs || {})) node.setAttribute(key,String(val));
    if (content !== undefined) node.textContent = String(content);
    return node;
  }
  function css() {
    if (document.getElementById(CSS_ID)) return;
    const style = document.createElement('style');
    style.id=CSS_ID;
    style.textContent = `
.icmx-dynamic-card{display:block;position:relative;isolation:isolate;width:100%;aspect-ratio:960/1340;margin:0;overflow:hidden;border-radius:4.6%;background:#181625}
.icmx-dynamic-card>.icmx-shell{display:block;width:100%;height:100%;object-fit:fill}
.icmx-dynamic-card>.icmx-data{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.icmx-dynamic-card .icmx-data text{font-synthesis:none;text-rendering:geometricPrecision}
.icmx-dynamic-card[data-variant="f"]{border-radius:4.6%}
`;
    document.head.appendChild(style);
  }
  function layerText(layers, text, x, y, size, color, options={}) {
    if (!text) return;
    layers.push({type:'text',text:String(text),x,y,size,color,
      maxWidth:options.maxWidth || 900,align:options.align || 'start',
      family:options.family || 'AV, "Avenir Next", sans-serif',
      weight:options.weight || 700,italic:!!options.italic,spacing:options.spacing || 0,
      field:options.field||null,clipBox:options.clipBox||null,
      baseline:options.baseline||null,cls:options.cls||null,
      opacity:options.opacity==null?null:options.opacity,filter:options.filter||null,
      template:options.template||null,after:options.after||null});
  }
  // Las estrellas de rareza son un sistema independiente del símbolo de habilidad.
  // El ícono de habilidad representa energía/acción (rayo); nunca una estrella.
  function layerAbilityIcon(layers,cx,cy,opts={}) {
    layers.push({type:'ability-icon',cx,cy,radius:opts.radius||44,
      badge:opts.badge!==false,color:opts.color||'#20191d'});
  }
  // Lucide Flame v0.456.0 (ISC), identical vector in SVG and shared images.
  function layerPopIcon(layers, x, y, color) {
    layers.push({type:'pop-icon',x,y,size:34,color,path:"M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"});
  }
  function layerStar(layers, cx, cy, radius, points=5, color='#ffd21f') {
    layers.push({type:'star',cx,cy,radius,points,color});
  }
  function starPath(lay) {
    const inner=lay.radius*(lay.points===4?0.25:0.48);
    let path='';
    for(let k=0;k<lay.points*2;k++) {
      const a=-Math.PI/2+Math.PI*k/lay.points;
      const r=k%2?inner:lay.radius;
      const x=lay.cx+Math.cos(a)*r, y=lay.cy+Math.sin(a)*r;
      path+=(k?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)+' ';
    }
    return path+'Z';
  }
  function layerFooterPlate(layers,variant) {
    // Una SOLA placa vectorial continua: elimina los parches heredados de la plantilla
    // detrás del número y valor. No repinta regiones sueltas ni regenera ilustraciones.
    layers.push({type:'footer-plate',variant});
  }
  function layerFooterRule(layers,x,color) {
    layers.push({type:'footer-rule',x,color});
  }
  function layerFooterDot(layers,cx,cy,color) {
    layers.push({type:'footer-dot',cx,cy,color});
  }
  function layerImage(layers, url, x, y, options={}) {
    layers.push({type:'image',url,x,y,anchor:options.anchor||'start',
      width:options.width||0,height:options.height||0,tint:options.tint||null});
  }
  function splitRef(card) {
    const first=card.ref.trim(),second=(card.ref2||'').trim();
    if (second) return [first,second];
    if (first.length < 21) return [first,''];
    const multiply=first.indexOf(' × ');
    if (multiply !== -1 && multiply < 15) return [first.slice(0,multiply+2),first.slice(multiply+3)];
    const index=first.lastIndexOf(' ',28);
    return index>0?[first.slice(0,index),first.slice(index+1)]:[first,''];
  }
  function wrapLine(value, max) {
    const words=String(value||'').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const out=[];let line='';
    for (const word of words) {
      if (line && (line+' '+word).length>max) { out.push(line);line=word; }
      else line = line ? line+' '+word : word;
    }
    if (line) out.push(line);
    return out.slice(0,2);
  }
  function makeLayers(card, variant, options) {
    assertData(card,variant);
    const rootPath=cleanRoot(options.assetRoot||'');
    const layers=[];
    const ink=COLORS[variant];
    const pill=rootPath+'cartas/plantillas/pastilla_'+card.categoria+'.png';
    if (variant !== 'f') {
      layerImage(layers,pill,50,48);
      layerText(layers,card.nombre,84,151,60,ink,{maxWidth:455});
      layerPopIcon(layers,685,158,ink);
      layerText(layers,'TOP',779,160,29,ink,{align:'end',maxWidth:58});
      layerText(layers,popOf(options),902,155,40,ink,
        {maxWidth:112,align:'end',field:'pop',clipBox:{x:786,y:132,width:127,height:88}});
      const [r1,r2]=splitRef(card),offset=r2?28:0;
      layerImage(layers,rootPath+'cartas/plantillas/etiqueta_habilidad.png',186,884,{tint:ink,width:264,height:26});
      layerAbilityIcon(layers,125.5,929.5+offset);
      layerText(layers,r1,193,926,49.2,ink,{maxWidth:690});
      if (r2) layerText(layers,r2,193,982,49.2,ink,{maxWidth:690});
      const habilidad=wrapLine(card.linea,r2?75:49);
      habilidad.forEach((line,i)=>layerText(layers,line,86,(r2?1045:999)+i*44.6,37.2,ink,
        {maxWidth:800,family:'"Carlito", Arial, sans-serif',weight:400}));
      layerText(layers,card.frase,75,1132,29.7,ink,
        {maxWidth:620,family:'"Carlito", Arial, sans-serif',weight:400,italic:true});
      // La placa completa (fondo + contorno) se crea una sola vez en SVG.
      // Debe preceder TODOS los datos y símbolos: ninguna máscara bajo cifras.
      layerFooterPlate(layers,variant);
      layerText(layers,'Carta',75,1250,23.4,ink,{maxWidth:63,field:'collection-label'});
      layerText(layers,numLabel(card,variant,options),148,1250,23.4,ink,
        {maxWidth:206,field:'collection-number'});
      layerFooterRule(layers,336,ink);
      if(variant==='b'){
        layerFooterDot(layers,370,1261,ink);
        layerText(layers,'Común',398,1250,23.4,ink,{maxWidth:165});
      } else if(variant==='e'){
        layerStar(layers,375,1261,12,5,ink);
        layerText(layers,'Holo',408,1250,23.4,ink,{maxWidth:172});
      } else {
        [374,408].forEach(cx=>layerStar(layers,cx,1261,12,5,ink));
        layerText(layers,'Dorada',472,1250,23.4,ink,{maxWidth:145});
      }
      layerFooterRule(layers,622,ink);
      layerText(layers,'Valor '+pointsOf(variant,options),647,1250,23.4,ink,{maxWidth:204,field:'points'});
    } else {
      layerImage(layers,pill,32,30);
      layerText(layers,card.nombre,48,922,64,'#ffffff',{maxWidth:590});
      layerPopIcon(layers,685,951,'#ffffff');
      layerText(layers,'TOP',779,953,29,'#ffffff',{align:'end',maxWidth:58});
      layerText(layers,popOf(options),902,948,40,'#ffffff',
        {align:'end',maxWidth:112,field:'pop',clipBox:{x:786,y:922,width:128,height:100}});
      layerImage(layers,rootPath+'cartas/plantillas/etiqueta_habilidad.png',48,1006,{tint:'#ffffff',width:264,height:26});
      layerAbilityIcon(layers,62,1064,{radius:22,badge:false,color:'#ffd21f'});
      layerText(layers,(card.ref+' '+(card.ref2||'')).trim(),84,1050,38,'#ffd21f',{maxWidth:800});
      layerText(layers,card.frase,78,1145,30,'#191200',
        {maxWidth:800,family:'"Carlito", Arial, sans-serif',weight:400});
      layerText(layers,'Carta '+numLabel(card,variant,options),48,1262,23.4,'#ffffff',{maxWidth:270});
      [374,396,418].forEach(cx=>layerStar(layers,cx,1274,11,5));
      layerText(layers,'Arte Especial',552,1262,23.4,'#ffffff',{align:'middle',maxWidth:205});
      layerText(layers,'Valor '+pointsOf(variant,options),912,1262,23.4,'#ffffff',
        {align:'end',maxWidth:230,field:'points'});
    }
    return layers;
  }
  function resizeText(t,lay) {
    if (!t.getComputedTextLength) return;
    let size=lay.size;
    while (t.getComputedTextLength()>lay.maxWidth && size>lay.size*.55) {
      size-=.5;t.setAttribute('font-size',size);
    }
  }
  function renderSvg(layers) {
    const svg=el('svg',{viewBox:'0 0 960 1340',class:'icmx-data',
      preserveAspectRatio:'xMidYMid meet','aria-hidden':'true'});
    for (const lay of layers) {
      if(lay.type==='footer-plate'){
        // Fondo homogéneo creado desde cero, no a partir de pixeles con parches
        // de la antigua tipografía. El trazo cierra el perímetro completo.
        const stops={
          b:[['0%','#EABB1E'],['60%','#E9B91D'],['100%','#E7B51E']],
          e:[['0%','#FFD6D4'],['24%','#E7D9FA'],['48%','#FFE0DA'],['76%','#C8ECDD'],['100%','#E5F8AD']],
          r:[['0%','#F5DF9D'],['38%','#EBD087'],['70%','#D6AB4D'],['100%','#EDCF7D']]
        }[lay.variant];
        const id='icmx-footer-gradient-'+(++maskSequence);
        const defs=el('defs');
        const grad=el('linearGradient',{id,x1:'0%',y1:'0%',x2:'100%',y2:'0%'});
        stops.forEach(([offset,color])=>grad.appendChild(el('stop',{offset,'stop-color':color})));
        defs.appendChild(grad);svg.appendChild(defs);
        svg.appendChild(el('rect',{x:49,y:1233,width:862,height:59,rx:13,
          fill:'url(#'+id+')',stroke:'#22180F','stroke-width':4,
          'data-icmx-footer-plate':'true'}));
      } else if (lay.type==='footer-rule'){
        svg.appendChild(el('line',{x1:lay.x,x2:lay.x,y1:1245,y2:1280,
          stroke:lay.color,'stroke-width':3,'data-icmx-footer-rule':'true'}));
      } else if(lay.type==='footer-dot'){
        svg.appendChild(el('circle',{cx:lay.cx,cy:lay.cy,r:5,fill:lay.color,
          'data-icmx-footer-dot':'true'}));
      } else if (lay.type==='ability-icon') {
        // Un rayo coherente en todas las rarezas, separado de las estrellas.
        if(lay.badge)svg.appendChild(el('circle',{cx:lay.cx,cy:lay.cy,r:lay.radius,
          fill:'#f8f2eb',stroke:'#20191d','stroke-width':5}));
        svg.appendChild(el('path',{
          d:'M -2 -27 L -19 2 H -4 L -12 27 L 22 -8 H 5 L 14 -27 Z',
          fill:lay.color,stroke:lay.color,'stroke-linejoin':'round',
          transform:'translate('+lay.cx+' '+lay.cy+') scale('+(lay.radius/44)+')',
          'data-icmx-ability-icon':'zap'
        }));
      } else if (lay.type==='pop-icon') {
        svg.appendChild(el('path',{d:lay.path,fill:'none',stroke:lay.color,'stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round',transform:'translate('+lay.x+' '+lay.y+') scale('+(lay.size/24)+')','data-icmx-pop-icon':'flame'}));
      } else if (lay.type==='star') {
        svg.appendChild(el('path',{d:starPath(lay),fill:lay.color,'data-icmx-star':lay.points,
          'aria-hidden':'true'}));
      } else if (lay.type.startsWith('cc-')) {
        renderCollectionLayer(svg,lay);
      } else if (lay.type==='image') {
        if(lay.tint) {
          // Archivos etiqueta_*.png son máscaras de luminancia (gris), NO PNG transparentes.
          // Rasterizar directamente el archivo añadiría un bloque negro al marco.
          const id='icmx-card-mask-'+(++maskSequence),w=lay.width,h=lay.height;
          const mask=el('mask',{id,x:lay.x,y:lay.y,width:w,height:h,
            maskUnits:'userSpaceOnUse',maskContentUnits:'userSpaceOnUse','mask-type':'luminance'});
          mask.style.maskType='luminance';
          mask.appendChild(el('image',{href:lay.url,x:lay.x,y:lay.y,width:w,height:h}));
          const rect=el('rect',{x:lay.x,y:lay.y,width:w,height:h,fill:lay.tint,
            mask:'url(#'+id+')'});
          svg.appendChild(mask);svg.appendChild(rect);
        } else {
          const im=el('image',{href:lay.url,x:lay.x,y:lay.y,width:lay.width||1,height:lay.height||1});
          svg.appendChild(im);
          const probe=new Image();
          probe.onload=()=>{
            const w=lay.width||probe.naturalWidth,h=lay.height||probe.naturalHeight;
            if(lay.anchor==='center') {
              im.setAttribute('x',lay.x-w/2);
              im.setAttribute('y',lay.y-h/2);
            }
            im.setAttribute('width',w);im.setAttribute('height',h);
          };
          probe.src=lay.url;
        }
      } else {
        const tx=el('text',{x:lay.x,y:lay.y,'font-size':lay.size,'font-family':lay.family,
          'font-weight':lay.weight,'dominant-baseline':'hanging',
          'text-anchor':lay.align,'font-style':lay.italic?'italic':'normal',
          'letter-spacing':lay.spacing,fill:lay.color},lay.text);
        if(lay.field)tx.setAttribute('data-icmx-field',lay.field);
        if(lay.color==null)tx.removeAttribute('fill');
        if(lay.baseline)tx.setAttribute('dominant-baseline',lay.baseline);
        if(lay.after){tx.setAttribute('data-cc-after',lay.after.field);tx.setAttribute('data-cc-gap',lay.after.gap);}
        if(lay.cls)tx.setAttribute('class',lay.cls);
        if(lay.opacity!=null)tx.setAttribute('fill-opacity',lay.opacity);
        if(lay.filter)tx.setAttribute('filter','url(#'+(svg.dataset.ccUid?svg.dataset.ccUid+'-':'')+lay.filter+')');
        if(lay.clipBox) {
          const id='icmx-pop-clip-'+(++maskSequence),b=lay.clipBox;
          const clip=el('clipPath',{id,clipPathUnits:'userSpaceOnUse'});
          clip.appendChild(el('rect',{x:b.x,y:b.y,width:b.width,height:b.height}));
          svg.appendChild(clip);
          tx.setAttribute('clip-path','url(#'+id+')');
        }
        svg.appendChild(tx);
        Promise.resolve(document.fonts && document.fonts.ready).then(()=>resizeText(tx,lay));
      }
    }
    if(layers.some(l=>l.template==='coleccion'))layoutCollection(svg);
    return svg;
  }
  // Render data independently: loading a shell never creates a second IMG.
  function renderData(card,variant,options={}) {
    return renderSvg(makeLayers(card,variant,options));
  }
  function updateValues(svg,variant,options={}) {
    if(svg&&svg.getAttribute&&svg.getAttribute('data-icmx-template')==='coleccion'){
      const tx=svg.querySelector('[data-icmx-field="points"]'),value=String(pointsOf(variant,options));
      if(tx&&tx.textContent!==value){tx.textContent=value;layoutCollection(svg);}
      return;
    }
    const values={pop:popOf(options),points:'Valor '+pointsOf(variant,options)};
    const layouts={pop:{size:40,maxWidth:112},
      points:{size:23.4,maxWidth:variant==='f'?230:204}};
    for(const [field,value] of Object.entries(values)){
      const tx=svg.querySelector('[data-icmx-field="'+field+'"]');
      if(!tx||tx.textContent===value)continue;
      tx.textContent=value;tx.setAttribute('font-size',layouts[field].size);
      Promise.resolve(document.fonts&&document.fonts.ready).then(()=>resizeText(tx,layouts[field]));
    }
  }
  function create(card,variant='b',options={}) {
    css();
    assertData(card,variant);
    const rootPath=cleanRoot(options.assetRoot||'');
    const shellDir=options.quality==='thumb'?'cs':'cs2';
    const node=document.createElement('figure');
    node.className='icmx-dynamic-card';
    node.dataset.cardId=card.id;
    node.dataset.variant=variant;
    node.setAttribute('role','img');
    node.setAttribute('aria-label',card.nombre+' · '+NAMES[variant]);
    const image=document.createElement('img');
    image.className='icmx-shell';
    image.alt='';
    image.decoding='async';
    image.src=rootPath+shellDir+'/'+shellKey(card,variant)+'.webp';
    image.onerror=()=>{node.dataset.error='missing-shell';};
    node.appendChild(image);
    node.appendChild(renderData(card,variant,options));
    return node;
  }
  /* ───────── CARTAS DE COLECCIÓN · plantilla hoodie-v4 ─────────
   * Referencia aprobada: Hyrule Hoodie V4 (30 nov 2026). Coordenadas en el espacio 960×1340
   * (= 2× la maqueta de 480×670). Ilustración, plantilla, efectos y datos van separados:
   *   ilustración → <img> (WebP limpio, sin texto)   plantilla/materiales → content/collection-card.css
   *   efectos y movimiento → content/collection-card-fx.js   datos → esta capa SVG.
   * Sin POP ni GOTY. Valores por rareza = DEFAULT_POINTS. Especificación: cartas/colecciones/SISTEMA.md
   */
  const CC = Object.freeze({
    template:'hoodie-v4',
    family:'AV, "Avenir Next", sans-serif',
    pill:{x:48,y:52,h:48,padX:22,size:21,weight:700,spacing:1.89,base:78,ring:3,
      fill:'#fbf8ef',ink:'#16131c',especial:{x:44,y:44,base:70}},
    tab:{x:544,y:24,w:392,h:84,coinX:618.06,coinY:46,coin:42,textX:675.06,base:76,size:26,spacing:.91,
      path:'M0 84 C 32 84 44 76 54 58 L 70 26 C 80 8 90 0 112 0 L 364 0 Q 392 0 392 28 L 392 84 Z',
      especial:{x:560,y:0,w:400,h:92,coinX:642.06,coinY:26,textX:699.06,base:56,
        path:'M0 92 C 32 92 44 84 54 66 L 72 28 C 82 8 92 0 116 0 L 400 0 L 400 92 Z'}},
    info:{x:64,right:896},
    etiqueta:{base:1030,size:20,weight:600,spacing:4,opacity:.77,leaderGap:20,leaderY:1018,leaderH:12},
    nombre:{base:1102,size:66,weight:700,spacing:-.99,maxWidth:832},
    historia:{base:1150,size:20,weight:600,spacing:4},
    capitulo:{base:1192,size:32,weight:700,spacing:.16,gap:12},
    regla:{y:1241,h:2,opacity:.18},
    pie:{base:1282,size:23,weight:600,spacing:.69,opacity:.79,center:480,starR:10.8,starStep:25.6,
      starCy:1273.8,dotR:4.7,dotCy:1275.2,markGap:14.8,valueGap:8}
  });
  const CC_CATEGORIES=/^(GAMER|ANIME|PELÍCULAS|CARICATURAS|OTROS)$/;
  const CC_FORBIDDEN=['pop','goty','likes','top'];
  function upper(t){return String(t||'').toLocaleUpperCase('es-MX')}
  function assertCollection(card,variant){
    if(!card||!/^[a-z0-9]{1,40}$/.test(String(card.id||'')))throw Error('ID de diseño inválido');
    if(!/^[a-z0-9][a-z0-9-]{0,39}$/.test(String(card.coleccion||'')))throw Error('ID de colección inválido');
    if(!Object.prototype.hasOwnProperty.call(VARIANTS,variant))throw Error('Rareza inválida');
    for(const key of ['nombre','coleccionNombre','etiqueta','historia','arte','encuadre']){
      if(typeof card[key]!=='string'||!card[key].trim())throw Error('Falta el dato: '+key);
    }
    if(!CC_CATEGORIES.test(card.categoria))throw Error('Categoría inválida');
    if(variant==='b'){if(typeof card.subtitulo!=='string')throw Error('Común lleva subtítulo');}
    else if(!/^\d{2}$/.test(String(card.capitulo||''))||typeof card.titulo!=='string')
      throw Error('Holo, Dorada y Especial llevan capítulo y título');
    for(const key of CC_FORBIDDEN)if(card[key]!=null)throw Error('Las cartas de colección no llevan '+key.toUpperCase());
    if(/(^|\/)\.\.(\/|$)|^[a-z]+:|^\//i.test(card.arte))throw Error('Ruta de arte inválida');
  }
  function ccText(layers,text,x,base,spec,options={}){
    layerText(layers,text,x,base,spec.size,options.color===undefined?'#ffffff':options.color,{
      family:CC.family,weight:spec.weight,spacing:spec.spacing,baseline:'alphabetic',
      maxWidth:options.maxWidth||(CC.info.right-x),align:options.align||'start',field:options.field||null,
      cls:options.cls||null,opacity:options.opacity==null?null:options.opacity,filter:options.filter||null,
      template:'coleccion',after:options.after||null});
  }
  function makeCollectionLayers(card,variant,options={}){
    assertCollection(card,variant);
    const root=cleanRoot(options.assetRoot||'');
    const esp=variant==='f';
    const layers=[{type:'cc-defs',template:'coleccion',variant}];
    const pill=esp?{...CC.pill,...CC.pill.especial}:CC.pill;
    layers.push({type:'cc-pill',x:pill.x,y:pill.y,base:pill.base,text:upper(card.categoria),template:'coleccion'});
    const tab=esp?{...CC.tab,...CC.tab.especial}:CC.tab;
    layers.push({type:'cc-tab',...tab,coinUrl:root+'cartas/colecciones/plantilla/moneda.png',template:'coleccion'});
    const shadow=variant==='e'?'cc-sombra-holo':null;
    const I=CC.info.x;
    ccText(layers,upper(card.coleccionNombre),I,CC.etiqueta.base,CC.etiqueta,{field:'cc-coleccion',opacity:CC.etiqueta.opacity,filter:shadow});
    layers.push({type:'cc-leader',after:'cc-coleccion',gap:CC.etiqueta.leaderGap,y:CC.etiqueta.leaderY,
      h:CC.etiqueta.leaderH,x2:CC.info.right,url:root+'cartas/colecciones/plantilla/chevron.svg',template:'coleccion'});
    ccText(layers,card.nombre,I,CC.nombre.base,CC.nombre,{field:'cc-nombre',maxWidth:CC.nombre.maxWidth,filter:'cc-sombra-nombre'});
    if(variant==='b'){
      ccText(layers,upper(card.subtitulo),I,CC.historia.base,CC.historia,{field:'cc-subtitulo',color:null,cls:'icmx-cc-acento',filter:shadow});
    } else {
      ccText(layers,upper(card.historia),I,CC.historia.base,CC.historia,{field:'cc-historia',color:null,cls:'icmx-cc-acento',filter:shadow});
      ccText(layers,card.capitulo,I,CC.capitulo.base,CC.capitulo,{field:'cc-capitulo-num',color:null,cls:'icmx-cc-acento',filter:shadow});
      ccText(layers,card.titulo,I,CC.capitulo.base,CC.capitulo,{field:'cc-capitulo',filter:shadow,
        after:{field:'cc-capitulo-num',gap:CC.capitulo.gap}});
    }
    layers.push({type:'cc-rule',x1:I,x2:CC.info.right,y:CC.regla.y,h:CC.regla.h,opacity:CC.regla.opacity,template:'coleccion'});
    const P=CC.pie;
    const numero=String(card.numero||'').trim();
    ccText(layers,card.etiqueta+(numero?' '+numero:''),I,P.base,P,{field:'collection-number',opacity:P.opacity,filter:shadow});
    const stars={b:0,e:1,r:2,f:3}[variant];
    layers.push({type:'cc-mark',stars,variant,template:'coleccion'});
    ccText(layers,NAMES[variant],P.center,P.base,P,{field:'cc-rareza',filter:shadow});
    ccText(layers,'Valor',CC.info.right,P.base,P,{field:'points-label',align:'end',opacity:P.opacity,filter:shadow});
    ccText(layers,String(pointsOf(variant,options)),CC.info.right,P.base,{...P,weight:700},{field:'points',align:'end',filter:shadow});
    return layers;
  }
  function renderCollectionLayer(svg,lay){
    if(lay.type==='cc-defs'){
      svg.setAttribute('data-icmx-template','coleccion');
      const defs=el('defs');
      const f1=el('filter',{id:'cc-sombra-nombre',x:'-10%',y:'-40%',width:'120%',height:'190%'});
      f1.appendChild(el('feDropShadow',{dx:0,dy:4,stdDeviation:14,'flood-color':'#000','flood-opacity':.67}));
      const f2=el('filter',{id:'cc-sombra-holo',x:'-10%',y:'-60%',width:'120%',height:'220%'});
      f2.appendChild(el('feDropShadow',{dx:0,dy:2,stdDeviation:10,'flood-color':'#000','flood-opacity':.8}));
      const f3=el('filter',{id:'cc-sombra-pieza',x:'-20%',y:'-40%',width:'150%',height:'200%'});
      f3.appendChild(el('feDropShadow',{dx:0,dy:8,stdDeviation:8,'flood-color':'#000','flood-opacity':.6}));
      const f4=el('filter',{id:'cc-sombra-pestana',x:'-20%',y:'-30%',width:'140%',height:'180%'});
      f4.appendChild(el('feDropShadow',{dx:-8,dy:12,stdDeviation:8,'flood-color':'#000','flood-opacity':.6}));
      const g=el('linearGradient',{id:'cc-pestana',x1:0,y1:0,x2:0,y2:1});
      g.appendChild(el('stop',{offset:0,'stop-color':'#1c1a22'}));g.appendChild(el('stop',{offset:1,'stop-color':'#121117'}));
      [f1,f2,f3,f4,g].forEach(n=>defs.appendChild(n));svg.appendChild(defs);
      // Los ID de filtros se repiten entre cartas: se vuelven únicos por SVG.
      const uid='cc'+(++maskSequence);svg.dataset.ccUid=uid;
      for(const n of defs.children){n.id=uid+'-'+n.id;}
      return;
    }
    const uid=svg.dataset.ccUid||'';
    const ref=id=>'url(#'+uid+'-'+id+')';
    if(lay.type==='cc-pill'){
      const P=CC.pill,g=el('g',{'data-icmx-cc':'pill',filter:ref('cc-sombra-pieza')});
      g.appendChild(el('rect',{x:lay.x-P.ring,y:lay.y-P.ring,width:100,height:P.h+P.ring*2,rx:(P.h+P.ring*2)/2,fill:P.ink,'data-cc-ring':''}));
      g.appendChild(el('rect',{x:lay.x,y:lay.y,width:100-P.ring*2,height:P.h,rx:P.h/2,fill:P.fill,'data-cc-body':''}));
      const t=el('text',{x:lay.x+P.padX,y:lay.base,'font-family':CC.family,'font-size':P.size,'font-weight':P.weight,
        'letter-spacing':P.spacing,fill:P.ink,'data-icmx-field':'cc-categoria'},lay.text);
      g.appendChild(t);svg.appendChild(g);return;
    }
    if(lay.type==='cc-tab'){
      const T=CC.tab,g=el('g',{'data-icmx-cc':'tab',filter:ref('cc-sombra-pestana')});
      g.appendChild(el('path',{d:lay.path,transform:'translate('+lay.x+' '+lay.y+')',fill:ref('cc-pestana')}));
      g.appendChild(el('image',{href:lay.coinUrl,x:lay.coinX,y:lay.coinY,width:T.coin,height:T.coin}));
      g.appendChild(el('text',{x:lay.textX,y:lay.base,'font-family':CC.family,'font-size':T.size,'font-weight':700,
        'letter-spacing':T.spacing,fill:'#ffffff'},'INSERT COIN MX'));
      svg.appendChild(g);return;
    }
    if(lay.type==='cc-leader'){
      const id=uid+'-chev';
      const pat=el('pattern',{id,patternUnits:'userSpaceOnUse',x:0,y:lay.y,width:20,height:lay.h});
      pat.appendChild(el('image',{href:lay.url,x:0,y:0,width:20,height:lay.h}));
      (svg.querySelector('defs')||svg).appendChild(pat);
      svg.appendChild(el('rect',{x:0,y:lay.y,width:0,height:lay.h,fill:'url(#'+id+')',opacity:.5,
        'data-cc-after':lay.after,'data-cc-gap':lay.gap,'data-cc-x2':lay.x2,'data-icmx-cc':'leader'}));
      return;
    }
    if(lay.type==='cc-rule'){
      svg.appendChild(el('rect',{x:lay.x1,y:lay.y,width:lay.x2-lay.x1,height:lay.h,fill:'#ffffff',
        'fill-opacity':lay.opacity,'data-icmx-cc':'rule'}));return;
    }
    if(lay.type==='cc-mark'){
      const P=CC.pie,g=el('g',{'data-icmx-cc':'mark','data-stars':lay.stars,class:'icmx-cc-acento'});
      if(!lay.stars)g.appendChild(el('circle',{cx:P.dotR+1,cy:P.dotCy,r:P.dotR}));
      for(let i=0;i<lay.stars;i++)g.appendChild(el('path',{d:starPath({cx:P.starR+i*P.starStep,cy:P.starCy,radius:P.starR,points:5})}));
      svg.appendChild(g);
    }
  }
  // Maquetación que depende del ancho real del texto (fuentes cargadas): pastilla, guía, capítulo,
  // grupo de rareza centrado y «Valor N» alineado a la derecha. Se recalcula al cambiar un valor.
  function layoutCollection(svg){
    const run=()=>{
      const width=t=>t&&t.getComputedTextLength?t.getComputedTextLength():0;
      const field=f=>svg.querySelector('[data-icmx-field="'+f+'"]');
      svg.querySelectorAll('text[data-icmx-field]').forEach(t=>{
        const max=+t.dataset.ccMax||0;if(!max)return;
        let size=+t.getAttribute('font-size');const min=size*.55;
        while(width(t)>max&&size>min){size-=.5;t.setAttribute('font-size',size);}
      });
      const pill=svg.querySelector('[data-icmx-cc="pill"]');
      if(pill){
        const P=CC.pill,w=width(pill.querySelector('text'))+P.padX*2;
        pill.querySelector('[data-cc-body]').setAttribute('width',w);
        pill.querySelector('[data-cc-ring]').setAttribute('width',w+P.ring*2);
      }
      svg.querySelectorAll('[data-cc-after]').forEach(n=>{
        const ref=field(n.dataset.ccAfter);if(!ref)return;
        const x=+ref.getAttribute('x')+width(ref)+(+n.dataset.ccGap);
        if(n.tagName==='rect'){n.setAttribute('x',x);n.setAttribute('width',Math.max(0,(+n.dataset.ccX2)-x));
          const pat=svg.getElementById(svg.dataset.ccUid+'-chev');if(pat)pat.setAttribute('x',x);}
        else n.setAttribute('x',x);
      });
      const P=CC.pie,mark=svg.querySelector('[data-icmx-cc="mark"]'),name=field('cc-rareza');
      if(mark&&name){
        const n=+mark.dataset.stars,mw=n?P.starR*2+(n-1)*P.starStep:P.dotR*2;
        const total=mw+P.markGap+width(name),x0=P.center-total/2;
        mark.setAttribute('transform','translate('+x0.toFixed(2)+' 0)');
        name.setAttribute('x',(x0+mw+P.markGap).toFixed(2));
      }
      const value=field('points'),label=field('points-label');
      if(value&&label)label.setAttribute('x',(CC.info.right-width(value)-P.valueGap).toFixed(2));
    };
    const ready=typeof document!=='undefined'&&document.fonts?document.fonts.ready:Promise.resolve();
    Promise.resolve(ready).then(()=>requestAnimationFrame(run));
    if(svg.isConnected)run();
  }
  function createCollection(card,variant='b',options={}){
    css();
    assertCollection(card,variant);
    const rootPath=cleanRoot(options.assetRoot||'');
    const node=document.createElement('figure');
    node.className='icmx-dynamic-card icmx-cc';
    node.dataset.template=CC.template;
    node.dataset.collection=card.coleccion;
    node.dataset.cardId=card.id;
    node.dataset.variant=variant;
    node.setAttribute('role','img');
    node.setAttribute('aria-label',card.nombre+' · '+NAMES[variant]+' · '+card.coleccionNombre);
    const part=(cls,parent=node)=>{const d=document.createElement('div');d.className=cls;parent.appendChild(d);return d;};
    part('icmx-cc-marco');
    const win=part('icmx-cc-ventana');
    const art=document.createElement('img');
    art.className='icmx-cc-arte';art.alt='';art.decoding='async';art.draggable=false;
    art.style.objectPosition=card.encuadre;
    art.src=rootPath+card.arte;
    art.onerror=()=>{node.dataset.error='missing-art';};
    win.appendChild(art);part('icmx-cc-techo',win);part('icmx-cc-velo',win);
    part('icmx-cc-fx');part('icmx-cc-fx2');part('icmx-cc-fx3');
    const svg=renderSvg(makeCollectionLayers(card,variant,options));
    node.appendChild(svg);
    part('icmx-cc-efectos');
    part('icmx-cc-brillo');
    // El texto que se achica (nombre largo) usa el ancho máximo de su capa.
    svg.querySelectorAll('text[data-icmx-field="cc-nombre"]').forEach(t=>t.dataset.ccMax=CC.nombre.maxWidth);
    const fx=root.ICMX_COLLECTION_FX;
    if(fx&&options.effects!==false)fx.decorate(node,variant);
    art.addEventListener('load',()=>layoutCollection(svg),{once:true});
    requestAnimationFrame(()=>layoutCollection(svg));
    return node;
  }

  root.ICMX_COLLECTION_RENDERER=Object.freeze({
    create,renderData,updateValues,makeLayers,assertData,shellKey,numLabel,pointsOf,VARIANTS,
    createCollection,makeCollectionLayers,assertCollection,layoutCollection,COLLECTION_GEOMETRY:CC
  });
})(typeof window!=='undefined'?window:globalThis);
