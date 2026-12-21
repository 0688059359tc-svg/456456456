const directory = new URL('./assets/symbols/ranks/',import.meta.url);
export const rankIds = Object.freeze(['10','a','j','k','q']);
const rankNames = new Map(rankIds.map(id=>[id,id.toUpperCase()]));
const clips = new Map();

function path(folder,file) {
  return new URL(folder+'/'+file,directory).href;
}

export async function prepareRanks() {
  await Promise.all([...rankNames].map(async ([id,name])=>{
    const idle = new Image();
    idle.src = path('idle',name+'.png');
    const response = await fetch(path('clips',name+'_win.webm'));
    if (!response.ok) throw Error('Could not load win animation for '+name);
    clips.set(id,URL.createObjectURL(await response.blob()));
    await idle.decode();
  }));
}

export function rankSprite(id) {
  const name = rankNames.get(id);
  if (!name) return null;
  const sprite = document.createElement('span');
  sprite.className = 'rank-sprite';
  sprite.dataset.rank = id;
  const image = document.createElement('img');
  image.src = path('idle',name+'.png');
  image.alt = '';
  image.draggable = false;
  sprite.append(image);
  return sprite;
}

export function winningRanks(cells,lines,wins) {
  const sprites = new Set();
  for (const win of wins) {
    const line = lines[win.line];
    if (!line || !rankNames.has(win.symbol)) continue;
    for (let column=0;column<win.count;column++) {
      const sprite = cells[column*3+line[column]]?.querySelector('.rank-sprite');
      if (sprite?.dataset.rank === win.symbol) sprites.add(sprite);
    }
  }
  return sprites;
}

export function playRankWins(cells,lines,wins,signal) {
  return Promise.all([...winningRanks(cells,lines,wins)].map(sprite=>play(sprite,signal)));
}

function play(sprite,signal) {
  const url = clips.get(sprite.dataset.rank);
  if (!url || signal?.aborted) return Promise.resolve();
  return new Promise(resolve=>{
    const clip = document.createElement('video');
    clip.className = 'rank-win-clip';
    clip.setAttribute('aria-hidden','true');
    clip.muted = true;
    clip.playsInline = true;
    const cell = sprite.parentElement;
    const timeout = setTimeout(finish,4000);
    let frame;
    function finish() {
      clearTimeout(timeout);
      if (frame !== undefined) clip.cancelVideoFrameCallback(frame);
      signal?.removeEventListener('abort',finish);
      clip.pause();
      clip.remove();
      sprite.classList.remove('rank-win-visible');
      cell?.classList.remove('rank-win-active');
      resolve();
    }
    function reveal() {
      if (!clip.isConnected) return;
      sprite.classList.add('rank-win-visible');
      cell?.classList.add('rank-win-active');
    }
    clip.addEventListener('ended',finish,{once:true});
    clip.addEventListener('error',finish,{once:true});
    signal?.addEventListener('abort',finish,{once:true});
    clip.src = url;
    sprite.append(clip);
    if (clip.requestVideoFrameCallback) frame = clip.requestVideoFrameCallback(()=>{
      frame = undefined;
      reveal();
    });
    else clip.addEventListener('playing',reveal,{once:true});
    clip.play().catch(finish);
  });
}
