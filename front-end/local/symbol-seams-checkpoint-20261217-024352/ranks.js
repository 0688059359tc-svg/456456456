const directory = new URL('./assets/symbols/',import.meta.url);
export const rankIds = Object.freeze(['10','a','j','k','q']);
const phases = {drop:null, impact:null, idle:null};
const landing = name=>({
  file:'landing/'+name+'_landing.webp',still:'landing/settled/'+name+'.png',width:100,handoff:55
});
const symbols = new Map(rankIds.map(id=>[id,{
  image:'ranks/idle/'+id.toUpperCase()+'.png',...phases,
  impact:landing(id.toUpperCase()),
  win:{file:'ranks/clips/'+id.toUpperCase()+'_win.webp',width:175,handoff:65}
}]));
// Provisional art mapping. The underlying IDs, payout order and events stay intact.
for (const [id,name,width] of [
  ['lantern','Roses',175],['bull-skull','Sarcophagus',175],
  ['artifact','Grimoire',175],['scatter','Scatter',100]
]) {
  symbols.set(id,{name,image:'premium/'+name+'.png',...phases,
    impact:landing(name),
    idle:id==='scatter'?null:{file:'premium/'+name+'_idle.webp',width:100,handoff:65},
    win:{file:'premium/'+name+'_win.webp',width,handoff:65}});
}
const clips = new Map();
const running = new WeakMap();
export const symbolName = id => symbols.get(id)?.name;
export const reelArtIds = Object.freeze([...rankIds,'lantern','bull-skull','artifact']);

function path(file) {
  return new URL(file,directory).href;
}

export async function prepareRanks() {
  await Promise.all([...symbols.values()].map(async symbol=>{
    const idle = new Image();
    idle.src = path(symbol.image);
    const settled = new Image();
    settled.src = path(symbol.impact.still);
    const animations = ['drop','impact','idle','win'].filter(phase=>symbol[phase]);
    await Promise.all([idle.decode(),settled.decode(),...animations.map(async phase=>{
      const animation = symbol[phase];
      const response = await fetch(path(animation.file));
      if (!response.ok) throw Error('Could not load '+animation.file);
      const data = await response.blob();
      clips.set(animation.file, animation.file.endsWith('.webp')
        ? await prepareWebP(data,phase==='idle') : {url:URL.createObjectURL(data)});
    })]);
  }));
}

async function prepareWebP(blob,loop) {
  const bytes = await blob.arrayBuffer();
  const view = new DataView(bytes);
  if(view.getUint32(0)!==0x52494646 || view.getUint32(8)!==0x57454250) throw Error('Invalid WebP header');
  let animationHeader = -1, duration = 0, lastFrameDuration = 0;
  for(let offset=12;offset+8<=view.byteLength;){
    const tag=view.getUint32(offset);
    const length=view.getUint32(offset+4,true);
    const data=offset+8;
    if(data+length>view.byteLength) throw Error('Invalid WebP chunk');
    if(tag===0x414e494d && length>=6)animationHeader=data;
    if(tag===0x414e4d46 && length>=16){
      lastFrameDuration=view.getUint32(data+12,true)&0xffffff;
      duration+=lastFrameDuration;
    }
    offset=data+length+(length%2);
  }
  if(animationHeader<0||duration<=0)throw Error('Expected animated WebP');
  // The original loops indefinitely. Keep it byte-identical on disk and set one
  // iteration only in the browser copy used for playback.
  view.setUint16(animationHeader+4,loop?0:1,true);
  return {data:new Blob([bytes],{type:'image/webp'}),duration,lastFrameDuration};
}

export function rankSprite(id) {
  const symbol = symbols.get(id);
  if (!symbol) return null;
  const sprite = document.createElement('span');
  sprite.className = 'rank-sprite';
  sprite.dataset.rank = id;
  const image = document.createElement('img');
  image.src = path(symbol.image);
  image.alt = '';
  image.draggable = false;
  sprite.append(image);
  return sprite;
}

export function winningRanks(cells,lines,wins) {
  const sprites = new Set();
  for (const win of wins) {
    const line = lines[win.line];
    if (!line || !symbols.get(win.symbol)?.win || win.symbol==='scatter') continue;
    for (let column=0;column<win.count;column++) {
      const sprite = cells[column*3+line[column]]?.querySelector('.rank-sprite');
      if (sprite?.dataset.rank === win.symbol) sprites.add(sprite);
    }
  }
  return sprites;
}

