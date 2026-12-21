import {hasPhase,playSymbolPhase,reelArtIds} from './ranks.js';
const rows = 3;
const timings = [
  {delay:48, duration:780, stagger:42, travel:15},
  {delay:25, duration:440, stagger:25, travel:11},
  {delay:12, duration:230, stagger:13, travel:7}
];

// Integrate a speed ramp up, a steady middle and a speed ramp down.
function distanceAt(time) {
  const ramp = .26;
  if (time < ramp) return time * time / (2 * ramp);
  if (time > 1-ramp) return 1-ramp - (1-time)**2 / (2*ramp);
  return time-ramp/2;
}

function stripFrames(travel, height) {
  return Array.from({length:21}, (_,index) => {
    const offset = index / 20;
    const remaining = 1-distanceAt(offset)/distanceAt(1);
    return {offset, transform:'translateY('+ (-remaining * travel / height * 100) +'%)'};
  });
}

export function createReels(field, cells, drawBoard, paintSymbol, motion = matchMedia('(prefers-reduced-motion: reduce)')) {
  let active;

  function finish(run) {
    if (active !== run) return;
    try {
      drawBoard(run.board);
    } finally {
      active = null;
      run.motion.abort();
      for (const timer of run.timers) clearTimeout(timer);
      for (const animation of run.animations) animation.cancel();
      run.overlay.remove();
      field.classList.remove('reels-moving');
      motion.removeEventListener('change',run.preferenceChanged);
    }
  }

  function skip() {
    if (active) finish(active);
  }

  async function reveal(board, {speed = 0, immediate = false} = {}) {
    skip();
    if (immediate || motion.matches || document.hidden || typeof field.animate !== 'function') {
      drawBoard(board);
      return;
    }
    const timing = timings[speed] ?? timings[0];
    const overlay = document.createElement('div');
    overlay.className = 'reel-overlay';
    overlay.setAttribute('aria-hidden','true');
    const run = {board,overlay,animations:[],timers:[],motion:new AbortController(),
      preferenceChanged:()=>{if(motion.matches)skip()}};
    active = run;
    try {
      const strips = board.map((column,index)=>{
        const viewport = document.createElement('div');
        viewport.className = 'reel-viewport';
        const strip = document.createElement('div');
        strip.className = 'reel-strip';
        const travel = timing.travel + index;
        const height = travel + rows;
        strip.style.height = (height/rows*100)+'%';
        const drops = [];

        for (const id of column) {
          const cell = document.createElement('span');
          cell.className = 'cell';
          paintSymbol(cell,id);
          strip.append(cell);
          if (hasPhase(id,'drop')) drops.push(cell.querySelector('.rank-sprite'));
        }
        for (let i = rows; i < travel; i++) {
          const cell = document.createElement('span');
          cell.className = 'cell';
          paintSymbol(cell,reelArtIds[(i+index*2)%reelArtIds.length]);
          strip.append(cell);
        }
        for (let row=0; row<rows; row++) strip.append(cells[index*rows+row].cloneNode(true));
        viewport.append(strip);
        overlay.append(viewport);
        return {strip,drops,frames:stripFrames(travel,height)};
      });

      field.append(overlay);
      field.classList.add('reels-moving');
      motion.addEventListener('change',run.preferenceChanged);
      const completions = strips.map(({strip,drops,frames},index)=>{
        const delay=index*timing.delay;
        const duration=timing.duration+index*timing.stagger;
        if (drops.length) run.timers.push(setTimeout(()=>{
          for (const sprite of drops) void playSymbolPhase(sprite,'drop',run.motion.signal);
        },delay+duration*.74));
        const animation = strip.animate(frames,{
          delay,duration,
          fill:'both'
        });
        run.animations.push(animation);
        return animation.finished.catch(error=>{
          if (active === run) throw error;
        });
      });
      await Promise.all(completions);
    } finally {
      finish(run);
    }
  }
  return {reveal,skip};
}
