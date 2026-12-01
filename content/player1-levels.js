/* PLAYER 1 — configuration and pure progression rules. Staged only: no pack issuance, persistence or production changes. Inputs use canonical id_variant keys. */
(function(root){
  'use strict';
  const api=(function createPlayer1Levels(){
  const levels=Object.freeze([
    Object.freeze({id:"player1-01",number:1,name:"Colección Original",designs:Object.freeze(["abuket","arcade","asteroids","aku","collector","continue","controls","gameover","gamepop","gatosamurai","bitwars","humangamer","hyrule","ochentas","kame","mainstream","mapa","n64","nerv","samus","blooper","snes","sonic","sv001","x"])}),
    Object.freeze({id:"player1-02",number:2,name:"Colección Original",designs:Object.freeze(["blowme","fatman","challenger","chocarreros","zodiac","futbolito","virtual","triforce","hipstermario","poketaco","levelup","linkfloyd","mrkarate","neo","nowloading","omkami","oneplayer","pikaball","pizzcipher","polystation","robogodin","thankyou","tokyo3","wirimask","zero"])}),
    Object.freeze({id:"player1-03",number:3,name:"Colección Original",designs:Object.freeze(["1up","arcade2","artemis","babyonboard","booit","bort","captor","carton","choochoo","chorriuken","continuara","deathlove","enjoy","evilexes","fatality","fck","fotonicos","friendzone","friezainfinito","god","gokuvolution","jaws","jokers","kaiji","karma"])}),
    Object.freeze({id:"player1-04",number:4,name:"Colección Original",designs:Object.freeze(["killbills","king","konamicode","links","loveyourbits","luna","oldschool","oogie","patchman","piccolovolution","portatiles","queenpower","rastreador","sailors","shadaloo","shenzalcoatl","skellington","tetris2","theworldwarrior","toto","universe","versus","vidaextra","yinyang"])})
  ]);
  const variants=Object.freeze(["b","e","r","f"]);
  const availableVariants=Object.freeze({"1up":["b","e","f","r"],"arcade2":["b","e","f","r"],"artemis":["b","e","f","r"],"babyonboard":["b","e","f","r"],"booit":["b","e","f","r"],"bort":["b","e","f","r"],"captor":["b","e","f","r"],"carton":["b","e","f","r"],"choochoo":["b","e","r"],"chorriuken":["b","e","f","r"],"continuara":["b","e","r"],"deathlove":["b","e","r"],"enjoy":["b","e","f","r"],"evilexes":["b","e","f","r"],"fatality":["b","e","f","r"],"fck":["b","e","f","r"],"fotonicos":["b","e","r"],"friendzone":["b","e","f","r"],"friezainfinito":["b","e","f","r"],"god":["b","e","r"],"gokuvolution":["b","e","f","r"],"jaws":["b","e","r"],"jokers":["b","e","r"],"kaiji":["b","e","r"],"karma":["b","e","f","r"],"killbills":["b","e","r"],"king":["b","e","r"],"konamicode":["b","e","r"],"links":["b","e","r"],"loveyourbits":["b","e","r"],"luna":["b","e","f","r"],"oldschool":["b","e","f","r"],"oogie":["b","e","r"],"patchman":["b","e","r"],"piccolovolution":["b","e","r"],"portatiles":["b","e","r"],"queenpower":["b","e","r"],"rastreador":["b","e","r"],"sailors":["b","e","f","r"],"shadaloo":["b","e","f","r"],"shenzalcoatl":["b","e","f","r"],"skellington":["b","e","r"],"tetris2":["b","e","r"],"theworldwarrior":["b","e","f","r"],"toto":["b","e","r"],"universe":["b","e","f","r"],"versus":["b","e","f","r"],"vidaextra":["b","e","f","r"],"yinyang":["b","e","f","r"]});
  const variantsOf=id=>availableVariants[id]||variants;
  // Existing owners retain discovery credit for the replaced slot; no inventory mutation.
  const legacySlot=Object.freeze({"ochentas":"invader","blooper":"sensei","fatman":"bustfiction","zodiac":"docecasas","triforce":"gunsncontrols","poketaco":"keepcalm","aku":"caritele","bitwars":"guardianes","virtual":"gojira"});
  const membership=new Map(levels.flatMap(l=>l.designs.map(id=>[id,l.id])));
  const releaseNumbers=new Map(levels.flatMap(l=>l.designs).map((id,i)=>[id,i+1]));
  const numberOf=id=>releaseNumbers.get(id)||null;
  const has=(owned,key)=>Number(owned?.[key])>0;
  function progress(owned){
    let unlocked=true;
    return levels.map(level=>{
      const discovered=level.designs.filter(id=>variants.some(v=>has(owned,id+"_"+v)||(legacySlot[id]&&has(owned,legacySlot[id]+"_"+v)))).length;
      const collected=level.designs.reduce((sum,id)=>sum+variantsOf(id).filter(v=>has(owned,id+"_"+v)).length,0);
      const variantTotal=level.designs.reduce((sum,id)=>sum+variantsOf(id).length,0);
      const unlockedNow=unlocked;
      unlocked=unlockedNow&&discovered===level.designs.length;
      return {...level,unlocked:unlockedNow,discovered,designTotal:level.designs.length,collected,variantTotal,complete:discovered===level.designs.length,allVariants:collected===variantTotal};
    });
  }
  function eligibleDesigns(owned,levelId){
    const allowed=progress(owned).filter(l=>l.unlocked&&(!levelId||levelId===l.id));
    return allowed.flatMap(l=>l.designs);
  }
  // One growing original collection. Internal milestones only control eligibility.
  function collectionProgress(owned){
    const stages=progress(owned),active=stages.filter(l=>l.unlocked);
    const sum=k=>active.reduce((n,l)=>n+l[k],0);
    const designs=active.flatMap(l=>l.designs);
    return {designs,discovered:sum('discovered'),designTotal:designs.length,collected:sum('collected'),variantTotal:sum('variantTotal'),hasExpansion:active.length<stages.length};
  }
  function visibleDesigns(owned){
    const visible=new Set(eligibleDesigns(owned));
    // Never remove legacy cards; callers supply canonical card keys from the existing album.
    for(const key of Object.keys(owned||{})){
      const match=/^([a-z0-9]+)_[berf]$/.exec(key);
      if(match&&has(owned,key))visible.add(match[1]);
    }
    return [...visible];
  }
  function validateCatalog(cards){
    const errors=[],seen=new Set();
    for(const level of levels){
      if(level.designs.length<1||level.designs.length>25||(level!==levels.at(-1)&&level.designs.length!==25))errors.push(level.id+": invalid stage size");
      for(const id of level.designs){
        if(seen.has(id))errors.push("duplicate design: "+id);
        seen.add(id);
        for(const v of variantsOf(id)){
          const card=cards.find(c=>c.k===id+"_"+v);
          if(!card||!card.img||card.bx)errors.push("missing eligible variant: "+id+"_"+v);
        }
      }
    }
    return errors;
  }
  return Object.freeze({levels,variants,progress,collectionProgress,eligibleDesigns,visibleDesigns,validateCatalog,numberOf,levelOf:id=>membership.get(id)||null});
})();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ICMX_PLAYER1_LEVELS=api;
})(typeof globalThis!=='undefined'?globalThis:this);
