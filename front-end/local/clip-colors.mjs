import {evaluate,close} from './night-cdp.mjs';
console.log(await evaluate(async()=>{
 const canvas=document.createElement('canvas');canvas.width=80;canvas.height=120;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const out={};const frames={};
 for(const id of ['Idle','Bat_Manifest','Nod','Staff_Taps']){
 const v=document.createElement('video');v.muted=true;v.src='/assets/scene/Vampire_V13_'+id+'_240fps.webm';
 await v.play();v.pause();
 const samples=[],imgs=[];
 for(let i=0;i<55;i++){
 const seek=new Promise(r=>v.onseeked=r);v.currentTime=Math.max(.001,(v.duration-.012)*i/54);await seek;
 ctx.clearRect(0,0,80,120);ctx.drawImage(v,0,0,80,120);
 const d=ctx.getImageData(0,0,80,120).data;const rgb=new Uint8Array(80*120*3);let y=0,a=0,w=0;
 for(let j=0;j<d.length;j+=4){const alpha=d[j+3]/255;a+=alpha;y+=alpha*(d[j]+d[j+1]+d[j+2])/3;w+=alpha*(Math.min(d[j],d[j+1],d[j+2])>202);for(let k=0;k<3;k++)rgb[j/4*3+k]=Math.round(d[j+k]*alpha)}
 imgs.push(rgb);samples.push([+v.currentTime.toFixed(3),Math.round(a),+(y/(a||1)).toFixed(2),Math.round(w)]);
 }
 frames[id]=imgs;out[id]={duration:v.duration,head:samples.slice(0,4),tail:samples.slice(-5),bright:samples.toSorted((a,b)=>b[2]-a[2]).slice(0,2)};
 }
 const delta=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
 for(const [id,imgs] of Object.entries(frames)){
 const search=image=>frames.Idle.map((idle,i)=>[+delta(image,idle).toFixed(2),i]).toSorted((a,b)=>a[0]-b[0])[0];
 out[id].firstVsIdle=search(imgs[0]);out[id].lastVsIdle=search(imgs.at(-1));out[id].loopDelta=delta(imgs[0],imgs.at(-1));out[id].tailToFirst=imgs.slice(-8).map(i=>+delta(imgs[0],i).toFixed(2));
 }
 return out;
}));close();
