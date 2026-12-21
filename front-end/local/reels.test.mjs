import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';
import {createReels} from '../reels.js';

class Element {
  children = [];
  style = {};
  classList = new Set();
  setAttribute() {}
  cloneNode() { return Object.assign(new Element(),{textContent:this.textContent}); }
  append(node) { this.children.push(node); node.parent = this; }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this),1); }
}

const board = Array.from({length:5},(_,col)=>Array.from({length:3},(_,row)=>'result-'+col+'-'+row));
function setup(reduced = false) {
  const field = new Element();
  field.classList.remove = field.classList.delete;
  const cells = Array.from({length:15},()=>Object.assign(new Element(),{textContent:'old'}));
  const motion = Object.assign(new EventTarget(),{matches:reduced});
  const animations = [];
  const commits = [];
  Element.prototype.animate = function(frames,timing) {
    const {promise,resolve,reject} = Promise.withResolvers();
    const animation = {
      frames,timing,finished:promise,resolve,cancelled:false,
      cancel(){this.cancelled=true;reject(new DOMException('cancelled','AbortError'));}
    };
    animations.push(animation);
    return animation;
  };
  globalThis.document = {createElement:()=>new Element(),hidden:false};
  const paint = (el,id)=>{el.textContent=id;};
  const reels = createReels(field,cells,out=>{
    commits.push(out);
    out.flat().forEach((id,index)=>paint(cells[index],id));
  },paint,motion);
  return {field,cells,reels,animations,commits,motion};
}
function assertLanded({cells,field}, expected = board) {
  assert.deepEqual(cells.map(cell=>cell.textContent),expected.flat());
  assert.equal(field.children.length,0);
  assert.equal(field.classList.has('reels-moving'),false);
}

test('five strips land the three authoritative symbols in their exact cells', async ()=>{
  const state = setup();
  const round = state.reels.reveal(board);
  const [overlay] = state.field.children;
  assert.equal(overlay.children.length,5);
  assert.deepEqual(state.cells.map(cell=>cell.textContent),board.flat());
  for(const [i,viewport] of overlay.children.entries()) {
    const [strip] = viewport.children;
    assert(strip.children.slice(0,3).every(cell=>!cell.textContent));
    assert.equal(strip.children.at(-1).textContent,'old');
    const {frames,timing} = state.animations[i*4];
    assert.equal(timing.delay,i*52);
    assert.equal(frames.at(-1).transform,'translateY(0%)');
    const y = frames.map(f=>Number(f.transform.match(/-?[\d.]+/)[0]));
    assert(y[1]-y[0]<y[31]-y[30]);
    assert(y[60]-y[59]<y[31]-y[30]);
    assert.equal(state.animations[i*4+1].frames.at(-1).top,'0%');
  }
  state.animations.forEach(animation=>animation.resolve());
  await round;
  assertLanded(state);
});

test('skip cancels every strip and commits the board exactly once', async ()=>{
  const state = setup();
  const round = state.reels.reveal(board,{speed:2});
  assert(state.animations[0].timing.duration<400);
  state.reels.skip();
  await round;
  assert(state.animations.every(animation=>animation.cancelled));
  assert.equal(state.commits.length,1);
  assertLanded(state);
});

test('reduced motion and immediate playback bypass animation', async ()=>{
  for(const [reduced,immediate] of [[true,false],[false,true]]) {
    const state=setup(reduced);
    await state.reels.reveal(board,{immediate});
    assert.equal(state.animations.length,0);
    assertLanded(state);
  }
});

test('restarting leaves only the new strip set and never restores an obsolete result', async ()=>{
  const state = setup();
  const next = board.map(col=>col.toReversed());
  const first = state.reels.reveal(board);
  const second = state.reels.reveal(next);
  assert.equal(state.field.children.length,1);
  assert(state.animations.slice(0,20).every(animation=>animation.cancelled));
  state.animations.slice(20).forEach(animation=>animation.resolve());
  await Promise.all([first,second]);
  assertLanded(state,next);
});

test('actual playback boards the curtain with the symbols and keeps it after payout', async ()=>{
  const state=setup();
  const expanded=[];
  const source=readFileSync(new URL('../game.js',import.meta.url),'utf8');
  const playback=source.slice(source.indexOf('async function playback('),source.indexOf('async function spin('));
  const run=vm.runInNewContext(playback+'\nplayback',{
    state:{speed:0},
    prepareSymbolMotion:()=>new AbortController().signal,startSymbolMotion(){},
    payoutCents:()=>0,wallet(){},skip:false,wait:async()=>{},reels:state.reels,gameplayFx:null,
    drawCell(index,id){state.cells[index].textContent=id;},
    scene:{effects:{clear(){},take(){},expand(column){
      assert.equal(state.field.classList.has('reels-moving'),true);
      expanded.push(column);
    }}}
  });
  const finished=run({balance:0,bet:1,round:{payoutMultiplier:0,events:[
    {type:'BOARD_REVEAL',raw:board},{type:'CURTAIN_EXPAND',c:2,row:1,mult:2},
    {type:'TOTAL_WIN_UPDATE',paid:0,total:0}
  ]}});
  state.animations.slice(0,19).forEach(animation=>animation.resolve());
  await Promise.resolve();
  assert.deepEqual(expanded,[2]);
  state.animations[19].resolve();
  await finished;
  assert.deepEqual(expanded,[2]);
  assert.equal(state.cells[7].textContent,'curtain');
  assert.equal(state.cells[8].textContent,'curtain');
});

