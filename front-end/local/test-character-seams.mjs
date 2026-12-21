import {evaluate,call,close} from './night-cdp.mjs';
const init=()=>{
 const names=new WeakMap(),urls=new Map(),blob=Response.prototype.blob,make=URL.createObjectURL,draw=CanvasRenderingContext2D.prototype.drawImage;
 Response.prototype.blob=async function(){const b=await blob.call(this);names.set(b,this.url.split('/').at(-1));return b};
 URL.createObjectURL=function(b){const url=make.call(URL,b);urls.set(url,names.get(b));return url};
 const states=window.layers={};
 CanvasRenderingContext2D.prototype.drawImage=function(s,...args){
  if(['character','frame'].includes(this.canvas.id)&&(s instanceof HTMLVideoElement || s instanceof HTMLImageElement)){
   states[this.canvas.id]={id:urls.get(s.src)||'plate',time:s.currentTime||0};
  }
  return draw.call(this,s,...args);
 };
};
await call('Page.enable');await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+init.toString()+')()'});
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
await new Promise(r=>setTimeout(r,400));if(!await evaluate(()=>Boolean(window.layers)))throw Error('Frame observations unavailable');
const report=await evaluate(async()=>{
 const start=performance.now(),s=document.createElement('canvas');s.width=64;s.height=96;
 const ctx=s.getContext('2d',{willReadFrequently:true}),c=document.getElementById('character');
 const before=fetch;let wins=0,wraps=0,previous,priorFrame,priorTime,fullAt,acquired=false;
 const ranges={},edges=[],frameStates=[],nativeStats={min:1000,max:0,maxDelta:0};let stage=-1;
 window.fetch=(url,options)=>{
  if(url!=='/api/spin')return before(url,options);
  const paid=[100,650,120,700][wins++],{bet}=JSON.parse(options.body);
  return Promise.resolve(Response.json({bet,balance:1000000,round:{payoutMultiplier:paid,events:[{type:'TOTAL_WIN_UPDATE',paid,total:paid}]}}));
 };
 while(performance.now()-start<36500){
  await new Promise(r=>requestAnimationFrame(r));
  const state=window.layers?.character;if(!state)continue;
  const t=performance.now()-start;ctx.clearRect(0,0,64,96);ctx.drawImage(c,0,0,64,96);
  const img=ctx.getImageData(0,0,64,96).data;let alpha=0,y=0,delta=0;
  for(let i=0;i<img.length;i+=4){const a=img[i+3]/255;alpha+=a;y+=a*(img[i]+img[i+1]+img[i+2])/3;
    if(priorFrame)delta+=Math.abs(img[i]*a-priorFrame[i]*priorFrame[i+3]/255)}
  y/=alpha||1;delta/=6144;
  if(alpha>2700){acquired=true;fullAt??=t}
  if(acquired){
    const r=ranges[state.id]??={minAlpha:99999,maxLight:0,minLight:99999,frames:0};r.minAlpha=Math.min(alpha,r.minAlpha);r.minLight=Math.min(y,r.minLight);r.maxLight=Math.max(y,r.maxLight);r.frames++;
    if(state.id!==previous || (state.time<priorTime-.5)){
     edges.push([Math.round(t),state.id,+y.toFixed(1),+delta.toFixed(2)]);if(state.id===previous&&state.id.includes('Idle'))wraps++;
    }
    if(state.id.includes('Idle')&&previous===state.id){nativeStats.min=Math.min(nativeStats.min,y);nativeStats.max=Math.max(nativeStats.max,y);nativeStats.maxDelta=Math.max(nativeStats.maxDelta,delta)}
    if(frameStates.at(-1)!==window.layers.frame?.id)frameStates.push(window.layers.frame?.id);
    if(stage<3&&t-fullAt>[14500,17900,18500,19100][stage+1]){stage++;document.querySelector('[data-mixed-spin]').click()}
  }
  previous=state.id;priorTime=state.time;priorFrame=img;
 }
 window.fetch=before;return {ranges,wraps,edges,nativeStats,frameStates,wins};
});
console.log(JSON.stringify(report));close();

