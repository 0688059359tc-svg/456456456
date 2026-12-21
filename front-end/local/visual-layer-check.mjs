import assert from 'node:assert/strict';
class Element extends EventTarget {
  style = {setProperty(name,value){this[name]=value}};
  children = [];
  currentTime = 0;
  duration = .005;
  ended = false;
  get isConnected(){return this.host ? this.host.isConnected : this.root}
  set src(url){this.url=url;queueMicrotask(()=>this.dispatchEvent(new Event('loadeddata')))}
  get src(){return this.url}
  append(el){this.children.push(el);el.host=this}
  remove(){if(this.host)this.host.children.splice(this.host.children.indexOf(this),1);this.host=null}
  setAttribute(){}
  pause(){clearTimeout(this.timer)}
  play(){
    this.ended=false;
    if(!this.loop)this.timer=setTimeout(()=>{this.ended=true;this.dispatchEvent(new Event('ended'))},15);
    if(this.className==='column-blood') phases.push(this.src);
    return Promise.resolve();
  }

  animate(){return {finished:Promise.resolve(),cancel(){}}}
  cloneNode(){const el=new Element();el.src=this.src;el.loop=this.loop;return el}
}
const phases=[];
let hasAssets=false;
const roots={};
globalThis.HTMLVideoElement=Element;
globalThis.Image=class extends Element{async decode(){if(!hasAssets&&this.src.includes('Crystals'))throw Error('not imported')}};
globalThis.document={getElementById(id){return roots[id]??=Object.assign(new Element(),{root:true})},createElement(){return new Element()},timeline:{currentTime:0}};
globalThis.fetch=async path=>({ok:hasAssets||!/Column_1x3|Blood_Border/.test(path),blob:async()=>path});
URL.createObjectURL=path=>String(path);
globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);
const {prepareScene}=await import('../scene.js');
let scene=await prepareScene();
await scene.start();
assert.match(roots.frame.children[0].src,/game-frame\.png$/);
scene.effects.expand(2,1);
assert.equal(roots.field.children.length,0);
await scene.react(500);
assert.equal(roots.frame.children.length,1);
hasAssets=true;
scene=await prepareScene();
roots.frame.children=[];
await scene.start();
assert.match(roots.frame.children[0].src,/game-frame\.png$/);
scene.effects.expand(2,1);
assert.equal(roots.field.children[0].style.left,'40%');
assert.equal(roots.field.children[0].style['--curtain-row-offset'],(100/3)+'%');
assert.deepEqual(phases.map(src=>src.match(/Blood_Border_(\w+)_Alpha/)[1]),['Idle']);
assert.equal(roots.field.children.length,1);
const outgoing=scene.effects.take(2);
assert(outgoing);
outgoing.remove();
assert.equal(roots.field.children.length,0);
scene.effects.expand(4);
scene.effects.clear();
assert.equal(roots.field.children.length,0);
console.log('Static frame, persistent curtain and idle-only blood passed');


