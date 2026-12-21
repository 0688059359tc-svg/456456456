import fs from 'node:fs';
import {zstdCompressSync,zstdDecompressSync} from 'node:zlib';
import {config,random,board,buildRound} from './engine.mjs';
const dir='math';
fs.mkdirSync(dir,{recursive:true});
const index={modes:[]}, reports={};
function gcd(a,b){return b?gcd(b,a%b):a}
for(const [mode,cost] of Object.entries(config.cost)){
  const books=[], pick=random(42109);
  for(let id=1;id<=(mode==='base'?18000:1600);id++){
    let initial;
    // Importance sampling of reachable rare reel stops; force only the stop category.
    if(mode==='base' && id===1){
      initial=Array.from({length:5},(_,c)=>{
        let col;do{col=board(pick)[c]}while(col[0]!=='curtain');return col;
      });
      books.push(buildRound(id,n=>n-1,mode,initial));continue;
    }
    if(mode==='base' && id%50===0){
      const target=id%250===0?4:3;
      do{initial=board(pick)}while(initial.flat().filter(s=>s==='scatter').length!==target);
    }
    books.push(buildRound(id,pick,mode,initial));
  }
  const target=cost*96;
  function calibrate(model){
    const raw=books.map(b=>b.payoutMultiplier===config.cap?1:b.payoutMultiplier>target*30?({A:6,B:20,C:70}[model]):b.payoutMultiplier>0?250:150);
    let deficit=0,surplus=0;
    books.forEach((b,i)=>{const diff=(b.payoutMultiplier-target)*raw[i]; if(diff>0)surplus+=diff;else deficit-=diff;});
    const divisor=gcd(deficit,surplus);
    const weights=books.map((b,i)=>raw[i]*(b.payoutMultiplier>target?deficit/divisor:surplus/divisor));
    const mass=weights.reduce((a,b)=>a+b,0);
    if(!Number.isSafeInteger(mass))throw Error('Weight precision');
    if(books.reduce((n,b,i)=>n+BigInt(weights[i])*BigInt(b.payoutMultiplier-target),0n)!==0n)throw Error('RTP mismatch');
    const mean=fn=>books.reduce((s,b,i)=>s+weights[i]/mass*fn(b),0);
    reports[mode+'_'+model]={outcomes:books.length,rtp:0.96,standardDeviation:Math.sqrt(mean(b=>(b.payoutMultiplier/100/cost-.96)**2)),positiveReturn:mean(b=>Number(b.payoutMultiplier>0)),netWin:mean(b=>Number(b.payoutMultiplier>cost*100)),max:Math.max(...books.map(b=>b.payoutMultiplier))/100,bonusFrequency:mean(b=>Number(b.events.some(e=>e.type==='BONUS_START'))),retriggerPerRound:mean(b=>b.events.filter(e=>e.type==='RETRIGGER').length)};
    return weights;
  }
  calibrate('A');calibrate('C');const weights=calibrate('B');
  const events=mode+'.jsonl.zst', csv=mode+'.csv';
  const compressed=zstdCompressSync(books.map(b=>JSON.stringify(b)).join('\n'));
  fs.writeFileSync(dir+'/'+events,compressed);
  fs.writeFileSync(dir+'/'+csv,books.map((b,i)=>[b.id,weights[i],b.payoutMultiplier].join(',')).join('\n'));
  zstdDecompressSync(compressed).toString().split('\n').forEach((s,i)=>{const b=JSON.parse(s);if(b.id!==i+1||b.events.at(-1).total!==books[i].payoutMultiplier)throw Error('Book mismatch')});
  index.modes.push({name:mode,cost,events,weights:csv});
}
fs.writeFileSync(dir+'/index.json',JSON.stringify(index,null,2));
fs.writeFileSync('math/models.json',JSON.stringify(reports,null,2));

