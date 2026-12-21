import {evaluate,close} from './night-cdp.mjs';
console.log(JSON.stringify(await evaluate(async()=>{
 const c=document.getElementById('character'),s=document.createElement('canvas');s.width=64;s.height=96;
 const ctx=s.getContext('2d',{willReadFrequently:true});const samples=[];let last;const start=performance.now();
 while(performance.now()-start<13000){
 ctx.clearRect(0,0,64,96);ctx.drawImage(c,0,0,64,96);const d=ctx.getImageData(0,0,64,96).data;let a=0,y=0,jump=0,white=0;
 for(let j=0;j<d.length;j+=4){let al=d[j+3]/255;a+=al;y+=al*(d[j]+d[j+1]+d[j+2])/3;if(Math.min(d[j],d[j+1],d[j+2])>210)white+=al;if(last)jump+=Math.abs(d[j]*al-last[j]*last[j+3]/255)}
 samples.push([+(performance.now()-start).toFixed(0),Math.round(a),+(y/(a||1)).toFixed(2),Math.round(white),+(jump/6144).toFixed(2)]);last=d;await new Promise(r=>requestAnimationFrame(r));
 }
 return {samples:samples.length,brightest:samples.toSorted((a,b)=>b[2]-a[2]).slice(0,4),largestChanges:samples.toSorted((a,b)=>b[4]-a[4]).slice(0,5),min:samples.toSorted((a,b)=>a[1]-b[1])[0]};
})));close();
