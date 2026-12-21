import fs from 'node:fs';
import {evaluate,call,close} from './night-cdp.mjs';
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
await new Promise(r=>setTimeout(r,10000));
console.log(await evaluate(async()=>{
 if(!startup.hidden)return {failed:retry.hidden,loading:loading.currentTime};
 const key=crypto.randomUUID(),send=()=>fetch('/api/spin',{method:'POST',body:JSON.stringify({key,bet:1,mode:'base'})}).then(r=>r.json());
 const before=(await (await fetch('/api/session')).json()).balance;
 const [a,b]=await Promise.all([send(),send()]);
 const after=(await (await fetch('/api/session')).json()).balance;
 return {walletReplay:a.key===b.key&&JSON.stringify(a)===JSON.stringify(b)&&after===before-100+a.round.payoutMultiplier,character:[...document.querySelectorAll('#character video.show')].map(v=>[v.loop,v.paused]),shopAnimation:shop.hasAttribute('data-shop-eyes-ready')};
}));
fs.writeFileSync('local/desktop.png',Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
console.log(await evaluate(async()=>{
 document.getElementById('auto').click();const slider=document.querySelector('#content input');slider.value=2;slider.dispatchEvent(new Event('input'));document.querySelector('#content .choices button:last-child').click();await new Promise(r=>setTimeout(r,4100));
 const ids=['field','spin','auto','menu','shop','turbo'];
 return {autoDone:auto.getAttribute('aria-pressed'),balance:balance.textContent,screen:ids.map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [id,r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight]})};
}));await call('Emulation.clearDeviceMetricsOverride');close();
