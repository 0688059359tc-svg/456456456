import {session, placeBet, settle, hosted, available, activeRound} from './wallet.js';
import {mountButtons,animateShop} from './buttons.js';
import {prepareScene} from './scene.js';
import {createReels} from './reels.js';
import {prepareTutorial} from './tutorial-v5.js';
import {renderBetTrail} from './bet-trail.js';
import {playRankWins, playScatterWins, playSymbolPhase, prepareRanks, rankSprite, stopSymbolMotion, symbolName} from './ranks.js';
import {showPaylines} from './paylines.js';
import {prepareGameplayFx} from './gameplay-fx.js';

const one=(selector,root=document)=>root.querySelector(selector);
const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const number=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
let currency='USD';
const money=n=>/^[A-Z]{3}$/.test(currency)?n.toLocaleString('en-US',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}):number(n)+' '+currency;
const payoutCents=(bet,payout)=>hosted?bet*payout:Math.round(Math.round(bet*100)*payout/100);
const credits=cents=>number(cents/100);
const symbols={
  '10':['○','Pearl','#e5d6ca'],j:['△','Triangle','#b4c9ba'],q:['◇','Diamond','#d6b1ce'],
  k:['□','Square','#c3b4de'],a:['☆','Star','#e8cb95'],lantern:['☾','Moon','#d7ceab'],
  'bull-skull':['✧','Spark','#e7b28f'],artifact:['⬡','Hexagon','#d69bac'],
  scatter:['✶','Scatter','#f0d89d'],curtain:['Ⅱ','Curtain','#c9a1b2']
};
const modes={
  base:['Base Game','Play one spin on nine fixed paylines.','◇'],
  normal:['Free Spins','Start with 8 free spins and a full-reel curtain on each spin.','☾'],
  super:['Super Free Spins','Start with 12 free spins and a full-reel curtain on each spin.','✶']
};
const dialogs=Object.fromEntries(all('[data-hud-dialog]').map(el=>[el.dataset.hudDialog,el]));
const shop=dialogs.shop,nav=one('nav'),stage=one('.rf-stage');
let tutorial;
const state={busy:true,auto:0,speed:Math.max(0,Math.min(2,Number(localStorage.nightSpeed)||0)),bet:1,mode:'normal',balance:0};
const cues={},cells=[];
let config,bets,scene,reels,gameplayFx,anchor,skip=false,noticeTimer,autoTimer;
const symbolMotionPreference=matchMedia('(prefers-reduced-motion: reduce)');
let symbolMotion=new AbortController();
symbolMotionPreference.addEventListener('change',()=>{if(symbolMotionPreference.matches)symbolMotion.abort()});
const mobile=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||navigator.userAgentData?.mobile;
const phone=matchMedia(mobile?'(max-width:600px),(max-width:960px) and (max-height:500px),(max-width:960px) and (max-aspect-ratio:4/5)':'(max-width:600px),(max-width:960px) and (max-height:500px) and (pointer:coarse)');
function layout(){document.documentElement.toggleAttribute('data-phone-layout',phone.matches)}
layout();phone.addEventListener('change',layout);

function cue(id){
 const clip=cues[id];if(!clip)return;
 clip.volume=Number(one('[data-hud-volume]').value)/100*.65;
 clip.currentTime=0;clip.play().catch(()=>{});
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(button&&!button.disabled)cue(button.matches('[data-bet-step],[data-hud-turbo],[data-auto-unlimited]')?'button-step':button.matches('[data-confirm-ok],[data-auto-start],[data-shop-select]')?'button-confirm':'button');
},true);
function notice(text){
 clearTimeout(noticeTimer);const el=one('.rf-stage > .rf-hud-notice');
 el.textContent=text;el.classList.toggle('is-visible',Boolean(text));
 if(text)noticeTimer=setTimeout(()=>el.classList.remove('is-visible'),2800);
}
function paintSymbol(cell,id,mult,scatter){
 const [glyph,label,color]=symbols[id];
 const sprite=rankSprite(id);
 stopSymbolMotion(cell.querySelector('.rank-sprite'));
 cell.replaceChildren(sprite??document.createTextNode(glyph));
 cell.classList.remove('curtain-art');
 if(id==='curtain'&&mult){
  const mark=document.createElement('span');
  mark.className='curtain-glyph';
  mark.textContent=glyph;
  cell.replaceChildren(mark);
 }
 cell.classList.toggle('special-cell',id==='scatter'||id==='curtain');
 cell.style.setProperty('--ink',color);cell.setAttribute('aria-label',scatter?'Curtain covering a Scatter':(symbolName(id)??label));
 if(mult){
  const sub=document.createElement('small');sub.textContent='×'+mult;cell.append(sub);
 }
}
function drawCell(index,id,mult,scatter){paintSymbol(cells[index],id,mult,scatter)}
function drawBoard(grid){grid.forEach((col,c)=>col.forEach((id,r)=>drawCell(c*3+r,id)))}

