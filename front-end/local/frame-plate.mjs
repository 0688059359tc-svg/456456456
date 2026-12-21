import {evaluate,close} from './night-cdp.mjs';
import fs from 'node:fs';
const data=await evaluate(async()=>{
 const v=document.createElement('video');v.src='/assets/scene/frame.webm';v.muted=true;await v.play();v.pause();
 const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const ctx=c.getContext('2d',{willReadFrequently:true});
 let dark;
 for(let i=0;i<24;i++){
  const sought=new Promise(r=>v.onseeked=r);v.currentTime=.1+i*7.8/24;await sought;ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(v,0,0);
  const img=ctx.getImageData(0,0,c.width,c.height);if(!dark){dark=img;continue}
  const p=img.data,d=dark.data;
  for(let j=0;j<p.length;j+=4){if(p[j]+p[j+1]+p[j+2]<d[j]+d[j+1]+d[j+2]){d[j]=p[j];d[j+1]=p[j+1];d[j+2]=p[j+2]}}
 }
 ctx.putImageData(dark,0,0);return c.toDataURL('image/png').split(',')[1];
});
if(typeof data!=='string')throw Error(JSON.stringify(data));
fs.writeFileSync('public/assets/scene/frame-unlit.png',Buffer.from(data,'base64'));close();
