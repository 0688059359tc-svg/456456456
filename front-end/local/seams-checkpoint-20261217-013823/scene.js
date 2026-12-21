const base = './assets/scene/';
const vampires = 'vampires/Night_with_Vampires_';
const art = {
  still: vampires + 'Frame_No_Side_Crystals.png',
  pulse: vampires + 'Frame_Win_Pulse_Alpha.webm',
  curtain: vampires + 'V4_Column_1x3_Idle.webm',
  bloodIn: vampires + 'V2_01_Blood_Border_In_Alpha.webm',
  bloodIdle: vampires + 'V2_02_Blood_Border_Idle_Alpha.webm',
  bloodOut: vampires + 'V2_03_Blood_Border_Out_Alpha.webm'
};

async function image(path) {
  const el = new Image();
  el.src = base + path;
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
function columnEffects(field, curtain, blood) {
  const columns = new Map();
  function clear() {
    for (const effect of columns.values()) effect.remove();
    columns.clear();
  }
  function expand(column) {
    if (!curtain || column < 0 || column >= 5 || !Number.isInteger(column)) return;
    columns.get(column)?.remove();
    const layer = document.createElement('div');
    layer.className = 'column-effect';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = (column * 20) + '%';
    field.append(layer);
    let border, entrance = Promise.resolve();
    const track = curtain.cloneNode();
    track.loop = true;
    layer.append(track);
    const stop = clip => {
      clip?.pause();
      clip?.remove();
    };
    function borderPhase(template) {
      const next = template.cloneNode();
      next.className = 'column-blood';
      next.loop = template === blood.idle;
      layer.append(next);
      stop(border);
      border = next;
      return next.play().then(async () => {
        if (next.loop) return;
        let timeout;
        try {
          await Promise.race([
            ended(next),
            new Promise(resolve=>{timeout=setTimeout(resolve, Math.ceil(next.duration * 1000) + 500)})
          ]);
        } finally {
          clearTimeout(timeout);
        }
      }).catch(()=>stop(next));
    }
    const effect = {
      remove() {
        stop(track);
        stop(border);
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

export async function prepareScene() {
  const plate = new Image();
  plate.src = base + 'frame-unlit.png';
  const [hall,still,pulse,curtain,bloodIn,bloodIdle,bloodOut,idle,appear,nod,staff] = await Promise.all([
    video('playback/hall.mp4',true), optional(art.still,image), optional(art.pulse,video),
    optional(art.curtain,video), optional(art.bloodIn,video), optional(art.bloodIdle,video), optional(art.bloodOut,video),
    video('playback/idle.webm',true), video('playback/appear.webm'),
    video('playback/nod.webm'), video('playback/staff.webm')
  ]);
  const frame = still ?? await video('playback/frame.webm',true);
  const legacyGlow = !still && !pulse ? await video('glow.webm') : null;
  if (legacyGlow) await plate.decode();
  const effects = columnEffects(document.getElementById('field'), curtain,
    bloodIn && bloodIdle && bloodOut ? {enter:bloodIn,idle:bloodIdle,out:bloodOut} : null);
  const room = surface('hall'), castle = surface('frame'), actor = surface('character');
  async function actorReaction(clip) {
    await actor(clip,120);
    await ended(clip);
    await actor(idle,120);
  }
  async function castleReaction() {
    if (pulse) {
      const host = document.getElementById('frame');
      pulse.style.opacity = '0';
      host.append(pulse);
      try {
        await begin(pulse);
        pulse.style.opacity = '1';
        await ended(pulse);
      } finally {
        pulse.pause();
        pulse.remove();
      }
      return;
    }
    if (!legacyGlow) return;
    await castle(plate,200);
    await castle(legacyGlow,110);
    await ended(legacyGlow);
    await castle(plate,200);
    await castle(frame,150);
  }
  let sequence = Promise.resolve();
  return {
    effects,
    async start() {
      await Promise.all([room(hall),castle(frame),actor(appear)]);
      sequence = ended(appear).then(()=>actor(idle,120));
    },
    react(paid) {
      const reaction = sequence.then(async()=>{
        await Promise.all([actorReaction(paid>=500?staff:nod),castleReaction()]);
      });
      sequence = reaction.catch(()=>{});
      return reaction;
    }
  };
}

