import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {hasPhase,playRankWins,playScatterWins,playSymbolPhase,prepareRanks,rankSprite,symbolName,winningRanks} from '../ranks.js';

class Node extends EventTarget {
  children=[];
  dataset={};
  style={setProperty(name,value){this[name]=value},removeProperty(name){delete this[name]}};
  classList=new Set();
  isConnected=true;
  constructor(){
    super();
    this.classList.remove=this.classList.delete;
    this.classList.toggle=(name,enabled)=>enabled?this.classList.add(name):this.classList.delete(name);
  }
  append(child){this.children.push(child);child.parentElement=this;}
  remove(){this.parentElement.children.splice(this.parentElement.children.indexOf(this),1);this.isConnected=false;}
  setAttribute(){}
  decode(){return Promise.resolve();}
  play(){return Promise.resolve();}
  pause(){}
  querySelector(selector){
    return this.children.find(child=>selector==='.rank-sprite' || (selector==='[data-rank="scatter"]'&&child.dataset.rank==='scatter'));
  }
}
globalThis.Image=Node;
globalThis.document={createElement:()=>new Node()};
globalThis.fetch=async url=>new Response(await readFile(new URL(url)));
const created=new Map();
URL.createObjectURL=blob=>{
  const url='blob:test-'+created.size;
  created.set(url,blob);
  return url;
};
URL.revokeObjectURL=()=>{};
await prepareRanks();

function cell(id){
  const el=new Node(),sprite=rankSprite(id);
  if(sprite)el.append(sprite);
  return el;
}
function webpLoop(view){
  for(let offset=12;offset+8<=view.byteLength;){
    const id=view.getUint32(offset);
    const length=view.getUint32(offset+4,true);
    if(id===0x414e494d) return view.getUint16(offset+12,true);
    offset+=8+length+(length%2);
  }
}

test('all confirmed static files match the provisional map and each premium symbol has a landing',()=>{
  for(const [id,name] of [['lantern','Roses'],['bull-skull','Sarcophagus'],['artifact','Grimoire'],['scatter','Scatter']]){
    assert.equal(symbolName(id),name);
    assert(rankSprite(id).children[0].src.endsWith(id==='scatter'?'/scatter-v8/static.png':'/landing/settled/'+name+'.png'));
    assert(hasPhase(id,'win'));
    assert(hasPhase(id,'impact'));
    assert.equal(hasPhase(id,'drop'),id==='scatter');
    assert(hasPhase(id,'idle'));
  }
});

test('premium idle uses an infinite WebP and abort restores the static image',async()=>{
  for(const id of ['lantern','bull-skull','artifact']){
    const sprite=cell(id).children[0];
    const png=sprite.children[0];
    const controller=new AbortController();
    const idle=playSymbolPhase(sprite,'idle',controller.signal);
    await Promise.resolve();
    assert(sprite.classList.has('rank-win-visible'));
    const clip=sprite.children[1];
    assert(clip.classList.has('rank-idle-clip'));
    const bytes=await created.get(clip.src).arrayBuffer();
    assert.equal(webpLoop(new DataView(bytes)),0);
    await playSymbolPhase(sprite,'idle',controller.signal);
    assert.equal(sprite.children[1],clip);
    controller.abort();
    await idle;
    assert.deepEqual(sprite.children,[png]);
  }
});

test('Grimoire wins play once per cell and the original PNG survives cancellation',async()=>{
  const cells=Array.from({length:15},(_,index)=>cell(index===3?'wild':'artifact'));
  const win={symbol:'artifact',line:0,count:5};
  assert.equal(winningRanks(cells,[[0,0,0,0,0]],[win,win]).size,4);
  const sprite=cells[0].children[0],png=sprite.children[0];
  const stop=new AbortController();
  const playing=playRankWins(cells,[[0,0,0,0,0]],[win,win],stop.signal);
  await Promise.resolve();
  assert.equal(sprite.children.length,2);
  assert(sprite.classList.has('rank-win-visible'));
  const blob=created.get(sprite.children[1].src);
  assert.equal(webpLoop(new DataView(await blob.arrayBuffer())),1);
  assert.equal(webpLoop(new DataView(await readFile(new URL('../assets/symbols/premium/Grimoire_win.webp',import.meta.url)).then(bytes=>Uint8Array.from(bytes).buffer))),0);
  stop.abort();
  await playing;
  assert.deepEqual(sprite.children,[png]);
  assert.equal(sprite.classList.has('rank-win-visible'),false);
});

test('Scatter phase uses raw positions and authoritative count, including a marker under Wild',async()=>{
  const board=[['scatter','a','a'],['a','scatter','a'],['a','a','scatter'],['a','a','a'],['a','a','a']];
  const cells=board.flat().map(id=>cell(id));
  const covered=cells[8];
  covered.marker='Wild ×4';
  const old=covered.children[0];
  await playScatterWins(cells,board,2);
  assert.equal(old.children.length,1);
  const playing=playScatterWins(cells,board,3);
  for(const index of [0,4,8]){
    const film=cells[index].children[0].children[1];
    assert.equal(film.loop,false);
    film.dispatchEvent(new Event('ended'));
  }
  await playing;
  assert.equal(covered.marker,'Wild ×4');
  assert.deepEqual(covered.children,[old]);
  assert.equal(old.children.length,1);
});

test('Scatter V8 idle retains one looping video until it is aborted',async()=>{
  const sprite=cell('scatter').children[0];
  const png=sprite.children[0];
  const stop=new AbortController();
  const playing=playSymbolPhase(sprite,'idle',stop.signal);
  const film=sprite.children[1];
  assert.equal(film.loop,true);
  assert.deepEqual(Buffer.from(await created.get(film.src).arrayBuffer()),
    await readFile(new URL('../assets/symbols/scatter-v8/idle.webm',import.meta.url)));
  await playSymbolPhase(sprite,'idle',stop.signal);
  assert.deepEqual(sprite.children,[png,film]);
  stop.abort();
  await playing;
  assert.deepEqual(sprite.children,[png]);
});
