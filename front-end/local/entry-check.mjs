import {call,evaluate,close} from './night-cdp.mjs';
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
await new Promise(r=>setTimeout(r,300));
console.log(await evaluate(async()=>{
 const c=document.getElementById('character'),s=document.createElement('canvas');s.width=32;s.height=48;
 const ctx=s.getContext('2d',{willReadFrequently:true});
 let acquired=false,min=Infinity,samples=0;const start=performance.now();
 while(performance.now()-start<12500){
 ctx.clearRect(0,0,32,48);ctx.drawImage(c,0,0,32,48);let mass=0;const p=ctx.getImageData(0,0,32,48).data;
 for(let i=3;i<p.length;i+=4)mass+=p[i]/255;
 if(mass>640)acquired=true;
 if(acquired){min=Math.min(min,mass);samples++}
 await new Promise(r=>requestAnimationFrame(r));
 }
 const q=s=>document.querySelector(s);q('[data-hud-open="auto"]').click();q('[data-auto-count]').value=2;q('[data-auto-start]').click();
 await new Promise(r=>setTimeout(r,2200));
 return {started:startup.hidden,coveredSamples:samples,minCoverage:min,autoStopped:q('[data-hud-open="auto"]').getAttribute('aria-pressed')==='false',balance:q('[data-hud-balance]').textContent};
}));
await call('Browser.close');close();
