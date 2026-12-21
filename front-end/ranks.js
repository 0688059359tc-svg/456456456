import {playScatterFilm,stopScatter} from './scatter-player.js';
const directory = new URL('./assets/symbols/',import.meta.url);
export const rankIds = Object.freeze(['10','a','j','k','q']);
const phases = {drop:null, impact:null, idle:null};
const stillPath = name=>'landing/settled/'+name+'.png';
const landing = name=>({
  file:'landing/'+name+'_landing.webp',width:100,endpoint:'landing/settled/'+name+'.webp'
});
const seamless = (file,name,width=100)=>({
  file,width,endpoint:'landing/settled/'+name+(width===175?'_896':'')+'.webp'
});
const symbols = new Map(rankIds.map(id=>[id,{
  image:stillPath(id.toUpperCase()),...phases,
  impact:landing(id.toUpperCase()),
  win:seamless('ranks/clips/'+id.toUpperCase()+'_win.webp',id.toUpperCase(),175)
}]));
// Provisional art mapping. The underlying IDs, payout order and events stay intact.
for (const [id,name,width] of [
  ['lantern','Roses',175],['bull-skull','Sarcophagus',175],
  ['artifact','Grimoire',175]
]) {
  symbols.set(id,{name,image:stillPath(name),...phases,
    impact:landing(name),
    idle:seamless('premium/'+name+'_idle.webp',name),
    win:seamless('premium/'+name+'_win.webp',name,width)});
}
symbols.set('scatter',{name:'Scatter',image:'scatter-v8/static.png',
  ...Object.fromEntries(['drop','impact','idle','win'].map(phase=>[phase,{file:'scatter-v8/'+phase+'.webm'}]))
});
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
    const animations = ['drop','impact','idle','win'].filter(phase=>symbol[phase]);
    const endpoints=new Map();
    await Promise.all([idle.decode(),...animations.map(async phase=>{
      const animation = symbol[phase];
      const response = await fetch(path(animation.file));
      if (!response.ok) throw Error('Could not load '+animation.file);
      const data = await response.blob();
      if(animation.endpoint&&!endpoints.has(animation.endpoint)){
        endpoints.set(animation.endpoint,fetch(path(animation.endpoint)).then(result=>{
          if(!result.ok)throw Error('Could not load '+animation.endpoint);
          return result.arrayBuffer();
        }));
      }
      const endpoint=await endpoints.get(animation.endpoint);
      clips.set(animation.file, animation.file.endsWith('.webp')
        ? await prepareWebP(data,phase,endpoint) : {url:URL.createObjectURL(data)});
    })]);
  }));
}

function webpChunks(bytes) {
  const view = new DataView(bytes);
  if(view.getUint32(0)!==0x52494646 || view.getUint32(8)!==0x57454250) throw Error('Invalid WebP header');
  const chunks=[];
  for(let offset=12;offset+8<=view.byteLength;){
    const tag=view.getUint32(offset);
    const length=view.getUint32(offset+4,true);
    const data=offset+8;
    const end=data+length+(length%2);
    if(end>view.byteLength) throw Error('Invalid WebP chunk');
    chunks.push({tag,data,length,bytes:new Uint8Array(bytes,offset,end-offset)});
    offset=end;
  }
  return {view,chunks};
}

