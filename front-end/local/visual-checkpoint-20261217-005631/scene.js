const base = './assets/scene/';
async function video(path, loop = false) {
  const res = await fetch(base + path);
  if (!res.ok) throw Error('Could not load ' + path);
  const el = document.createElement('video');
  el.muted = true;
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
async function begin(el) {
  if (el.currentTime !== 0) {
    const sought = new Promise(resolve => el.addEventListener('seeked',resolve,{once:true}));
    el.currentTime = 0;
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
// Outside a handoff only the visible video runs. The compositor presents decoded
// frames directly. The isolated blend group preserves alpha at the silhouette.
function surface(id) {
  const host = document.getElementById(id);
  let current;
  return async function show(next, duration = 0) {
    next.style.opacity = '0';
    host.append(next);
    if (next instanceof HTMLVideoElement) await begin(next);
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
export async function prepareScene() {
  const plate = new Image();
  plate.src = base + 'frame-unlit.png';
  const [hall,frame,idle,appear,nod,staff,glow] = await Promise.all([
    video('playback/hall.mp4',true), video('playback/frame.webm',true),
    video('playback/idle.webm',true), video('playback/appear.webm'),
    video('playback/nod.webm'), video('playback/staff.webm'), video('glow.webm'), plate.decode()
  ]);
  const room = surface('hall'), castle = surface('frame'), actor = surface('character');
  async function actorReaction(clip) {
    await actor(clip,120);
    await ended(clip);
    await actor(idle,120);
  }
  async function castleReaction() {
    await castle(glow,110);
    await ended(glow);
    await castle(plate,200);
    await castle(frame,150);
  }
  let sequence = Promise.resolve();
  return {
    async start() {
      await Promise.all([room(hall),castle(frame),actor(appear)]);
      sequence = ended(appear).then(()=>actor(idle,120));
    },
    react(paid) {
      const reaction = sequence.then(async()=>{
        await castle(plate,200);
        await Promise.all([actorReaction(paid>=500?staff:nod),castleReaction()]);
      });
      sequence = reaction.catch(()=>{});
      return reaction;
    }
  };
}