function wallet(betDirection=0){
 const index=bets.indexOf(state.bet);
 for(const el of all('[data-hud-balance]'))el.textContent=money(state.balance/100);
 for(const el of all('[data-bet-output]'))el.textContent=money(state.bet);
 for(const el of all('[data-bet-slider]')){el.max=bets.length-1;el.value=index}
 const amounts=[index-1,index,index+1].map(i=>bets[i]===undefined?'':money(bets[i]));
 for(const trail of all('.rf-bet-trail'))renderBetTrail(trail,amounts,betDirection);
 for(const el of all('[data-bet-step]'))el.disabled=state.busy||Boolean(state.auto)||bets[index+Number(el.dataset.betStep)]===undefined;
 const turbo=one('[data-hud-turbo]');
 turbo.setAttribute('aria-pressed',String(state.speed>0));turbo.dataset.speedLevel=state.speed;
 turbo.title=['Normal speed','Fast spin','Turbo spin'][state.speed];
 one('[data-hud-open="auto"]').setAttribute('aria-pressed',String(state.auto>0));
 one('[data-spin-remaining]').textContent=state.auto?(Number.isFinite(state.auto)?state.auto:'∞'):'';
 for(const key of ['shop','menu','bet'])one('[data-hud-open="'+key+'"]').disabled=state.busy||Boolean(state.auto);
 if(shop.open)renderShop();
}
function changeBet(index){
 if(state.busy||state.auto)return;
 const previous=bets.indexOf(state.bet);
 const next=Math.max(0,Math.min(bets.length-1,index));
 state.bet=bets[next];
 wallet(next-previous);
}
function renderShop(){
 const {mode,bet,balance}=state,cost=config.cost[mode]*bet*100;
 const [name,description,glyph]=modes[mode];
 one('#rf-shop-mode').textContent=name;one('[data-shop-description]').textContent=description;
 one('.mode-sample').textContent=glyph;one('[data-shop-cost]').textContent=money(cost/100);
 one('[data-shop-cost-label]').textContent=mode==='base'?'Cost per spin':'Purchase price';
 one('[data-shop-select]').textContent=mode==='base'?'Activate':'Buy';
 one('[data-shop-select]').disabled=cost>balance||!available(mode,bet);one('#rf-shop-funds').hidden=cost<=balance;
 for(const card of all('[data-shop-mode]')){
  card.setAttribute('aria-pressed',String(card.dataset.shopMode===mode));
  one('small',card).textContent=money(config.cost[card.dataset.shopMode]*bet);
 }
}
function positionMenu(){
 if(!anchor?.dialog.open)return;
 const {dialog,opener}=anchor,a=opener.getBoundingClientRect(),gap=9,w=dialog.offsetWidth;
 const x=Math.min(innerWidth-w-gap,Math.max(gap,(a.left+a.right-w)/2));
 let top=a.top;
 for(const el of all('[data-key-art]',nav)){const r=el.getBoundingClientRect();if(r.right>x&&r.left<x+w)top=Math.min(top,r.top)}
 const above=top-gap,below=innerHeight-a.bottom-gap;
 dialog.style.setProperty('--menu-height',Math.max(80,Math.max(above,below)-gap)+'px');
 dialog.style.setProperty('--menu-x',x+'px');
 dialog.style.setProperty('--menu-y',(above>=below?Math.max(gap,above-dialog.offsetHeight):a.bottom+gap)+'px');
}
const observer=new ResizeObserver(positionMenu);
window.addEventListener('resize',positionMenu);
function openMenu(key,opener){
 if(key==='auto'&&state.auto){stopAuto();return}
 if(state.busy||state.auto)return;
 const d=dialogs[key];
 if(d.open){d.close();return}
 if(anchor){anchor.opener.setAttribute('aria-expanded','false');anchor.dialog.close();observer.disconnect();anchor=null}
 if(key==='shop'){state.mode='normal';d.showModal();renderShop();return}
 d.show();anchor={dialog:d,opener};opener.setAttribute('aria-expanded','true');
 observer.observe(d);observer.observe(opener);positionMenu();
}
for(const d of Object.values(dialogs)){
 d.addEventListener('close',()=>{if(anchor?.dialog===d&&!d.open){anchor.opener.setAttribute('aria-expanded','false');anchor=null;observer.disconnect()}});
}
document.addEventListener('pointerdown',e=>{if(anchor?.dialog.open&&!anchor.dialog.contains(e.target)&&!anchor.opener.contains(e.target))anchor.dialog.close()});
function stopAuto(){state.auto=0;clearTimeout(autoTimer);wallet()}
function prepareControls(){
 const wager=one('.rf-hud-wager',nav).cloneNode(true),shopBet=one('[data-hud-open="bet"]',wager);
 shopBet.removeAttribute('data-hud-open');shopBet.setAttribute('popovertarget','rf-shop-bet-presets');
 one('.rf-shop-wallet-bar').append(one('.rf-hud-balance',nav).cloneNode(true),wager);
 for(const el of all('[data-hud-open]'))el.onclick=()=>openMenu(el.dataset.hudOpen,el);
 for(const el of all('[data-bet-step]'))el.onclick=()=>changeBet(bets.indexOf(state.bet)+Number(el.dataset.betStep));
 for(const el of all('[data-bet-slider]')){el.min=0;el.oninput=()=>{changeBet(el.valueAsNumber);cue('button-step')}}
 one('[data-bet-min]').textContent=money(bets[0]);one('[data-bet-max]').textContent=money(bets.at(-1));
 const volume=one('[data-hud-volume]');volume.value=localStorage.nightEffects??70;
 volume.oninput=()=>localStorage.nightEffects=volume.value;volume.onchange=()=>cue('button-step');
 one('[data-settings-info]').onclick=()=>{dialogs.menu.close();dialogs.rules.showModal()};
 one('[data-open-tutorial]').onclick=async event=>{
  const opener=event.currentTarget;
  dialogs.rules.close();
  await tutorial.open();
  dialogs.rules.showModal();
  opener.focus();
 };
 for(const el of all('[data-hud-close]'))el.onclick=()=>el.closest('dialog').close();
 one('[data-auto-count]').oninput=e=>one('[data-auto-output]').value=e.target.value;
 function auto(n){dialogs.auto.close();state.auto=n;spin()}
 one('[data-auto-unlimited]').onclick=()=>auto(Infinity);
 one('[data-auto-start]').onclick=()=>auto(one('[data-auto-count]').valueAsNumber);
 one('[data-hud-turbo]').onclick=()=>{state.speed=(state.speed+1)%3;localStorage.nightSpeed=state.speed;wallet()};
 for(const [id,[name,,glyph]] of Object.entries(modes)){
  const card=document.createElement('button');card.dataset.shopMode=id;
  const art=document.createElement('span');art.className='rf-shop-card-scene';art.textContent=glyph;
  const title=document.createElement('strong');title.textContent=name;
  card.append(art,title,document.createElement('small'));one('.rf-shop-cards').append(card);
  card.onclick=()=>{state.mode=id;renderShop()};
 }
 one('[data-shop-select]').onclick=()=>{
  if(state.mode==='base'){shop.close();return}
  one('.rf-confirm-icon').textContent=modes[state.mode][2];
  one('#rf-confirm-title').textContent=modes[state.mode][0];
  one('#rf-confirm-cost').textContent=money(config.cost[state.mode]*state.bet);
  one('#rf-confirm-message').textContent='Buy this bonus at your current bet?';
  dialogs.confirm.showModal();
 };
 one('[data-confirm-ok]').onclick=()=>{dialogs.confirm.close();shop.close();spin(state.mode)};
 for(const [id,pay] of Object.entries(config.pay)){
  const row=one('#paytable').insertRow();for(const s of [symbolName(id)??symbols[id][1],...pay.map(x=>credits(x)+'×')])row.insertCell().textContent=s;
 }
 one('[data-mixed-spin]').onclick=play;
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&anchor){anchor.dialog.close();return}
  if(e.code==='Space'&&!e.repeat&&!one('dialog[open]')&&!e.target.closest('button,input')){
   e.preventDefault();cue('button');play();
  }
 });
}
function prepareSymbolMotion(){
 symbolMotion.abort();
 symbolMotion=new AbortController();
 if(symbolMotionPreference.matches)symbolMotion.abort();
 return symbolMotion.signal;
}
function startSymbolMotion(signal){
 if(signal.aborted)return;
 for(const cell of cells){
  const sprite=cell.querySelector('.rank-sprite');
  void playSymbolPhase(sprite,'idle',signal);
 }
}

