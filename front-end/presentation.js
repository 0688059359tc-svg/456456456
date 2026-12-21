const lessons = [
  ['The reels', 'The board has five reels and three rows. Spin settles the reels from left to right. Nine paylines count matching symbols from the left.'],
  ['Symbols', 'Ranks and premium symbols pay for three or more matches on a line. Three or more Scatters trigger free spins.'],
  ['The curtain', 'An expanded curtain substitutes for paying symbols in its cell and the cells below it. A line that uses the curtain receives its multiplier.']
];
const seenKey = 'night-vampiress-tutorial-v1';

export function createTutorial(dialog, storage = localStorage) {
  const title = dialog.querySelector('h2');
  const copy = dialog.querySelector('[data-lesson-copy]');
  const position = dialog.querySelector('[data-lesson-position]');
  const back = dialog.querySelector('[data-lesson-back]');
  const next = dialog.querySelector('[data-lesson-next]');
  let step, restore, current;

  function render() {
    [title.textContent,copy.textContent] = lessons[step];
    position.textContent = (step+1) + ' of ' + lessons.length;
    back.disabled = step === 0;
    next.textContent = step === lessons.length-1 ? 'Done' : 'Next';
    title.focus();
  }

  back.onclick = () => {if (step > 0) {step--;render();}};
  next.onclick = () => {
    if (step === lessons.length-1) dialog.close();
    else {step++;render();}
  };
  dialog.querySelector('[data-lesson-close]').onclick = () => dialog.close();
  dialog.addEventListener('close',()=>{
    try {storage.setItem(seenKey,'1');} catch {}
    restore?.focus();
    const done = current;
    current = null;
    done?.();
  });

  function open(opener = document.activeElement) {
    if (dialog.open) return Promise.resolve();
    restore = opener;
    step = 0;
    dialog.showModal();
    render();
    return new Promise(resolve=>{current=resolve;});
  }
  function firstVisit() {
    try {if (storage.getItem(seenKey)) return Promise.resolve();} catch {}
    return open();
  }
  return {open,firstVisit};
}

export function baseRoundWin(result) {
  const {round,bet} = result;
  const final = round.events.at(-1);
  return round.events[0]?.type === 'BOARD_REVEAL' && final?.type === 'ROUND_END'
    && Number.isSafeInteger(final.total) && final.total > 0
    && final.total === round.payoutMultiplier ? {bet,total:final.total} : null;
}

export function createTotalWin(dialog, motion = matchMedia('(prefers-reduced-motion: reduce)')) {
  const amount = dialog.querySelector('[data-total-value]');
  const announcement = dialog.querySelector('[data-total-announcement]');
  const button = dialog.querySelector('[data-total-continue]');
  let current;

  function release(run) {
    if (current !== run) return;
    current = null;
    cancelAnimationFrame(run.frame);
    run.animation?.cancel();
    if (dialog.open) dialog.close();
    run.resolve();
  }
  function hold(run) {
    cancelAnimationFrame(run.frame);
    run.animation?.cancel();
    run.phase = 'hold';
    amount.textContent = run.format(run.cents);
    announcement.textContent = 'Total win ' + amount.textContent;
    button.textContent = 'Continue';
  }
  function animate(run, frames, duration) {
    run.animation?.cancel();
    run.animation = dialog.animate(frames,{duration,easing:'ease-out',fill:'both'});
    return run.animation.finished.catch(()=>{});
  }
  function advance() {
    const run = current;
    if (!run || run.phase === 'exit') return;
    if (run.phase !== 'hold') {
      hold(run);
      return;
    }
    run.phase = 'exit';
    if (motion.matches) release(run);
    else animate(run,[{opacity:1},{opacity:0}],150).then(()=>release(run));
  }
  button.onclick = advance;
  dialog.addEventListener('cancel',event=>{event.preventDefault();advance();});
  dialog.addEventListener('close',()=>{if (!dialog.open && current)release(current);});
  motion.addEventListener('change',()=>{
    if (!motion.matches || !current) return;
    if (current.phase === 'exit') release(current);
    else hold(current);
  });

  function show(cents, format) {
    cancel();
    return new Promise(resolve=>{
      const run = {cents,format,resolve,phase:'enter'};
      current = run;
      amount.textContent = format(0);
      announcement.textContent = '';
      button.textContent = 'Skip count';
      dialog.showModal();
      button.focus();
      if (motion.matches) {
        hold(run);
        return;
      }
      animate(run,[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],180).then(()=>{
        if (current !== run || run.phase !== 'enter') return;
        run.phase = 'count';
        const started = performance.now();
        function tick(now) {
          const progress = Math.min(1, Math.max(0, (now-started)/850));
          if (progress === 1) {
            hold(run);
          } else {
            amount.textContent = format(cents*(1-(1-progress)**3));
            run.frame = requestAnimationFrame(tick);
          }
        }
        run.frame = requestAnimationFrame(tick);
      });
    });
  }
  function cancel() {
    if (current) release(current);
  }
  return {show,cancel};
}

