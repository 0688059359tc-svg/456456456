import {beforeVideoEnd,playVideoFrame} from './video-frame.js';

const assets=new URL('./assets/tutorial-v5/',import.meta.url);
const logo='Night_with_Vampires_Logo_Blood_V5_Enhanced';
const cards=['01_Crimson_Bonus','02_Vampire_Corruption','03_Max_Win'];
const preference=matchMedia('(prefers-reduced-motion: reduce)');
// Vertical positions of the lower frame edge measured from the 60 fps card clips.
const cardOffset={
  In:[-111,-109,-106,-102,-97,-92,-86,-79,-72,-64,-56,-49,-42,-37,-31,-25,-19,-15,-10,-7,-4,-1,2,4,5,5,5,5,5,5,4,4,3,2,2,1,0,0,0,0,0,0],
  Out:[0,0,1,1,1,0,-2,-3,-4,-6,-8,-10,-12,-15,-18,-21,-25,-28,-32,-37,-41,-46,-51,-56,-62,-68,-74,-81,-87,-87,-87,-87]
};
const endOf=video=>video.ended?Promise.resolve():new Promise(resolve=>{
  video.addEventListener('ended',resolve,{once:true});
  video.addEventListener('error',resolve,{once:true});
});

async function clipUrl(file) {
  const response=await fetch(new URL(file,assets));
  if(!response.ok)throw Error('Could not load '+file);
  return URL.createObjectURL(await response.blob());
}

async function loadTrack(name,isLogo=false){
  const prefix=isLogo?name:'cards/'+name;
  const phases=['In','Idle','Out'];
  const results=await Promise.allSettled(phases.map(phase=>clipUrl(isLogo&&phase==='Idle'
    ? 'Night_with_Vampires_Logo_Idle_V6.webm'
    : prefix+'_'+phase+(isLogo?'_Alpha':'')+'.webm')));
  const poster=new URL(prefix+(isLogo?'_Static_Anchor':'_Padded_Poster')+'.png',assets).href;
  const image=new Image();image.src=poster;
  await image.decode();
  return {poster,clips:Object.fromEntries(phases.map((phase,i)=>[phase,results[i].value]))};
}

function filmFor(url){
  const film=document.createElement('video');
  film.muted=true;film.defaultMuted=true;film.playsInline=true;
  film.preload='auto';film.src=url;
  return film;
}

function frameSurface(host){
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  const context=canvas.getContext('2d');
  const probe=document.createElement('canvas');
  probe.width=16;probe.height=32;
  const sample=probe.getContext('2d',{willReadFrequently:true});
  sample.globalCompositeOperation='copy';
  return {
    draw(video,phase,time){
      if(video.readyState<2)return false;
      const nearEnd=video.duration-time<.08;
      if((phase!=='In'&&time<.12)||(phase!=='Out'&&nearEnd)){
        sample.drawImage(video,0,0,16,32);
        const pixels=sample.getImageData(0,0,16,32).data;
        // A decoder may briefly return an empty surface at the switch or wrap.
        if(!pixels.some((value,index)=>index%4===3&&value>=128))return false;
      }
      const width=Math.max(1,Math.min(video.videoWidth,Math.round(host.clientWidth*devicePixelRatio)));
      const height=Math.max(1,Math.min(video.videoHeight,Math.round(host.clientHeight*devicePixelRatio)));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      context.globalCompositeOperation='copy';
      context.drawImage(video,0,0,width,height);
      if(!canvas.isConnected)host.append(canvas);
      return true;
    },
    remove(){canvas.remove();}
  };
}

