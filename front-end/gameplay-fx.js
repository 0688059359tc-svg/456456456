import {playVideoFrame} from './video-frame.js';

const root=new URL('./assets/gameplay-fx/',import.meta.url);
const edge=phase=>`01_Board/NWV_Spin_Blood_Edges_${phase}_Alpha.webm`;
const group=folder=>['In','Idle','Out'].map(phase=>`${folder}/${phase}.webm`);
const packs={
  edges:['In','Idle','Out'].map(edge),
  anticipation:group('02_Column_Anticipation'),
  scatter:group('03_Scatter_Win_Cell'),
  pool:['In','Idle','Out'].map(phase=>`04_Contact_and_Impact/Blood_Pool_${phase}.webm`),
  contact:['04_Contact_and_Impact/Blood_Contact_Pool.webm'],
  impact:['04_Contact_and_Impact/Blood_Radial_Impact.webm']
};
// The supplied edge clips contain 31 In frames and 27 Out frames at 60 fps.
const edgeIn=31*1000/60, edgeOut=27*1000/60;

export async function prepareGameplayFx(field){
  const index=await fetch(new URL('installed.json',root)).then(response=>response.ok?response.json():null).catch(()=>null);
  if(!Array.isArray(index?.files)||!index.files.length)return null;
  const entries=await Promise.all(Object.entries(packs).map(async ([name,paths])=>{
    if(!paths.every(path=>index.files.includes(path)))return [name,null];
    try{
      const blobs=await Promise.all(paths.map(async path=>{
        const response=await fetch(new URL(path,root));
        if(!response.ok)throw Error(path);
        return response.blob();
      }));
      return [name,blobs.map(blob=>URL.createObjectURL(blob))];
    }catch{return [name,null];}
  }));
  return createGameplayFx(field,Object.fromEntries(entries));
}

export function createGameplayFx(field,media){
  const active=new Set(), pools=new Set();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function clear(){
    for(const track of active)track.cancel();
    pools.clear();
  }
  motion.addEventListener('change',()=>{if(motion.matches)clear();});

  function track(name,column,row,budget){
    const urls=media[name];
    if(!urls||motion.matches||document.hidden)return null;
    const layer=document.createElement('div');
    layer.className=`gameplay-fx gameplay-fx-${name}`;
    layer.setAttribute('aria-hidden','true');
    if(column!==undefined)layer.style.setProperty('--fx-column',column);
    if(row!==undefined)layer.style.setProperty('--fx-row',row);
    field.append(layer);
    const rate=budget?Math.max(1,(edgeIn+edgeOut)/(.76*budget)):1;
    let revision=0,closing=false,idleStarted=false,idleTimer,exitTimer,deadlineTimer,fade;
    const prepared=budget?urls.map((_,phase)=>createClip(phase)):null;
    const instance={cancel,end};
    function cancel(){
      if(!active.delete(instance))return;
      revision++;
      clearTimeout(idleTimer);
      clearTimeout(exitTimer);
      clearTimeout(deadlineTimer);
      fade?.cancel();
      for(const clip of layer.children)clip.pause();
      layer.remove();
      pools.delete(instance);
    }
    function end(){
      if(closing||!layer.isConnected)return;
      closing=true;
      if(urls[2])void play(2);
      else cancel();
    }
    function idle(){
      if(idleStarted||closing)return;
      idleStarted=true;
      void play(1);
    }
    function createClip(phase){
      const clip=document.createElement('video');
      clip.dataset.phase=['in','idle','out'][phase];
      clip.muted=true;
      clip.playsInline=true;
      clip.preload='auto';
      clip.loop=phase===1;
      clip.style.opacity='0';
      clip.defaultPlaybackRate=phase===1?1:rate;
      clip.src=urls[phase];
      clip.playbackRate=clip.defaultPlaybackRate;
      return clip;
    }
    async function play(phase){
      const requested=++revision;
      for(const clip of [...layer.children]){
        if(clip.style.opacity==='0'){clip.pause();clip.remove();}
      }
      const clip=prepared?.[phase]??createClip(phase);
      if(clip.error){cancel();return;}
      clip.addEventListener('error',()=>{if(requested===revision)cancel();},{once:true});
      clip.addEventListener('ended',()=>{
        if(requested!==revision)return;
        if(phase===0&&urls[1])idle();
        else cancel();
      },{once:true});
      layer.append(clip);
      try{await playVideoFrame(clip);}
      catch{if(requested===revision)cancel();return;}
      if(requested!==revision)return;
      const previous=[...layer.children].findLast(item=>item!==clip);
      clip.style.opacity='1';
      if(previous&&name==='edges'&&(phase===2||(phase===1&&!previous.ended))){
        // A timed handoff can leave the currently visible clip between anchor frames.
        clip.style.mixBlendMode='plus-lighter';
        const timing={duration:Math.min(70,(budget??1000)*.16),fill:'both'};
        const outgoing=previous.animate([{opacity:1},{opacity:0}],timing);
        const incoming=clip.animate([{opacity:0},{opacity:1}],timing);
        outgoing.startTime=incoming.startTime=document.timeline.currentTime;
        await incoming.finished.catch(()=>{});
        outgoing.cancel();incoming.cancel();
        clip.style.mixBlendMode='';
      }
      previous?.pause();previous?.remove();
    }
    active.add(instance);
    void play(0);
    if(budget){
      const tail=Math.min(45,budget*.18);
      fade=layer.animate([{opacity:1},{opacity:1,offset:1-tail/budget},{opacity:0}],{duration:budget,fill:'both'});
      const exitAt=Math.max(0,budget-edgeOut/rate-12);
      idleTimer=setTimeout(idle,Math.max(0,Math.min(edgeIn/rate,exitAt-32)));
      exitTimer=setTimeout(end,exitAt);
      deadlineTimer=setTimeout(cancel,budget);
    }
    return instance;
  }

  return {
    clear,
    spin(firstStop){
      for(const pool of pools)pool.end();
      pools.clear();
      // Let the edges fade during braking, before the first reel reaches its final position.
      const budget=firstStop===undefined?undefined:Math.max(1,firstStop-90);
      const edges=track('edges',undefined,undefined,budget), columns=new Map();
      let revealed=0;
      return {
        stop(){
          if(budget)edges?.cancel();
          else edges?.end();
          for(const effect of columns.values())effect.end();
          columns.clear();
        },
        land(board,column){
          columns.get(column)?.end();
          columns.delete(column);
          board[column].forEach((symbol,row)=>{
            if(symbol!=='scatter')return;
            revealed++;
            track('contact',column,row);
            track('impact',column,row);
            const pool=track('pool',column,row);
            if(pool)pools.add(pool);
          });
          if(revealed<2)return;
          for(let next=column+1;next<board.length;next++){
            if(columns.has(next))continue;
            const effect=track('anticipation',next);
            if(effect)columns.set(next,effect);
          }
        }
      };
    },
    scatter(board,cells,count,signal){
      if(signal?.aborted||board.flat().filter(id=>id==='scatter').length!==count)return ()=>{};
      const effects=board.flat().flatMap((id,index)=>id==='scatter'&&cells[index].querySelector('[data-rank="scatter"]')
        ? [track('scatter',Math.floor(index/3),index%3)].filter(Boolean) : []);
      return ()=>{for(const effect of effects)effect.end();};
    }
  };
}
