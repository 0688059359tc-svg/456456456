import {evaluate,call,close} from './night-cdp.mjs';
await call('Page.enable');
await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+function(){
 const blobs=new WeakMap(),names=new Map(),read=Response.prototype.blob,url=URL.createObjectURL,draw=CanvasRenderingContext2D.prototype.drawImage;
 Response.prototype.blob=async function(){const b=await read.call(this);blobs.set(b,this.url.split('/').pop());return b};
 URL.createObjectURL=function(b){const s=url.call(URL,b);names.set(s,blobs.get(b));return s};
 let lastClip;
 window.metrics={loops:{},jumps:{},reactions:[],ends:[],sourceTimes:{},cycles:{}};
 const m=window.metrics;const last={};
 CanvasRenderingContext2D.prototype.drawImage=function(s,...args){
 const id=this.canvas.id;
 if(id && s instanceof HTMLVideoElement){
  const n=names.get(s.src),t=s.currentTime;
  if(n){
   if(id==='character'&&n!==lastClip){
    if(n.includes('Nod')||n.includes('Staff'))m.reactions.push(n);
    if(lastClip?.includes('Nod')||lastClip?.includes('Staff'))m.ends.push(last[lastClip]);
    lastClip=n;
   }
   if(this.globalCompositeOperation==='lighter'&&this.globalAlpha>.02&&this.globalAlpha<.98&&t<.4&&last[n]>1)m.loops[n]=(m.loops[n]||0)+1;
   if(last[n]>1&&t<.4&&Date.now()-(m.sourceTimes[n]||0)>800){m.cycles[n]=(m.cycles[n]||0)+1;m.sourceTimes[n]=Date.now()}
   last[n]=t;
  }
 }
 return draw.call(this,s,...args);
 };
}.toString()+')()'});
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
await new Promise(r=>setTimeout(r,400));
console.log(JSON.stringify(await evaluate(async()=>{
 const q=s=>document.querySelector(s),delay=ms=>new Promise(r=>setTimeout(r,ms));
 for(let i=0;i<220&&!q('#startup').hidden;i++)await delay(100);
 if(!q('#startup').hidden)throw Error('Startup failed');
 await delay(10300);
 const f=window.fetch, paid=[100,650,80,700];let requests=0;
 window.fetch=(u,o)=>{
  if(u!=='/api/spin')return f(u,o);requests++;
  const {bet}=JSON.parse(o.body);let total=0;
  const events=paid.map(p=>({type:'TOTAL_WIN_UPDATE',paid:p,total:total+=p}));
  return Promise.resolve(Response.json({bet,balance:1000000,round:{events,payoutMultiplier:total}}));
 };
 const spin=q('[data-mixed-spin]');spin.click();let presses=0;
 for(let i=0;i<220;i++){await delay(100);if(!q('.rf-stage').hasAttribute('data-playing'))break;if(i%4===0){spin.click();presses++}}
 window.fetch=f;
 if(requests!==1||metrics.reactions.length!==4||metrics.ends.length!==4||q('.rf-stage').hasAttribute('data-playing'))throw Error(JSON.stringify({requests,presses,metrics}));
 return {requests,presses,reactions:metrics.reactions,ends:metrics.ends,cycles:metrics.cycles,overlapFrames:metrics.loops,dimensions:['character','frame','hall'].map(n=>[n,q('#'+n).width,q('#'+n).height])};
})));close();
