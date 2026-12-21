import fs from 'node:fs';
import {evaluate,call,close} from './night-cdp.mjs';
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
for(let i=0;i<50;i++){
 await new Promise(r=>setTimeout(r,500));
 if(await evaluate(()=>document.querySelector('#startup')?.hidden))break;
}
console.log(await evaluate(()=>({started:startup.hidden,retry:retry.hidden,progress:document.querySelector('progress').value,clips:[...document.querySelectorAll('video')].map(v=>[v.id,v.currentTime,v.duration,v.error?.message]),balance:balance.textContent,cells:document.querySelectorAll('.cell').length})));
fs.writeFileSync('local/check.png',Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
console.log(await evaluate(async()=>{
 if(!startup.hidden)return 'startup pending';
 const click=id=>document.getElementById(id).click(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
 click('plus');click('spin');await sleep(1900);let base=[stake.textContent,balance.textContent,win.textContent];
 click('menu');const settings=document.querySelector('h2').textContent;click('close');click('turbo');click('turbo');click('shop');document.querySelector('#content button').click();document.querySelector('#content button').click();
 await sleep(10000);
 return {base,settings,bonus:[notice.textContent,balance.textContent],pending:sessionStorage.nightPending};
}));
close();
