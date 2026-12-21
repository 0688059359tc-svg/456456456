import {call,evaluate,close} from './night-cdp.mjs';
console.log(await call('Page.navigate',{url:'http://127.0.0.1:4173/api/session'}));await new Promise(r=>setTimeout(r,500));
console.log(await evaluate(async()=>{
 const infos=[];
 for(const name of ['frame.webm','Vampire_V13_Idle_240fps.webm','glow.webm']){
  const v=document.createElement('video');v.muted=true;v.src='/assets/scene/'+name;
  await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=j});
  document.body.append(v);await v.play();await new Promise(r=>setTimeout(r,400));v.pause();const c=document.createElement('canvas');c.width=100;c.height=60;
  const ctx=c.getContext('2d');ctx.drawImage(v,0,0,100,60);
  const p=ctx.getImageData(0,0,100,60).data;
  let ascii='';
  for(let y=0;y<60;y+=3){for(let x=0;x<100;x+=2)ascii+=p[(y*100+x)*4+3]>127?'#':' ';ascii+='\n'}
  infos.push([name,v.videoWidth,v.videoHeight,v.duration,ascii]);
 }return infos;
}));close();

