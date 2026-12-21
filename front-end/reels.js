import {hasPhase,playSymbolPhase,reelArtIds} from './ranks.js';
const rows = 3;
const impactLead = 140;
const timings = [
  {delay:52, duration:1150, stagger:55, travel:13},
  {delay:30, duration:650, stagger:33, travel:10},
  {delay:14, duration:300, stagger:17, travel:7}
];

// Integrate a speed ramp up, a steady middle and a speed ramp down.
function distanceAt(time) {
  const ramp = .34;
  const integratedRamp=t=>ramp*(t**3-t**4/2);
  if (time < ramp) return integratedRamp(time/ramp);
  if (time > 1-ramp) return 1-ramp-integratedRamp((1-time)/ramp);
  return time-ramp/2;
}

function stripFrames(travel, height) {
  return Array.from({length:61}, (_,index) => {
    const offset = index / 60;
    const remaining = 1-distanceAt(offset)/distanceAt(1);
    return {offset, transform:'translateY('+ (-remaining * travel / height * 100) +'%)'};
  });
}
function cellFrames(travel) {
  return Array.from({length:61},(_,index)=>{
    const offset=index/60;
    return {offset,top:(-(1-distanceAt(offset)/distanceAt(1))*travel*100)+'%'};
  });
}

export function createReels(field, cells, drawBoard, paintSymbol, motion = matchMedia('(prefers-reduced-motion: reduce)')) {
  let active;

  function settle(run) {
    if (run.settled) return;
    run.settled=true;
    try {
      if(!run.painted)drawBoard(run.board);
    } finally {
      run.visual?.stop();
      for (const animation of run.animations) animation.cancel();
      for (const curtain of run.outgoing)curtain.remove();
      run.overlay.remove();
      field.classList.remove('reels-moving');
    }
  }

  function finish(run) {
    if (active !== run) return;
    active=null;
    run.motion.abort();
    run.slamMotion?.abort();
    for(const landing of run.landings)landing.start();
    motion.removeEventListener('change',run.preferenceChanged);
    settle(run);
  }

  function skip() {
    if (active){
      active.fx?.clear();
      finish(active);
    }
  }

  function slam() {
    const run=active;
    if(!run)return false;
    if(run.settled)return true;
    run.motion.abort();
    for(const landing of run.landings)landing.start();
    settle(run);
    run.slamMotion=new AbortController();
    run.slamLanding=motion.matches||document.hidden
      ? Promise.resolve() : playLanding(cells,run.slamMotion.signal);
    return true;
  }

  function playLanding(cells,signal) {
    return Promise.all(cells.map(cell=>{
      const sprite=cell.querySelector?.('.rank-sprite');
      return playSymbolPhase(sprite,'impact',signal);
    }));
  }

  function scheduleLanding(run,cells,delay,columnDelay) {
    const {promise,resolve,reject}=Promise.withResolvers();
    const sprites=cells.map(cell=>cell.querySelector?.('.rank-sprite'));
    const drops=sprites.filter(sprite=>hasPhase(sprite?.dataset.rank,'drop'));
    const dropTimer=drops.length?setTimeout(()=>{
      for(const sprite of drops)void playSymbolPhase(sprite,'drop',run.motion.signal);
    },Math.max(columnDelay,delay-300)):undefined;
    let started=false;
    function start(){
      if(started)return;
      started=true;
      clearTimeout(timer);
      clearTimeout(dropTimer);
      playLanding(cells,run.motion.signal).then(resolve,reject);
    }
    const timer=setTimeout(start,delay);
    run.landings.push({start,promise});
  }

  async function reveal(board, {speed = 0, immediate = false, curtains, signal, fx} = {}) {
    skip();
    if (immediate || motion.matches || document.hidden || typeof field.animate !== 'function') {
      fx?.clear();
      curtains?.clear();
      drawBoard(board);
      curtains?.land();
      if(!motion.matches&&!document.hidden&&!signal?.aborted)await playLanding(cells,signal);
      return;
    }
    const timing = timings[speed] ?? timings[0];
    const overlay = document.createElement('div');
    overlay.className = 'reel-overlay';
    overlay.setAttribute('aria-hidden','true');
    const run = {board,overlay,fx,animations:[],landings:[],outgoing:[],motion:new AbortController(),
      preferenceChanged:()=>{if(motion.matches)skip()}};
    const cancel=()=>{fx?.clear();finish(run);};
    active = run;
    signal?.addEventListener('abort',cancel,{once:true});
    try {
      const strips = board.map((column,index)=>{
        const viewport = document.createElement('div');
        viewport.className = 'reel-viewport';
        const strip = document.createElement('div');
        strip.className = 'reel-strip';
        const travel = timing.travel + index;
        const height = travel + rows;
        strip.style.height = (height/rows*100)+'%';
        for (const id of column) strip.append(document.createElement('span'));
        for (let i = rows; i < travel; i++) {
          const cell = document.createElement('span');
          cell.className = 'cell';
          paintSymbol(cell,reelArtIds[(i+index*2)%reelArtIds.length]);
          strip.append(cell);
        }
        for (let row=0; row<rows; row++) strip.append(cells[index*rows+row].cloneNode(true));
        const old=curtains?.take(index);
        if(old){
          run.outgoing.push(old);
          old.layer.style.left='0';
          old.layer.style.top=(travel/height*100)+'%';
          old.layer.style.height=(rows/height*100)+'%';
          old.layer.style.width='100%';
          strip.append(old.layer);
        }
        viewport.append(strip);
        overlay.append(viewport);
        return {strip,travel,frames:stripFrames(travel,height)};
      });

      drawBoard(board);
      run.painted=true;
      field.append(overlay);
      field.classList.add('reels-moving');
      run.visual=fx?.spin(timing.duration);
      const incoming=curtains?.land();
      motion.addEventListener('change',run.preferenceChanged);
      const completions = strips.flatMap(({strip,travel,frames},index)=>{
        const delay=index*timing.delay;
        const duration=timing.duration+index*timing.stagger;
        const settled=cells.slice(index*rows,(index+1)*rows);
        if(settled.some(cell=>hasPhase(cell.querySelector?.('.rank-sprite')?.dataset.rank,'impact')))
          scheduleLanding(run,settled,delay+duration-impactLead,delay);
        const options={delay,duration,fill:'both'};
        const landingFrames=cellFrames(travel);
        const animations=[strip.animate(frames,options),...settled.map(cell=>cell.animate(landingFrames,options))];
        const column=incoming?.get(index);
        if(column)animations.push(column.animate(stripFrames(travel,rows),options));
        run.animations.push(...animations);
        return animations.map((animation,position)=>animation.finished.then(()=>{
          if(position===0&&active===run&&!run.settled)run.visual?.land(board,index);
        }).catch(error=>{
          if(active===run&&!run.settled)throw error;
        }));
      });
      await Promise.all(completions);
      if(active===run){
        settle(run);
        for(const landing of run.landings)landing.start();
        await Promise.all([...run.landings.map(({promise})=>promise),run.slamLanding]);
      }
    } finally {
      signal?.removeEventListener('abort',cancel);
      finish(run);
    }
  }
  return {reveal,skip,slam};
}