async function prepareWebP(blob,phase,endpoint) {
  const bytes=await blob.arrayBuffer();
  const {view,chunks}=webpChunks(bytes);
  const animation=chunks.find(chunk=>chunk.tag===0x414e494d);
  const frames=chunks.filter(chunk=>chunk.tag===0x414e4d46);
  if(!animation||!frames.length)throw Error('Expected animated WebP');
  const durationOf=frame=>view.getUint32(frame.data+12,true)&0xffffff;
  const duration=frames.reduce((sum,frame)=>sum+durationOf(frame),0);
  const loop=phase==='idle',last=frames.at(-1);
  view.setUint16(animation.data+4,loop?0:1,true);
  if(endpoint){
    const frameImage=webpChunks(endpoint);
    const lossless=frameImage.chunks.find(chunk=>chunk.tag===0x5650384c);
    const canvas=chunks.find(chunk=>chunk.tag===0x56503858);
    if(!lossless||!canvas)throw Error('Expected lossless endpoint and animated canvas');
    const packed=frameImage.view.getUint32(lossless.data+1,true);
    const width=(packed&0x3fff)+1, height=((packed>>>14)&0x3fff)+1;
    if(width!==1+(view.getUint32(canvas.data+4,true)&0xffffff)
      ||height!==1+(view.getUint32(canvas.data+7,true)&0xffffff))throw Error('Endpoint canvas mismatch');
    for(const frame of new Set(phase==='impact'?[last]:[frames[0],last])){
      const header=new Uint8Array(24), data=new DataView(header.buffer);
      data.setUint32(0,0x414e4d46);
      data.setUint32(4,16+lossless.bytes.length,true);
      data.setUint32(14,width-1,true);
      data.setUint32(17,height-1,true);
      // A delayed main thread can still hand off from the exact terminal pose.
      data.setUint32(20,durationOf(frame)+(frame===last&&!loop?1500:0),true);
      header[23]=2; // No blending. The endpoint replaces the entire canvas.
      frame.bytes=new Uint8Array(header.length+lossless.bytes.length);
      frame.bytes.set(header);
      frame.bytes.set(lossless.bytes,header.length);
    }
  }
  const header=new Uint8Array(bytes.slice(0,12));
  new DataView(header.buffer).setUint32(4,4+chunks.reduce((sum,chunk)=>sum+chunk.bytes.length,0),true);
  return {data:new Blob([header,...chunks.map(chunk=>chunk.bytes)],{type:'image/webp'}),duration};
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
  if(sprite?.dataset.rank==='scatter')stopScatter(sprite);
  if (sprite) running.get(sprite)?.finish();
}

export function playSymbolPhase(sprite,phase,signal) {
  const animation = symbols.get(sprite?.dataset.rank)?.[phase];
  const asset = animation && clips.get(animation.file);
  if (!asset || signal?.aborted) return Promise.resolve();
  if(sprite.dataset.rank==='scatter')return playScatterFilm(sprite,phase,asset.url,signal);
  const prior = running.get(sprite);
  if (prior?.phase==='win' && phase!=='win') return Promise.resolve();
  if (prior?.phase==='impact' && phase==='idle') return Promise.resolve();
  if (prior?.phase==='idle' && phase==='idle') return Promise.resolve();
  let outgoing=prior;
  return new Promise(resolve=>{
    const clip = document.createElement(asset.data?'img':'video');
    clip.className = 'rank-win-clip';
    if(phase==='impact')clip.classList.add('rank-landing-clip');
    if(phase==='idle')clip.classList.add('rank-idle-clip');
    clip.style.width = animation.width+'%';
    clip.style.opacity='0';
    clip.setAttribute('aria-hidden','true');
    clip.muted = true;
    clip.playsInline = true;
    clip.loop = phase==='idle';
    const cell = sprite.parentElement;
    const entry={phase,finish,visible:false};
    let timeout = setTimeout(finish,Math.max(4000,(asset.duration??0)+500)), frame, paint, objectUrl, finished=false;
    function finish() {
      if(finished)return;
      finished=true;
      clearTimeout(timeout);
      if(paint!==undefined)cancelAnimationFrame(paint);
      if (frame !== undefined) clip.cancelVideoFrameCallback(frame);
      signal?.removeEventListener('abort',finish);
      clip.pause?.();
      clip.remove();
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      outgoing?.finish();
      outgoing=null;
      const active=running.get(sprite);
      if(active===entry)running.delete(sprite);
      if(active===entry||!active?.visible){
        sprite.classList.remove('rank-win-visible');
        sprite.classList.remove('rank-impact-restored');
        cell?.classList.remove('rank-win-active');
      }
      resolve();
    }
    function reveal() {
      if (!clip.isConnected) return;
      entry.visible=true;
      outgoing?.finish();
      outgoing=null;
      sprite.classList.remove('rank-impact-restored');
      if(phase!=='win')cell?.classList.remove('rank-win-active');
      clip.style.opacity='';
      sprite.classList.add('rank-win-visible');
      if(phase==='win')cell?.classList.add('rank-win-active');
      if(asset.data || phase==='idle'){
        clearTimeout(timeout);
        if(phase!=='idle'){
          timeout=setTimeout(phase==='impact'?restoreImpact:finish,asset.duration);
        }
      }
    }
    function restoreImpact(){
      // Both layers already contain the same decoded terminal frame.
      sprite.classList.add('rank-impact-restored');
      if(typeof requestAnimationFrame==='function'){
        paint=requestAnimationFrame(()=>{paint=requestAnimationFrame(finish)});
        timeout=setTimeout(finish,180);
      }else timeout=setTimeout(finish,34);
    }
    clip.addEventListener('ended',finish,{once:true});
    clip.addEventListener('error',finish,{once:true});
    signal?.addEventListener('abort',finish,{once:true});
    running.set(sprite,entry);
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
