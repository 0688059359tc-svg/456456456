import {playVideoFrame} from './video-frame.js';

const states=new WeakMap();

export function stopScatter(sprite){
  const state=states.get(sprite);
  state?.pending?.finish();
  state?.current?.finish();
}

export function playScatterFilm(sprite,phase,url,signal){
  if(!url||signal?.aborted)return Promise.resolve();
  const state=states.get(sprite)??{};
  states.set(sprite,state);
  const previous=state.current;
  const top=state.pending??previous;
  if(top?.phase==='win'&&phase!=='win')return Promise.resolve();
  if(phase==='idle'&&top&&(top.phase==='idle'||top.phase==='impact'))return Promise.resolve();
  state.pending?.finish();
  return new Promise(resolve=>{
    const film=document.createElement('video');
    film.className='rank-win-clip';
    if(phase==='idle')film.classList.add('rank-idle-clip');
    if(phase==='impact')film.classList.add('rank-landing-clip');
    film.muted=true;film.defaultMuted=true;film.playsInline=true;
    film.loop=phase==='idle';
    film.style.width='100%';film.style.opacity='0';
    film.setAttribute('aria-hidden','true');
    let finished=false,fade,timeout;
    const entry={phase,film,finish};
    function finish(){
      if(finished)return;
      finished=true;
      clearTimeout(timeout);
      signal?.removeEventListener('abort',finish);
      fade?.cancel();
      film.pause();
      film.remove();
      if(state.pending===entry)state.pending=null;
      if(state.current===entry)state.current=null;
      if(!state.current){
        sprite.classList.remove('rank-win-visible');
        sprite.parentElement?.classList.remove('rank-win-active');
      }
      resolve();
    }
    async function present(){
      await playVideoFrame(film);
      if(finished)return;
      state.pending=null;
      state.current=entry;
      film.style.opacity='1';
      sprite.classList.add('rank-win-visible');
      sprite.parentElement?.classList.toggle('rank-win-active',phase==='win');
      if(previous?.film.isConnected){
        if(previous.phase==='idle'){
          film.style.mixBlendMode='plus-lighter';
          const timing={duration:72,fill:'both'};
          const outgoing=previous.film.animate([{opacity:1},{opacity:0}],timing);
          fade=film.animate([{opacity:0},{opacity:1}],timing);
          outgoing.startTime=fade.startTime=document.timeline.currentTime;
          await fade.finished.catch(()=>{});
          outgoing.cancel();
          fade.cancel();
          film.style.mixBlendMode='';
        }
        previous.finish();
      }
    }
    state.pending=entry;
    film.addEventListener('ended',finish,{once:true});
    film.addEventListener('error',finish,{once:true});
    signal?.addEventListener('abort',finish,{once:true});
    film.src=url;
    sprite.append(film);
    timeout=setTimeout(finish,4000);
    present().then(()=>{
      if(finished)return;
      clearTimeout(timeout);
      if(!film.loop)timeout=setTimeout(finish,(film.duration+.4)*1000);
    },finish);
  });
}