async function playback(result){
 const {round,bet,balance}=result;
 let raw,free=false,lineWins=[],signal;
 state.balance=balance-payoutCents(bet,round.payoutMultiplier);wallet();
 for(const [index,e] of round.events.entries()){
  if(e.type==='BOARD_REVEAL'){
   raw=e.raw;
   lineWins=[];
   signal=prepareSymbolMotion();
   const expansion=[];
   for(let i=index+1;i<round.events.length;i++){
    const event=round.events[i];
    if(event.type==='CURTAIN_EXPAND')expansion.push(event);
    else if(event.type!=='CURTAIN_TRIGGER'&&event.type!=='MULTIPLIER_REVEAL')break;
   }
   await reels.reveal(raw,{speed:state.speed,immediate:skip||free,signal,fx:gameplayFx,curtains:{
    clear:scene.effects.clear,
    take:scene.effects.take,
    land(){
     const incoming=new Map();
     for(const curtain of expansion){
      const {c,row,mult}=curtain,layer=scene.effects.expand(c,row);
      if(layer)incoming.set(c,layer);
      for(let r=row;r<3;r++){
       drawCell(c*3+r,'curtain',mult,raw[c][r]==='scatter');
       if(layer)cells[c*3+r].classList.add('curtain-art');
      }
     }
     return incoming;
    }
   }});
   startSymbolMotion(signal);
  }
  if(e.type==='LINE_WIN')lineWins.push(e);
  if(e.type==='SCATTER_TRIGGER'){
   if(!skip){
    const endFx=gameplayFx?.scatter(raw,cells,e.count,signal);
    try{await playScatterWins(cells,raw,e.count,signal);}
    finally{endFx?.();}
   }
   startSymbolMotion(signal);
  }
  if(e.type==='FREE_SPIN_START'){free=true;notice('Free spins · '+e.left)}
  if(e.type==='TOTAL_WIN_UPDATE'){
   state.balance=balance-payoutCents(bet,round.payoutMultiplier)+payoutCents(bet,e.total);wallet();
   if(e.paid){
    notice('Payout · '+money((payoutCents(bet,e.total)-payoutCents(bet,e.total-e.paid))/100));
    const clearLines=showPaylines(one('#field'),config.lines,lineWins);
    try{
     await Promise.all([skip?null:playRankWins(cells,config.lines,lineWins,signal),scene.react(e.paid)]);
    }finally{clearLines()}
    startSymbolMotion(signal);
   }
   await wait(skip?50:(free?[850,400,180]:[400,180,80])[state.speed]);
  }
  if(e.type==='RETRIGGER')notice('+4 free spins');
  if(e.type==='BONUS_END')notice('Bonus payout · '+money(payoutCents(bet,e.total)/100));
 }
}
async function spin(mode='base'){
 if(state.busy)return;
 const request=(hosted?null:JSON.parse(sessionStorage.nightPending||'null'))??{key:crypto.randomUUID(),mode,bet:state.bet};
 if(!hosted)sessionStorage.nightPending=JSON.stringify(request);state.busy=true;skip=false;wallet();
 stage.dataset.playing='';notice('');
 symbolMotion.abort();
 try{
  const result=await placeBet(request);
  await playback(result);
  state.balance=await settle(state.balance);
  wallet();
  if(!hosted)sessionStorage.removeItem('nightPending');
  if(state.auto)state.auto--;
 }catch(err){
  symbolMotion.abort();
  gameplayFx?.clear();
  if(!hosted && err.status && err.status<500)sessionStorage.removeItem('nightPending');
  state.auto=0;
  notice(err.message);
 }
 finally{reels.skip();state.busy=false;delete stage.dataset.playing;wallet()}
 if(state.auto)autoTimer=setTimeout(()=>{if(state.auto)spin()},350);
}
function play(){
 if(!one('#startup').hidden)return;
 if(state.busy||state.auto){
  skip=true;
  gameplayFx?.clear();
  if(!reels.slam())symbolMotion.abort();
  stopAuto();
  return;
 }
 spin();
}
async function finish(el){
 if(el.ended)return;
 const end=new Promise((resolve,reject)=>{el.addEventListener('ended',resolve,{once:true});el.addEventListener('error',reject,{once:true})});
 await el.play();await end;
}
async function start(){
 const sessionResult=session().then(data=>({data}),error=>({error}));
 await finish(one('#intro'));
 const loading=one('#loading');loading.loop=true;await loading.play();one('#startup').classList.add('loading');
 const {data,error}=await sessionResult;
 if(error)throw error;
 ({config,bets}=data);state.balance=data.balance;currency=data.currency??"USD";
 state.bet=bets.includes(data.bet)?data.bet:bets[0];
 const restrictions=data.jurisdiction??{};
 one('[data-hud-turbo]').hidden=Boolean(restrictions.disabledTurbo);
 one('[data-hud-open="auto"]').hidden=Boolean(restrictions.disabledAutoplay);
 one('[data-hud-open="shop"]').hidden=Boolean(restrictions.disabledBuyFeature);
 prepareControls();
 const sounds=['button','button-step','button-confirm'].map(async id=>{
  const r=await fetch('./assets/interface/'+id+'.mp3');if(!r.ok)throw Error('Interface sound unavailable');
  cues[id]=new Audio(URL.createObjectURL(await r.blob()));
 });
 [scene,tutorial,gameplayFx]=await Promise.all([prepareScene(),prepareTutorial(config),prepareGameplayFx(one('#field')),prepareRanks(),mountButtons(document),...sounds]);animateShop(one('[data-hud-open="shop"]'),shop);
 for(let i=0;i<15;i++){const el=document.createElement('span');el.className='cell';cells.push(el);one('#field').append(el)}
 reels=createReels(one('#field'),cells,drawBoard,paintSymbol);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){gameplayFx?.clear();reels.skip()}});
 drawBoard([['a','q','lantern'],['bull-skull','10','k'],['q','artifact','a'],['k','j','lantern'],['10','bull-skull','q']]);
 const pending=(hosted?null:JSON.parse(sessionStorage.nightPending||'null'));if(pending)state.bet=pending.bet;
 wallet();loading.loop=false;await Promise.all([finish(loading),scene.startBackground()]);
 one('#startup').style.opacity=0;await wait(240);one('#startup').hidden=true;
 await tutorial.open();
 stage.dataset.sceneEntry='enter';
 await Promise.all([scene.enterGame(),tutorial.enterGameLogo()]);
 delete stage.dataset.sceneEntry;
 startSymbolMotion(prepareSymbolMotion());
 state.busy=false;wallet();
 if(pending||activeRound)await spin();
}
start().catch(err=>{console.error(err);one('#loading').pause();one('#retry').textContent=err.message+' · Retry';one('#retry').hidden=false;one('#retry').onclick=()=>location.reload()});






