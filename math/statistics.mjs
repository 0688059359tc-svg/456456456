import fs from 'node:fs';
import {zstdDecompressSync} from 'node:zlib';
import {config} from './engine.mjs';
const output={};
function quantile(hist,p){const values=Object.entries(hist).map(([n,w])=>[Number(n),w]).sort((a,b)=>a[0]-b[0]);const sum=values.reduce((a,entry)=>a+entry[1],0);let cum=0;for(const [n,w] of values){cum+=w;if(cum>=sum*p)return n}}
for(const [mode,cost] of Object.entries(config.cost)){
 const books=zstdDecompressSync(fs.readFileSync('math/'+mode+'.jsonl.zst')).toString().split('\n').map(s=>JSON.parse(s));
 const weights=fs.readFileSync('math/'+mode+'.csv','utf8').split('\n').map(s=>Number(s.split(',')[1]));
 const mass=weights.reduce((a,b)=>a+b);
 const r={baseLineRTP:0,zero:0,partial:0,breakEven:0,netWin:0,baseCurtains:0,baseLineFrequencies:Array(9).fill(0),curtainMultipliers:{},payoutDistribution:{},bonus:{}};
 const add=(o,k,w)=>o[k]=(o[k]||0)+w;
 books.forEach((b,i)=>{
  const w=weights[i]/mass,amt=b.payoutMultiplier,bet=100*cost;
  add(r,amt===0?'zero':amt<bet?'partial':amt===bet?'breakEven':'netWin',w);add(r.payoutDistribution,amt/100,w);
  let bonus=null,total=0,spins=0,retriggers=0,baseCurtain=false;
  for(const e of b.events){
   if(e.type==='BONUS_START')bonus=e.bonus;
   if(e.type==='FREE_SPIN_START')spins++;
   if(e.type==='CURTAIN_TRIGGER'&&!bonus)baseCurtain=true;
   if(e.type==='MULTIPLIER_REVEAL')add(r.curtainMultipliers,e.mult,w);
   if(e.type==='LINE_WIN'&&!bonus)r.baseLineFrequencies[e.line]+=w;
   if(e.type==='RETRIGGER')retriggers++;
   if(e.type==='TOTAL_WIN_UPDATE'){if(bonus)total+=e.paid;else r.baseLineRTP+=w*e.paid/bet}
  }
  if(baseCurtain)r.baseCurtains+=w;
  if(bonus){const z=r.bonus[bonus]??={frequency:0,contribution:0,spinCount:0,retriggers:0,distribution:{}};
   z.frequency+=w;z.contribution+=total/bet*w;z.spinCount+=w*spins;z.retriggers+=w*retriggers;add(z.distribution,total/100,w);
  }
 });
 r.medianRound=quantile(r.payoutDistribution,.5);
 for(const z of Object.values(r.bonus)){z.mean=z.contribution*cost/z.frequency;z.meanSpins=z.spinCount/z.frequency;z.median=quantile(z.distribution,.5);const range=Object.keys(z.distribution).map(Number);z.min=Math.min(...range);z.max=Math.max(...range)}
 output[mode]=r;
}
fs.writeFileSync('math/statistics.json',JSON.stringify(output,null,2));

