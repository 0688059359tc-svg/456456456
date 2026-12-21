const base = new URL('./assets/scene/',import.meta.url);
const vampires = 'vampires/Night_with_Vampires_';
const art = {
  still: 'vampires/game-frame.png',
  curtain: vampires + 'V4_Column_1x3_Idle.webm',
  bloodIn: vampires + 'V2_01_Blood_Border_In_Alpha.webm',
  bloodIdle: vampires + 'V2_02_Blood_Border_Idle_Alpha.webm',
  bloodOut: vampires + 'V2_03_Blood_Border_Out_Alpha.webm'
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
function columnEffects(field, curtain, blood) {
  const columns = new Map();
  function clear() {
    for (const effect of columns.values()) effect.remove();
    columns.clear();
  }
  function expand(column) {
    if (!curtain || column < 0 || column >= 5 || !Number.isInteger(column)) return false;
    columns.get(column)?.remove();
    const layer = document.createElement('div');
    layer.className = 'column-effect';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = (column * 20) + '%';
    field.append(layer);
    let border, entrance = Promise.resolve();
    const track = curtain.cloneNode();
    track.muted = true;
    track.loop = true;
    layer.append(track);
    const stop = clip => {
      clip?.pause();
      clip?.remove();
    };
    async function borderPhase(template) {
      const next = template.cloneNode();
      next.muted = true;
      next.className = 'column-blood';
      next.loop = template === blood.idle;
      next.style.opacity = '0';
      layer.append(next);
      let timeout;
      try {
        // play() resolves after the browser has enough decoded data to start.
        // Hidden layers may not receive a compositor frame callback.
        await next.play();
        if(!layer.isConnected){stop(next);return;}
        next.style.opacity = '1';
        stop(border);
        border = next;
        if (next.loop) return;
        await Promise.race([
          ended(next),
          new Promise(resolve=>{timeout=setTimeout(resolve, Math.ceil(next.duration * 1000) + 500)})
        ]);
      }catch{stop(next)}
      finally{clearTimeout(timeout);}
    }
    const effect = {
      remove() {
        for(const clip of [...layer.children])stop(clip);
        layer.remove();
      },
      async finish() {
        await entrance;
        if (blood && layer.isConnected) await borderPhase(blood.out);
      }
    };
    columns.set(column,effect);
    track.play().catch(()=>effect.remove());
    if (blood) entrance = borderPhase(blood.enter).then(async () => {
      if (!layer.isConnected) return;
      await borderPhase(blood.idle);
      await new Promise(resolve=>setTimeout(resolve,100));
    });
    return true;
  }
  async function finish() {
    const active = [...columns.values()];
    await Promise.all(active.map(effect=>effect.finish()));
    for (const [column,effect] of columns) {
      if (active.includes(effect)) {
        effect.remove();
        columns.delete(column);
      }
    }
  }
  return {expand, finish, clear};
}

function paceIdle(clip) {
  // The source slows down at the end and again at the beginning. Treat these
  // intervals as one continuous region across the native loop.
  function update() {
    const distance = Math.min(clip.currentTime,clip.duration-clip.currentTime);
    const blend = Math.max(0,Math.min(1,(.64-distance)/.44));
    clip.playbackRate = 1+1.45*blend*blend*(3-2*blend);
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
  const [hall,frame,curtain,bloodIn,bloodIdle,bloodOut,idle,appear,nod,staff] = await Promise.all([
    video('playback/hall.mp4',true), image(art.still),
    optional(art.curtain,video), optional(art.bloodIn,video), optional(art.bloodIdle,video), optional(art.bloodOut,video),
    video('playback/idle.webm',true), video('playback/appear.webm'),
    video('playback/nod.webm'), video('playback/staff.webm')
  ]);
  paceIdle(idle);
  const effects = columnEffects(document.getElementById('field'), curtain,
    bloodIn && bloodIdle && bloodOut ? {enter:bloodIn,idle:bloodIdle,out:bloodOut} : null);
  const room = surface('hall'), castle = surface('frame'), actor = surface('character');
  async function actorReaction(clip) {
    await actor(clip,120);
    await ended(clip);
    await actor(idle,120);
  }
  let sequence = Promise.resolve();
  return {
    effects,
    async start() {
      await Promise.all([room(hall),castle(frame),actor(appear)]);
      sequence = ended(appear).then(()=>actor(idle,120));
    },
    react(paid) {
      const reaction = sequence.then(()=>actorReaction(paid>=500?staff:nod));
      sequence = reaction.catch(()=>{});
      return reaction;
    }
  };
}

