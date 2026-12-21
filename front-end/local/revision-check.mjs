import fs from 'node:fs';
import {call,evaluate,close} from './night-cdp.mjs';
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
await new Promise(r=>setTimeout(r,9300));
console.log('ready',await evaluate(()=>({started:startup.hidden,retry:retry.hidden,balance:document.querySelector('[data-hud-balance]').textContent,audio:performance.getEntriesByType('resource').map(r=>r.name).filter(s=>s.match(/mp3|wav|reels/))})));
fs.writeFileSync('local/desktop.png',Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
console.log('controls',await evaluate(async()=>{
 const q=s=>document.querySelector(s);const btn=k=>q('[data-hud-open="'+k+'"]');const d=k=>q('[data-hud-dialog="'+k+'"]');
 btn('menu').click();const settings=d('menu').open&&!!q('[data-hud-volume]');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
 btn('bet').click();const slider=q('[data-bet-slider]',d('bet'));const sr=d('bet').querySelector('input');sr.value=2;sr.dispatchEvent(new Event('input'));const bet=q('[data-hud-bet]').textContent;d('bet').close();await new Promise(r=>setTimeout(r,30));
 btn('auto').click();const auto=d('auto').open;d('auto').close();btn('shop').click();q('[data-shop-mode="super"]').click();q('[data-shop-select]').click();const shop=d('confirm').open&&q('#rf-confirm-title').textContent;d('confirm').close();d('shop').close();
 return {settings,bet,auto,shop};
}));
console.log('seams',await evaluate(async()=>{
 const canvas=document.getElementById('character'),sample=document.createElement('canvas');sample.width=32;sample.height=48;
 const ctx=sample.getContext('2d',{willReadFrequently:true});let min=1e8,max=0;
 const before=window.fetch;let n=0;
 window.fetch=async(url,opts)=>{
 if(url!=='/api/spin')return before(url,opts);
 const {bet}=JSON.parse(opts.body),paid=++n===1?100:600;
 return Response.json({bet,balance:1000000,round:{payoutMultiplier:paid,events:[{type:'TOTAL_WIN_UPDATE',paid,total:paid}]}});
 };
 const spin=document.querySelector('[data-mixed-spin]'),start=performance.now();let triggered=0,samples=0;
 while(performance.now()-start<10500){
  const t=performance.now()-start;if(!triggered&&t>500){spin.click();triggered++}else if(triggered===1&&t>3500){spin.click();triggered++}
  ctx.clearRect(0,0,32,48);ctx.drawImage(canvas,0,0,32,48);const p=ctx.getImageData(0,0,32,48).data;
  let mass=0;for(let i=3;i<p.length;i+=4)mass+=p[i]/255;
  min=Math.min(min,mass);max=Math.max(max,mass);samples++;await new Promise(r=>requestAnimationFrame(r));
 }
 window.fetch=before;return {min,max,samples,triggered,characterSize:[canvas.width,canvas.height]};
}));
close();
