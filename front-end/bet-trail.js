function pose(slot){
  const box=slot.getBoundingClientRect();
  return {center:box.left+box.width/2,height:box.height,opacity:Number(getComputedStyle(slot).opacity)};
}

export function renderBetTrail(trail,amounts,direction){
  const slots=[...trail.children];
  if(slots.every((slot,index)=>slot.textContent===amounts[index]))return;
  const animate=direction&&trail.clientWidth&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const old=animate?new Map(slots.filter(slot=>slot.textContent).map(slot=>[slot.textContent,pose(slot)])):null;
  slots.forEach((slot,index)=>{
    slot.getAnimations().forEach(animation=>animation.cancel());
    slot.textContent=amounts[index];
  });
  if(!old)return;
  for(const slot of slots){
    if(!slot.textContent)continue;
    const target=pose(slot),previous=old.get(slot.textContent);
    const shift=previous?previous.center-target.center:Math.sign(direction)*target.height*1.6;
    const size=previous&&target.height?previous.height/target.height:.85;
    slot.animate([
      {transform:'translateX('+shift+'px) scale('+size+')',opacity:previous?.opacity??0},
      {transform:'none',opacity:target.opacity}
    ],{duration:250,easing:'cubic-bezier(.22,.75,.25,1)'});
  }
}
