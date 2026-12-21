import assert from 'node:assert/strict';
import {test} from 'node:test';
import {baseRoundWin,createTotalWin,createTutorial} from '../presentation.js';

function fixture() {
  const children=new Map();
  const dialog=Object.assign(new EventTarget(),{
    open:false,
    querySelector(selector){
      if(!children.has(selector))children.set(selector,{focus(){this.focused=true}});
      return children.get(selector);
    },
    showModal(){this.open=true},
    close(){this.open=false;this.dispatchEvent(new Event('close'))},
    animate(){
      const {promise,resolve}=Promise.withResolvers();
      this.endAnimation=resolve;
      return {finished:promise,cancel:resolve};
    }
  });
  const motion=Object.assign(new EventTarget(),{matches:false});
  return {dialog,motion,element:selector=>dialog.querySelector(selector)};
}
let frames,frameID;
globalThis.requestAnimationFrame=fn=>{frames.set(++frameID,fn);return frameID};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
globalThis.document={activeElement:{focus(){}}};
function resetFrames(){frames=new Map();frameID=0;}
const format=cents=>'$'+(cents/100).toFixed(2);

test('tutorial shows once, goes back and forward, and restores the opener',async()=>{
  const {dialog,element}=fixture();
  const flags=new Map();
  const tutorial=createTutorial(dialog,{getItem:key=>flags.get(key),setItem:(key,value)=>flags.set(key,value)});
  const first=tutorial.firstVisit();
  assert.equal(element('h2').textContent,'The reels');
  assert(element('h2').focused);
  assert(element('[data-lesson-back]').disabled);
  element('[data-lesson-next]').onclick();
  assert.equal(element('h2').textContent,'Symbols');
  element('[data-lesson-back]').onclick();
  assert.equal(element('h2').textContent,'The reels');
  element('[data-lesson-next]').onclick();
  element('[data-lesson-next]').onclick();
  assert.equal(element('h2').textContent,'The curtain');
  element('[data-lesson-next]').onclick();
  await first;
  await tutorial.firstVisit();
  assert.equal(dialog.open,false);
  const opener={focus(){this.restored=true}};
  const repeat=tutorial.open(opener);
  element('[data-lesson-close]').onclick();
  await repeat;
  assert(opener.restored);
});

test('first action snaps to exact amount, second closes after exit',async()=>{
  resetFrames();
  const {dialog,motion,element}=fixture();
  const win=createTotalWin(dialog,motion);
  const shown=win.show(900002,format);
  dialog.endAnimation();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(frames.size,1);
  element('[data-total-continue]').onclick();
  assert.equal(element('[data-total-value]').textContent,'$9000.02');
  assert.equal(element('[data-total-announcement]').textContent,'Total win $9000.02');
  assert.equal(frames.size,0);
  assert(dialog.open);
  dialog.dispatchEvent(new Event('cancel',{cancelable:true}));
  assert(dialog.open);
  dialog.endAnimation();
  await shown;
  assert.equal(dialog.open,false);
});

test('natural counting reaches and holds the exact amount',async()=>{
  resetFrames();
  const {dialog,motion,element}=fixture();
  const win=createTotalWin(dialog,motion);
  const done=win.show(185,format);
  dialog.endAnimation();
  await new Promise(resolve=>setImmediate(resolve));
  const [id,frame]=[...frames][0];
  frames.delete(id);
  frame(performance.now()+1000);
  assert.equal(element('[data-total-value]').textContent,'$1.85');
  assert.equal(element('[data-total-continue]').textContent,'Continue');
  assert(dialog.open);
  win.cancel();
  await done;
  assert.equal(dialog.open,false);
});

test('reduced motion and replacement clean up the previous presentation',async()=>{
  resetFrames();
  const {dialog,motion,element}=fixture();
  const win=createTotalWin(dialog,motion);
  const first=win.show(200,format);
  motion.matches=true;
  const second=win.show(125,format);
  await first;
  assert.equal(element('[data-total-value]').textContent,'$1.25');
  assert(dialog.open);
  element('[data-total-continue]').onclick();
  await second;
  assert.equal(dialog.open,false);
  assert.equal(frames.size,0);
});

test('uses the final matching authoritative total of a base-originating round',()=>{
  const make=(first,total,last=total)=>({bet:.2,round:{payoutMultiplier:total,events:[{type:first},{type:'TOTAL_WIN_UPDATE',total:30},{type:'ROUND_END',total:last}]}});
  assert.deepEqual(baseRoundWin(make('BOARD_REVEAL',320)),{bet:.2,total:320});
  assert.equal(baseRoundWin(make('BONUS_START',320)),null);
  assert.equal(baseRoundWin(make('BOARD_REVEAL',0)),null);
  assert.equal(baseRoundWin(make('BOARD_REVEAL',320,30)),null);
});
