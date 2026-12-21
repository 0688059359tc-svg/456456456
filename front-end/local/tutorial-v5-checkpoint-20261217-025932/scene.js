const base = new URL('./assets/scene/',import.meta.url);
const vampires = 'vampires/Night_with_Vampires_';
const art = {
  still: 'vampires/game-frame.png',
  pulse: 'vampires/frame-win-pulse.mp4',
  curtain: vampires + 'V4_Column_1x3_Idle.webm',
  bloodIdle: vampires + 'V2_02_Blood_Border_Idle_Alpha.webm'
};

async function image(path) {
  const el = new Image();
  el.src = new URL(path,base).href;
  await el.decode();
  return el;
}

async function optional(path, load) {
  try {
    return await load(path);
  } catch {
    return null;
  }
}
async function video(path, loop = false) {
  const res = await fetch(new URL(path,base));
  if (!res.ok) throw Error('Could not load ' + path);
  const el = document.createElement('video');
  el.muted = true;
  el.defaultMuted = true;
  el.playsInline = true;
  el.preload = 'auto';
  el.loop = loop;
  const ready = new Promise((resolve, reject) => {
    el.addEventListener('loadeddata', resolve, {once:true});
    el.addEventListener('error', reject, {once:true});
  });
  el.src = URL.createObjectURL(await res.blob());
  await ready;
  return el;
}
async function begin(el, offset = 0) {
  if (Math.abs(el.currentTime-offset)>.005) {
    const sought = new Promise(resolve => el.addEventListener('seeked',resolve,{once:true}));
    el.currentTime = offset;
    await sought;
  }
  const frame = el.requestVideoFrameCallback
    ? new Promise(resolve => el.requestVideoFrameCallback(resolve))
    : new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  await el.play();
  await frame;
}
function ended(el) {
  if (el.ended) return Promise.resolve();
  return new Promise(resolve => el.addEventListener('ended',resolve,{once:true}));
}
function approachEnd(clip,lead) {
  if(clip.ended || clip.duration-clip.currentTime<=lead)return Promise.resolve();
  return new Promise(resolve=>{
    let frame;
    function ready(){
      if(frame!==undefined)clip.cancelVideoFrameCallback(frame);
      clip.removeEventListener('timeupdate',check);
      clip.removeEventListener('ended',ready);
      resolve();
    }
    function check(){
      if(clip.ended||clip.duration-clip.currentTime<=lead)ready();
      else if(clip.requestVideoFrameCallback)frame=clip.requestVideoFrameCallback(check);
    }
    clip.addEventListener('ended',ready,{once:true});
    if(clip.requestVideoFrameCallback)frame=clip.requestVideoFrameCallback(check);
    else clip.addEventListener('timeupdate',check);
  });
}
// Outside a handoff only the visible video runs. The compositor presents decoded
// frames directly. The isolated blend group preserves alpha at the silhouette.
function surface(id) {
  const host = document.getElementById(id);
  let current;
  return async function show(next, duration = 0, offset = 0) {
    next.style.opacity = '0';
    host.append(next);
    if (next instanceof HTMLVideoElement) await begin(next,offset);
    if (current && duration) {
      next.style.mixBlendMode = 'plus-lighter';
      const timing = {duration,easing:'ease-in-out',fill:'both'};
      const outgoing = current.animate([{opacity:1},{opacity:0}],timing);
      const incoming = next.animate([{opacity:0},{opacity:1}],timing);
      const start = document.timeline.currentTime;
      outgoing.startTime = incoming.startTime = start;
      await Promise.all([outgoing.finished,incoming.finished]);
      next.style.opacity = '1';
      current.style.opacity = '0';
      outgoing.cancel();
      incoming.cancel();
      next.style.mixBlendMode = '';
    } else {
      next.style.opacity = '1';
    }
    current?.pause?.();
    current?.remove();
    current = next;
  };
}
function columnEffects(field, curtain, blood) {
  const columns = new Map();
  function clear() {
    for (const effect of columns.values()) effect.remove();
    columns.clear();
  }
  function expand(column,row=0) {
    if (!curtain || !Number.isInteger(column) || column<0 || column>=5
      || !Number.isInteger(row) || row<0 || row>=3) return false;
    columns.get(column)?.remove();
    const layer = document.createElement('div');
    layer.className = 'column-effect';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = (column * 20) + '%';
    layer.style.setProperty('--curtain-row-offset',(row * 100 / 3) + '%');
    field.append(layer);
    const effect = {
      layer,
      remove() {
        for(const clip of layer.children)clip.pause();
        layer.remove();
      }
    };
    columns.set(column,effect);
    for(const [template,className] of [[curtain,'column-curtain'],[blood,'column-blood']]){
      if(!template)continue;
      const clip=template.cloneNode();
      clip.className=className;
      clip.muted=true;
      clip.loop=true;
      layer.append(clip);
      clip.play().catch(()=>{if(className==='column-curtain')effect.remove();else clip.remove()});
    }
    return layer;
  }
  function take(column) {
    const effect=columns.get(column);
    columns.delete(column);
    return effect;
  }
  return {expand,take,clear};
}

