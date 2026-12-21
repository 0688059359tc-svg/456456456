import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {zstdDecompressSync} from 'node:zlib';
import {evaluate,config,random,board,buildRound} from './engine.mjs';
const blank=()=>['10','j','q','k','a'].map(s=>[s,s,s]);
test('Every configured line uses the longest contiguous match from reel one',()=>{
 assert.equal(evaluate(blank(),()=>0).amount,0);
 for(const count of [3,4,5]){
   const raw=blank();for(let i=0;i<count;i++)raw[i].fill('artifact');
   const {wins,amount}=evaluate(raw,()=>0);
   assert.equal(wins.length,9);assert.equal(amount,9*config.pay.artifact[count-3]);
 }
});
test('Curtains expand downward once and preserve raw scatters',()=>{
 for(const row of [0,1,2]){
   const raw=blank();raw[1][row]='curtain';if(row<2)raw[1][2]='scatter';
   const before=structuredClone(raw),s=evaluate(raw,()=>0);
   assert.deepEqual(raw,before);assert.equal(s.scatters,row<2?1:0);
   assert.deepEqual(s.curtains,[{c:1,row,mult:config.multipliers[0]}]);
 }
 const raw=blank();raw[0]=['curtain','curtain','curtain'];
 assert.equal(evaluate(raw,()=>0).curtains.length,1);
});
test('Curtains substitute in first and interior positions; uncovered cells stay unchanged',()=>{
 const raw=blank();raw[0]=['curtain','q','q'];raw[1]=['curtain','j','j'];raw[2].fill('artifact');raw[3].fill('scatter');raw[4].fill('curtain');
 for(const [rule,n] of [['sum',4],['product',4],['max',2]]){
   const s=evaluate(raw,()=>0,rule);assert.equal(s.wins[0].symbol,'artifact');assert.equal(s.wins[0].multiplier,n);
 }
 raw[0].fill('artifact');raw[1]=['artifact','curtain','artifact'];assert.equal(evaluate(raw,()=>0).wins[0].multiplier,1);
});
test('Guaranteed free curtain, reproducible generation and base bonus selection',()=>{
 const pick=random(88);for(let i=0;i<1000;i++)assert(board(pick,true).some(col=>col[0]==='curtain'));
 for(const n of [3,4,5]){
   const raw=blank();for(let c=0;c<n;c++)raw[c][1]='scatter';
   const b=buildRound(1,random(21),'base',raw);
   assert.equal(b.events.find(e=>e.type==='BONUS_START').left,n===3?8:12);
   assert.deepEqual(b,buildRound(1,random(21),'base',raw));
 }
});
test('Full book audit: events, free counter, cap, probability mass, repeat triggers',()=>{
 let multiple=false;
 for(const [mode,cost] of Object.entries(config.cost)){
  const lines=zstdDecompressSync(fs.readFileSync('math/'+mode+'.jsonl.zst')).toString().split('\n');
  const rows=fs.readFileSync('math/'+mode+'.csv','utf8').split('\n');
  let residual=0n,capSeen=false;
  lines.forEach((line,i)=>{
   const book=JSON.parse(line),[id,w,pay]=rows[i].split(',').map(BigInt);
   assert.equal(Number(id),book.id);assert(w>0n);assert.equal(pay%10n,0n);assert.equal(Number(pay),book.payoutMultiplier);
   residual+=w*(pay-BigInt(96*cost));let total=0,left=0,retriggers=0,free=false;
   for(const e of book.events){
    if(e.type==='BONUS_START')left=e.left;
    if(e.type==='FREE_SPIN_START'){free=true;assert.equal(e.left,left--)}
    if(e.type==='BOARD_REVEAL'&&free)assert(e.raw.some(col=>col[0]==='curtain'));
    if(e.type==='RETRIGGER'){left+=4;retriggers++;assert.equal(e.left,left)}
    if(e.type==='TOTAL_WIN_UPDATE'){total+=e.paid;assert.equal(e.total,total);assert(total<=config.cap)}
    if(e.type==='MAX_WIN_REACHED'){assert.equal(total,config.cap);capSeen=true;left=0}
   }
   multiple ||= retriggers>=2;assert.equal(left,0);assert.equal(total,Number(pay));assert.equal(book.events.at(-1).type,'ROUND_END');
  });
  assert.equal(residual,0n);assert(capSeen);
 }

 assert(multiple);
});



