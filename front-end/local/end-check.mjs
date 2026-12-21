import {evaluate,call,close} from './night-cdp.mjs';
console.log(await evaluate(()=>({server:location.href,cells:Array.from(document.querySelector('.reel').children,e=>[e.offsetHeight,e.firstChild.offsetHeight]),auto:auto.outerHTML.slice(0,520),size:[innerWidth,innerHeight]})));
await call('Browser.close').catch(()=>{});close();