function paceIdle(clip) {
  // The source slows down at the end and again at the beginning. Treat these
  // intervals as one continuous region across the native loop.
  function update() {
    const distance = Math.min(clip.currentTime,clip.duration-clip.currentTime);
    const blend = Math.max(0,Math.min(1,(.86-distance)/.61));
    const rate=1+2.6*blend*blend*(3-2*blend);
    if(Math.abs(clip.playbackRate-rate)>.025)clip.playbackRate=rate;
  }
  if (clip.requestVideoFrameCallback) {
    function follow() {
      update();
      clip.requestVideoFrameCallback(follow);
    }
    clip.requestVideoFrameCallback(follow);
  } else clip.addEventListener('timeupdate',update);
  update();
}

export async function prepareScene() {
  const [hall,frame,pulse,curtain,bloodIdle,idle,appear,nod,staff] = await Promise.all([
    video('playback/hall.mp4',true), image(art.still), optional(art.pulse,video),
    optional(art.curtain,video), optional(art.bloodIdle,video),
    video('playback/idle.webm',true), video('playback/appear.webm'),
    video('playback/nod.webm'), video('playback/staff.webm')
  ]);
  paceIdle(idle);
  const effects = columnEffects(document.getElementById('field'),curtain,bloodIdle);
  const room = surface('hall'), castle = surface('frame'), actor = surface('character');
  async function backToIdle(previous) {
    await approachEnd(previous,.16);
    await actor(idle,130,Math.min(.36,idle.duration/4));
  }
  async function actorReaction(clip) {
    await actor(clip,125);
    await backToIdle(clip);
  }
  async function frameReaction() {
    if(!pulse)return;
    pulse.className='frame-pulse';
    const host=document.getElementById('frame');
    host.append(pulse);
    let fade;
    try{
      await begin(pulse);
      const duration=Math.max(1,(pulse.duration-pulse.currentTime)*1000);
      fade=pulse.animate([
        {opacity:0},{opacity:1,offset:.13},{opacity:1,offset:.86},{opacity:0}
      ],{duration,fill:'both'});
      await ended(pulse);
    }finally{
      fade?.cancel();
      pulse.pause();
      pulse.remove();
    }
  }
  let sequence = Promise.resolve();
  return {
    effects,
    async start() {
      await Promise.all([room(hall),castle(frame),actor(appear)]);
      sequence = backToIdle(appear);
    },
    react(paid) {
      const reaction = sequence.then(()=>Promise.all([actorReaction(paid>=500?staff:nod),frameReaction()]));
      sequence = reaction.catch(()=>{});
      return reaction;
    }
  };
}

