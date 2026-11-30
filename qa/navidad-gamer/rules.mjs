// Staged rules only; no integration or production activation.
export function active(event,now=Date.now()) {
 return event.enabled===true && now>=Date.parse(event.startsAt) && now<Date.parse(event.endsAt);
}
export function eventKeys(event){return event.designs.flatMap(d=>Object.keys(d.assets).map(v=>d.id+'_'+v)).concat(event.existingDesign.verifiedVariants.map(v=>event.existingDesign.id+'_'+v));}
export function eventProgress(event,owned){const keys=eventKeys(event);return {owned:keys.filter(k=>Number(owned?.[k])>0).length,total:keys.length};}
export function eventVisible(event,owned,now=Date.now()){return active(event,now)||eventProgress(event,owned).owned>0;}
export function chooseEventCard(event,variant,regularCard,random=Math.random,now=Date.now()){
 if(!active(event,now)||!Number.isFinite(event.packShare)||event.packShare<0||event.packShare>1||random()>=event.packShare)return regularCard;
 const choices=eventKeys(event).filter(k=>k.endsWith('_'+variant));
 return choices.length?choices[Math.floor(random()*choices.length)]:regularCard;
}
