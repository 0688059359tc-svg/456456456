import fs from 'node:fs';
import {call,evaluate,close} from './night-cdp.mjs';
const html=fs.readFileSync('D:/123321-main/123321-main/frontend/index.html','utf8');
for(const size of [[1440,900],[390,844],[844,390]]){
 await call('Emulation.setDeviceMetricsOverride',{width:size[0],height:size[1],deviceScaleFactor:1,mobile:false});
 await new Promise(r=>setTimeout(r,150));
 const fn=async ref=>{
  const p=new DOMParser().parseFromString(ref,'text/html');
  const iframe=document.createElement('iframe');Object.assign(iframe.style,{position:'fixed',inset:'0',width:'100vw',height:'100dvh',border:0,visibility:'hidden'});document.body.append(iframe);
  const doc=iframe.contentDocument;const css=Array.from(p.querySelectorAll('style')).map(t=>t.textContent).join('\n');
  doc.open();doc.write('<!doctype html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/interface/interface.css"><link rel="stylesheet" href="/assets/interface/responsive.css"><style>'+css+'</style></head><body><main><div id="royal-forge-preview" class="viz-dotted-background"><div class="rf-stage">'+p.querySelector('.rf-controls').outerHTML+'</div></div></main></body>');doc.close();
  doc.documentElement.toggleAttribute('data-phone-layout',document.documentElement.hasAttribute('data-phone-layout'));
  await new Promise(r=>setTimeout(r,200));
  const coords=(root,s)=>{const b=root.querySelector(s).getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)};
  const result={};for(const s of ['menu','shop','spin','auto','turbo','back']){
   const sel='nav [data-key-art="'+s+'"]',v=coords(document,sel),r=coords(doc,sel);
   result[s]={actual:v,reference:r};
  }
  iframe.remove();return result;
 };
 const r=await call('Runtime.evaluate',{expression:'('+fn.toString()+')('+JSON.stringify(html)+')',awaitPromise:true,returnByValue:true});
 console.log(size,JSON.stringify(r.result?.value||r.exceptionDetails));
}
await call('Emulation.clearDeviceMetricsOverride');close();
