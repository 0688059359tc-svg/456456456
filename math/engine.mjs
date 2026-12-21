import config from './config.json' with {type:'json'};
export {config};
export function random(seed) {
  return n => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ seed >>> 15, seed | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n);
  };
}
const strips = {};
for (const [mode, weights] of Object.entries(config.strips)) {
  strips[mode] = Array.from({length:5}, (_,i) => {
    const pick=random(731+i), strip=Object.entries(weights).flatMap(([s,n])=>Array(n).fill(s));
    for(let end=strip.length-1;end>0;end--){const j=pick(end+1); [strip[end],strip[j]]=[strip[j],strip[end]];}
    return strip;
  });
}
export function board(pick, free=false) {
  const grid=strips[free?'bonus':'base'].map(strip=>{
    const n=pick(strip.length);
    return [0,1,2].map(i=>strip[(n+i)%strip.length]);
  });
  if(free) grid[pick(5)][0]='curtain';
  return grid;
}
export function evaluate(raw,pick,rule=config.combine) {
  const curtains=[], curtainByColumn=[], wins=[];
  let scatters=0;
  raw.forEach((col,c)=>{
    scatters+=col.filter(s=>s==='scatter').length;
    const row=col.indexOf('curtain');
    if(row<0)return;
    const mult=config.multipliers[pick(config.multipliers.length)];
    const curtain={c,row,mult};
    curtains.push(curtain);
    curtainByColumn[c]=curtain;
  });
  config.lines.forEach((rows,line)=>{
    let best;
    for(const [symbol,pay] of Object.entries(config.pay)){
      let count=0;
      while(count<raw.length){
        const row=rows[count], curtain=curtainByColumn[count];
        if(raw[count][row]!==symbol && !(curtain && row>=curtain.row))break;
        count++;
      }
      if(count<3)continue;
      const used=curtains.filter(({c,row})=>c<count && rows[c]>=row).map(x=>x.mult);
      const multiplier=!used.length?1:rule==='max'?Math.max(...used):rule==='sum'?used.reduce((a,b)=>a+b):used.reduce((a,b)=>a*b);
      const amount=pay[count-3]*multiplier;
      if(!best || amount>best.amount)best={line,symbol,count,multiplier,amount};
    }
    if(best)wins.push(best);
  });
  return {raw,curtains,scatters,wins,amount:wins.reduce((a,w)=>a+w.amount,0)};
}
export function buildRound(id,pick,mode='base',initial) {
  const events=[];
  const emit=(type,fields={})=>events.push({index:events.length,type,...fields});
  let total=0, left=0, bonus=mode==='base'?null:mode;
  function start(){left=config.free[bonus];emit('BONUS_START',{bonus,left});}
  if(bonus)start();
  do {
    const free=left>0;
    if(free)emit('FREE_SPIN_START',{left:left--});
    const spin=evaluate(initial??board(pick,free),pick);
    initial=null;
    emit('BOARD_REVEAL',{raw:spin.raw});
    for(const curtain of spin.curtains){
      emit('CURTAIN_TRIGGER',{c:curtain.c,row:curtain.row});
      emit('CURTAIN_EXPAND',curtain);
      emit('MULTIPLIER_REVEAL',curtain);
    }
    for(const win of spin.wins)emit('LINE_WIN',win);
    const paid=Math.min(config.cap-total,spin.amount);
    total+=paid;emit('TOTAL_WIN_UPDATE',{paid,total});
    if(total===config.cap){emit('MAX_WIN_REACHED');break;}
    if(spin.scatters>=3){
      emit('SCATTER_TRIGGER',{count:spin.scatters});
      if(free){left+=config.retrigger;emit('RETRIGGER',{left,added:config.retrigger});}
      else{bonus=spin.scatters===3?'normal':'super';start();}
    }
  } while(left);
  if(bonus)emit('BONUS_END',{bonus,total});
  emit('ROUND_END',{total});
  return {id,events,payoutMultiplier:total};
}