export function playRankWins(cells,lines,wins,signal) {
  return Promise.all([...winningRanks(cells,lines,wins)].map(sprite=>playSymbolPhase(sprite,'win',signal)));
}

export function playScatterWins(cells,board,count,signal) {
  const indexes = board.flat().flatMap((id,index)=>id==='scatter'?[index]:[]);
  if (indexes.length !== count) return Promise.resolve();
  return Promise.all(indexes.map(index=>{
    const sprite=cells[index]?.querySelector('[data-rank="scatter"]');
    return playSymbolPhase(sprite,'win',signal);
  }));
}

export function hasPhase(id,phase) {
  return Boolean(symbols.get(id)?.[phase]);
}
export function stopSymbolMotion(sprite) {
  if (sprite) running.get(sprite)?.finish();
}

export function playSymbolPhase(sprite,phase,signal) {
  const animation = symbols.get(sprite?.dataset.rank)?.[phase];
  const asset = animation && clips.get(animation.file);
  if (!asset || signal?.aborted) return Promise.resolve();
  const prior = running.get(sprite);
  if (prior?.phase==='win' && phase!=='win') return Promise.resolve();
  if (prior?.phase==='impact' && phase==='idle') return Promise.resolve();
  if (prior?.phase==='idle' && phase==='idle') return Promise.resolve();
  prior?.finish();
  return new Promise(resolve=>{
    const clip = document.createElement(asset.data?'img':'video');
    clip.className = 'rank-win-clip';
    if(phase==='impact')clip.classList.add('rank-landing-clip');
    if(phase==='idle')clip.classList.add('rank-idle-clip');
    clip.style.width = animation.width+'%';
    clip.setAttribute('aria-hidden','true');
    clip.muted = true;
    clip.playsInline = true;
    clip.loop = phase==='idle';
    const cell = sprite.parentElement;
    let timeout = setTimeout(finish,Math.max(4000,(asset.duration??0)+500)), outro, frame, objectUrl, finished=false;
    if(animation.handoff)sprite.style.setProperty('--rank-handoff',animation.handoff+'ms');
    function finish() {
      if(finished)return;
      finished=true;
      clearTimeout(timeout);
      clearTimeout(outro);
      if (frame !== undefined) clip.cancelVideoFrameCallback(frame);
      signal?.removeEventListener('abort',finish);
      clip.pause?.();
      clip.remove();
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      running.delete(sprite);
      sprite.classList.remove('rank-win-visible');
      if(phase==='impact')sprite.classList.remove('rank-impact-restored');
      if(animation.handoff)sprite.style.removeProperty('--rank-handoff');
      if(phase==='win')cell?.classList.remove('rank-win-active');
      resolve();
    }
    function reveal() {
      if (!clip.isConnected) return;
      sprite.classList.add('rank-win-visible');
      if(phase==='win')cell?.classList.add('rank-win-active');
      if(asset.data || phase==='idle'){
        clearTimeout(timeout);
        if(phase!=='idle'){
          if(phase==='impact'){
            timeout=setTimeout(restoreImpact,asset.duration-asset.lastFrameDuration/2);
          }else{
            if(animation.handoff)outro=setTimeout(()=>sprite.classList.remove('rank-win-visible'),
              Math.max(0,asset.duration-animation.handoff-24));
            timeout=setTimeout(finish,asset.duration);
          }
        }
      }
    }
    async function restoreImpact(){
      const still=sprite.firstElementChild;
      still.src=path(animation.still);
      try {await still.decode();} catch {still.src=path(symbols.get(sprite.dataset.rank).image);}
      if(finished)return;
      // Swap both layers on one paint after decoding the exact terminal frame.
      sprite.classList.add('rank-impact-restored');
      timeout=setTimeout(finish,34);
    }
    clip.addEventListener('ended',finish,{once:true});
    clip.addEventListener('error',finish,{once:true});
    signal?.addEventListener('abort',finish,{once:true});
    running.set(sprite,{phase,finish});
    if(asset.data)objectUrl=URL.createObjectURL(asset.data);
    clip.src = objectUrl??asset.url;
    sprite.append(clip);
    if(asset.data){clip.decode().then(reveal,finish);return;}
    if (clip.requestVideoFrameCallback) frame = clip.requestVideoFrameCallback(()=>{
      frame = undefined;
      reveal();
    });
    else clip.addEventListener('playing',reveal,{once:true});
    clip.play().catch(finish);
  });
}