function player(host,track,copy){
  let current,revision=0;
  const surface=frameSurface(host);
  const films=new Map();
  for(const [phase,url] of Object.entries(track.clips)){
    if(!url||preference.matches)continue;
    films.set(phase,filmFor(url));
  }
  let stopTracking=()=>{};
  function remove(){
    stopTracking();
    current?.pause?.();current?.remove();current=null;
    surface.remove();
  }
  function setCopy(offset,visible){
    if(!copy)return;
    copy.style.setProperty('--copy-offset',offset*100/249+'cqh');
    copy.style.opacity=String(visible);
  }
  function followFrames(video,phase){
    const offsets=cardOffset[phase];
    let frame,stopped=false;
    function update(time){
      if(!surface.draw(video,phase,time))return;
      if(!offsets){setCopy(0,1);return;}
      const index=Math.min(offsets.length-1,Math.floor(time*60+.01));
      setCopy(offsets[index],phase==='In'?Number(index>0):Number(index<29));
    }
    function follow(_,info){
      if(stopped)return;
      update(info?.mediaTime??video.currentTime);
      queue();
    }
    function queue(){
      frame=video.requestVideoFrameCallback?video.requestVideoFrameCallback(follow):requestAnimationFrame(follow);
    }
    update(video.currentTime);
    queue();
    stopTracking=()=>{
      stopped=true;
      if(video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
    };
  }
  function poster(){
    remove();
    const image=new Image();
    image.src=track.poster;image.alt='';
    host.append(image);current=image;
    setCopy(0,1);
  }
  async function switchTo(phase){
    const video=films.get(phase);
    if(!video)return false;
    const requested=++revision;
    video.dataset.tutorialPhase=phase;
    video.loop=phase==='Idle';video.style.opacity='0';
    host.append(video);
    try{
      if(video.currentTime){
        const seeked=new Promise(resolve=>video.addEventListener('seeked',resolve,{once:true}));
        video.currentTime=0;
        await seeked;
      }
      await playVideoFrame(video);
    }catch{
      video.remove();
      return false;
    }
    if(requested!==revision){
      video.pause();video.remove();
      return true;
    }
    const previous=current;
    stopTracking();
    video.style.visibility='visible';
    current=video;
    followFrames(video,phase);
    previous?.pause?.();previous?.remove();
    if(!video.loop){
      if(phase==='In')await beforeVideoEnd(video,.032);
      else await endOf(video);
      stopTracking();
      setCopy(0,Number(phase==='In'));
    }
    return true;
  }
  return {
    async enter(){
      setCopy(0,0);
      if(preference.matches){poster();return;}
      if(!await switchTo('In'))poster();
    },
    async idle(){
      if(!preference.matches&&!await switchTo('Idle')&&!current)poster();
    },
    async exit(){
      if(!preference.matches)await switchTo('Out');
      remove();
      setCopy(0,0);
    }
  };
}

function cardHitTest(items) {
  const pixel=document.createElement('canvas');
  pixel.width=pixel.height=1;
  const context=pixel.getContext('2d',{willReadFrequently:true});
  return (x,y)=>{
    for(const card of items){
      const media=[...card.querySelector('.tutorial-card-media').children].findLast(element=>element.style.opacity!=='0');
      if(!media||(media instanceof HTMLVideoElement&&media.readyState<2))continue;
      const width=media.videoWidth??media.naturalWidth??media.width;
      const height=media.videoHeight??media.naturalHeight??media.height;
      const box=media.getBoundingClientRect();
      if(!width||!height||x<box.left||x>=box.right||y<box.top||y>=box.bottom)continue;
      context.clearRect(0,0,1,1);
      context.drawImage(media,Math.floor((x-box.left)/box.width*width),
        Math.floor((y-box.top)/box.height*height),1,1,0,0,1,1);
      if(context.getImageData(0,0,1,1).data[3]>=32)return card;
    }
    return null;
  };
}

export async function prepareTutorial(config){
  const dialog=document.getElementById('tutorial');
  const stage=document.querySelector('.rf-stage');
  const items=[...dialog.querySelectorAll('.tutorial-card')];
  const button=dialog.querySelector('[data-tutorial-continue]');
  const count=value=>Intl.NumberFormat('en-US').format(value);
  const descriptions=[
    [['3 Scatters',count(config.free.normal)+' free spins'],['4+ Scatters',count(config.free.super)+' free spins']],
    [['Expanding Curtain','Covers its cell and those below.'],['Win Multiplier','Boosts lines that use it.']],
    [[count(config.cap/100)+'×','Your base bet in a single round.']]
  ];
  items.forEach((card,index)=>{
    const copy=card.querySelector('.tutorial-copy');
    for(const [label,description] of descriptions[index]){
      const paragraph=document.createElement('p');
      const heading=document.createElement('strong');
      heading.textContent=label;
      paragraph.append(heading,document.createTextNode(description));
      copy.append(paragraph);
    }
  });
  const [logoTrack,...cardTracks]=await Promise.all([loadTrack(logo,true),...cards.map(name=>loadTrack(name))]);
  const trainingLogo=player(dialog.querySelector('.tutorial-logo'),logoTrack);
  const gameLogo=player(document.querySelector('.game-logo'),logoTrack);
  const players=items.map((card,i)=>player(card.querySelector('.tutorial-card-media'),cardTracks[i],card.querySelector('.tutorial-copy')));
  const all=[trainingLogo,...players];
  const hit=cardHitTest(items);
  function highlight(card){
    for(const item of items)item.classList.toggle('tutorial-card-raised',item===card);
  }
  dialog.addEventListener('pointermove',event=>{
    if(dialog.dataset.phase==='idle'&&event.pointerType!=='touch')highlight(hit(event.clientX,event.clientY));
  });
  dialog.addEventListener('pointerleave',()=>highlight(null));
  let active=false;
  function dismissed(){
    return new Promise(resolve=>{
      const handler=event=>{
        if(event.type==='keydown'&&(event.repeat||['Tab','Shift','Control','Alt','Meta'].includes(event.key)))return;
        if(event.type==='pointerdown'&&hit(event.clientX,event.clientY))return;
        event.preventDefault();
        button.removeEventListener('click',handler);
        dialog.removeEventListener('pointerdown',handler);
        dialog.removeEventListener('keydown',handler);
        resolve();
      };
      button.addEventListener('click',handler);
      dialog.addEventListener('pointerdown',handler);
      dialog.addEventListener('keydown',handler);
    });
  }
  dialog.addEventListener('cancel',event=>event.preventDefault());
  async function open(){
    if(active)return;
    active=true;
    const previous=document.activeElement;
    stage.classList.add('tutorial-running');
    button.hidden=true;
    dialog.dataset.phase='enter';
    dialog.showModal();
    dialog.focus();
    try{
      const entrance=players.map(async(track,i)=>{
        if(!preference.matches)await new Promise(resolve=>setTimeout(resolve,[0,50,170][i]));
        await track.enter();
        void track.idle();
      });
      const logoEntrance=trainingLogo.enter().then(()=>{void trainingLogo.idle()});
      await Promise.all([logoEntrance,...entrance]);
      dialog.dataset.phase='idle';
      button.hidden=false;
      button.focus();
      await dismissed();
      highlight(null);
      button.hidden=true;
      dialog.dataset.phase='exit';
      await Promise.all(all.map(track=>track.exit()));
    }finally{
      dialog.close();
      stage.classList.remove('tutorial-running');
      active=false;
      previous?.focus();
    }
  }
  async function enterGameLogo(){
    await gameLogo.enter();
    await gameLogo.idle();
  }
  return {open,enterGameLogo};
}
