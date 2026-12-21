import {evaluate,close} from './night-cdp.mjs';
console.log(await evaluate(()=>({url:location.href,ready:document.readyState,init:startup.hidden,retry:retry.hidden,load:loading.currentTime,layers:window.layers,character:[character.width,character.height],rect:character.getBoundingClientRect().toJSON()})));close();
