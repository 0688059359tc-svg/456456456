import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGameplayFx} from '../gameplay-fx.js';

class Element extends EventTarget {
  children=[];
  dataset={};
  style={setProperty(name,value){this[name]=value;}};
  get isConnected(){return Boolean(this.parent);}
  append(child){this.children.push(child);child.parent=this;}
  remove(){
    const siblings=this.parent.children;
    siblings.splice(siblings.indexOf(this),1);
    this.parent=null;
  }
  setAttribute(){}
  play(){this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;}
  animate(){return {finished:Promise.resolve(),cancel(){}};}
}

const preference=Object.assign(new EventTarget(),{matches:false});
globalThis.matchMedia=()=>preference;
globalThis.document={hidden:false,timeline:{currentTime:0},createElement:()=>new Element()};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const board=[['a','scatter','a'],['scatter','a','a'],['a','a','a'],['a','a','scatter'],['a','a','a']];
const sequence=name=>[`${name}-in`,`${name}-idle`,`${name}-out`];
const allMedia={edges:sequence('edges'),anticipation:sequence('column'),scatter:sequence('scatter'),
  pool:sequence('pool'),contact:['contact'],impact:['impact']};
const effects=(field,name)=>field.children.filter(layer=>layer.className.endsWith(`-${name}`));
const ended=clip=>clip.dispatchEvent(new Event('ended'));

test('spin keeps the edge layer through its loop and anticipates only after two landed Scatters',async()=>{
  const field=new Element();
  const fx=createGameplayFx(field,allMedia);
  const spin=fx.spin();
  await settle();
  const edge=effects(field,'edges')[0];
  const inClip=edge.children[0];
  ended(inClip);
  assert.equal(inClip.style.opacity,'1');
  await settle();
  assert.equal(edge.children.length,1);
  assert.equal(edge.children[0].src,'edges-idle');
  assert(edge.children[0].loop);
  spin.land(board,0);
  assert.equal(effects(field,'anticipation').length,0);
  assert.equal(effects(field,'impact')[0].style['--fx-row'],1);
  spin.land(board,1);
  assert.deepEqual(effects(field,'anticipation').map(layer=>layer.style['--fx-column']),[2,3,4]);
  assert.equal(effects(field,'pool').length,2);
  spin.stop();
  await settle();
  assert.equal(edge.children[0].src,'edges-out');
  ended(edge.children[0]);
  assert.equal(effects(field,'edges').length,0);
  fx.clear();
  assert.equal(field.children.length,0);
});

test('Scatter win FX respects authoritative count and visible positions, then releases its layers',async()=>{
  const field=new Element();
  const fx=createGameplayFx(field,allMedia);
  const cells=board.flat().map((id,index)=>({querySelector:()=>id==='scatter'&&index!==3}));
  fx.scatter(board,cells,2);
  assert.equal(field.children.length,0);
  const end=fx.scatter(board,cells,3);
  assert.deepEqual(effects(field,'scatter').map(layer=>[layer.style['--fx-column'],layer.style['--fx-row']]),[[0,1],[3,2]]);
  end();
  await settle();
  for(const layer of [...field.children]){
    assert.equal(layer.children[0].src,'scatter-out');
    ended(layer.children[0]);
  }
  assert.equal(field.children.length,0);
});
