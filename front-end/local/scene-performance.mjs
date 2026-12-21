import {call,evaluate,close} from './night-cdp.mjs';
await call('Page.enable');await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+function(){
 const vids=window.measuredVideos=new Set();
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){vids.add(this);return play.call(this)};
}.toString()+')()'});
await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
await new Promise(r=>setTimeout(r,400));
console.log(await evaluate(async()=>{
 for(let i=0;i<240&&!document.querySelector('#startup').hidden;i++)await new Promise(r=>setTimeout(r,100));
 if(!document.querySelector('#startup').hidden)throw Error('Startup failed');
 await new Promise(r=>setTimeout(r,1900));
 const stats=()=>[...measuredVideos].filter(v=>v.videoWidth).reduce((tot,v)=>{const s=v.getVideoPlaybackQuality();tot[0]+=s.totalVideoFrames;tot[1]+=s.droppedVideoFrames;return tot},[0,0]);
 const initial=stats(),deltas=[],start=performance.now();let prev;
 while(performance.now()-start<12500){const now=await new Promise(requestAnimationFrame);if(prev)deltas.push(now-prev);prev=now}
 const end=stats();deltas.sort((a,b)=>a-b);return {presentations:deltas.length,p95:deltas[Math.floor(deltas.length*.95)],max:deltas.at(-1),over33:deltas.filter(t=>t>33.5).length,videoFrames:end[0]-initial[0],dropped:end[1]-initial[1]};
}));close();
