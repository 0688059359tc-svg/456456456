import {call,evaluate,close} from './night-cdp.mjs';
await call('Page.enable');
const state=await evaluate(async()=>{
 const q=s=>document.querySelector(s),delay=ms=>new Promise(r=>setTimeout(r,ms));
 if(!document.querySelector('#startup').hidden)throw Error('Game not ready');
 const names=[],lengths=[],premature=[],dims={};
 for(const id of ['hall','frame','character']){
  const v=q('#'+id+' video');
  dims[id]=[v.videoWidth,v.videoHeight];
  if(!v.loop)throw Error('Expected ambient loop');
 }
 document.querySelector('#character').addEventListener('ended',e=>{
   names.push(e.target.dataset.file);lengths.push(e.target.currentTime);
 },true);
 const observer=new MutationObserver(records=>{
  for(const r of records)for(const v of r.removedNodes){
   if(v.tagName==='VIDEO'&&!v.loop&&!v.ended)premature.push(v.currentTime);
  }
 });
 observer.observe(q('#character'),{childList:true});
 const nativeFetch=fetch;let calls=0;
 window.fetch=(u,o)=>{
  if(u!=='/api/spin')return nativeFetch(u,o);
  calls++;const {bet}=JSON.parse(o.body);let total=0;
  const events=[100,650,80,700].map(paid=>({type:'TOTAL_WIN_UPDATE',paid,total:total+=paid}));
  return Promise.resolve(Response.json({bet,balance:1000000,round:{payoutMultiplier:total,events}}));
 };
 const spin=q('[data-mixed-spin]');spin.click();
 let presses=0;
 for(let n=0;n<180;n++){await delay(110);if(!q('.rf-stage').hasAttribute('data-playing'))break;
  if(n%4===0){spin.click();presses++}
 }
 observer.disconnect();window.fetch=nativeFetch;
 if(calls!==1||lengths.length!==4||premature.length||q('.rf-stage').hasAttribute('data-playing'))throw Error(JSON.stringify({calls,lengths,premature}));
 return {calls,presses,lengths,dims,canvases:q('.rf-stage').querySelectorAll('canvas').length};
});
console.log(state);close();
