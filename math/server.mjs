import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {zstdDecompressSync} from 'node:zlib';
import {config} from './engine.mjs';
process.chdir(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1').split('/').map(decodeURIComponent).join('/')));
const bets=[.2,.4,.8,1,2,3,4,5,6,7,8,9,10,20,50,100], pools={};
for(const mode of Object.keys(config.cost)){
  const books=zstdDecompressSync(fs.readFileSync(mode+'.jsonl.zst')).toString().split('\n');
  let mass=0;
  const ends=fs.readFileSync(mode+'.csv','utf8').split('\n').map(line=>mass+=Number(line.split(',')[1]));
  pools[mode]={books,ends,mass};
}
function draw(mode){
  const {books,ends,mass}=pools[mode];
  const ceiling=2**53-((2**53)%mass);
  let n;
  do{const bytes=randomBytes(7);n=(bytes[0]&31)*2**48+bytes.readUIntBE(1,6)}while(n>=ceiling);
  n%=mass;
  let low=0,high=ends.length-1;
  while(low<high){const mid=(low+high)>>1;if(n<ends[mid])high=mid;else low=mid+1;}
  return JSON.parse(books[low]);
}
fs.mkdirSync('runtime',{recursive:true});
const db=new DatabaseSync('runtime/demo.sqlite');
db.exec('CREATE TABLE IF NOT EXISTS wallet(id TEXT PRIMARY KEY,balance INTEGER); CREATE TABLE IF NOT EXISTS rounds(wallet TEXT,request TEXT,result TEXT,PRIMARY KEY(wallet,request))');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webm':'video/webm','.mp4':'video/mp4','.mp3':'audio/mpeg','.wav':'audio/wav'};
const root=path.resolve('../front-end');
const server=http.createServer(async(req,res)=>{
  const json=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')){
      if(req.headers.origin && new URL(req.headers.origin).host!==req.headers.host)return json(403,{error:'Недопустимый источник'});
      let id=/\bnight=([0-9a-f-]{36})\b/.exec(req.headers.cookie||'')?.[1];
      let wallet=id&&db.prepare('SELECT balance FROM wallet WHERE id=?').get(id);
      if(!wallet){
        if(req.method!=='GET')return json(401,{error:'Обновите страницу'});
        id=randomUUID();wallet={balance:1000000};db.prepare('INSERT INTO wallet VALUES(?,?)').run(id,wallet.balance);
        res.setHeader('Set-Cookie','night='+id+'; HttpOnly; SameSite=Strict; Path=/');
      }
      if(url.pathname==='/api/session'&&req.method==='GET')return json(200,{...wallet,bets,config,bet:1,currency:"USD"});
      if(url.pathname!='/api/spin'||req.method!=='POST')return json(404,{error:'Unknown API'});
      let data='';for await(const chunk of req){data+=chunk;if(data.length>2048)return json(413,{error:'Request too large'})}
      const {key,bet,mode}=JSON.parse(data);
      if(!/^[a-f0-9-]{36}$/.test(key)||!bets.includes(bet)||!Object.hasOwn(pools,mode))return json(400,{error:'Недопустимая ставка'});
      const old=db.prepare('SELECT result FROM rounds WHERE wallet=? AND request=?').get(id,key);
      if(old)return json(200,JSON.parse(old.result));
      const cost=Math.round(bet*100)*config.cost[mode];
      const balance=db.prepare('SELECT balance FROM wallet WHERE id=?').get(id).balance;
      if(cost>balance)return json(409,{error:'Недостаточно демо-кредитов'});
      const round=draw(mode),result={key,round,bet,cost,balance:balance-cost+Math.round(Math.round(bet*100)*round.payoutMultiplier/100)};
      db.exec('BEGIN IMMEDIATE');
      try{db.prepare('UPDATE wallet SET balance=? WHERE id=?').run(result.balance,id);db.prepare('INSERT INTO rounds VALUES(?,?,?)').run(id,key,JSON.stringify(result));db.exec('COMMIT');}catch(err){db.exec('ROLLBACK');throw err}
      return json(200,result);
    }
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return json(404,{error:'Not found'});
    const size=fs.statSync(file).size, headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Accept-Ranges':'bytes'};
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    let start=0,end=size-1;
    if(range){start=Number(range[1]);end=Math.min(end,Number(range[2]||end));if(start>end){res.writeHead(416);return res.end()}headers['Content-Range']='bytes '+start+'-'+end+'/'+size;}
    res.writeHead(range?206:200,{...headers,'Content-Length':end-start+1});
    if(req.method==='HEAD')res.end();else fs.createReadStream(file,{start,end}).pipe(res);
  }catch(e){console.error(e.message);if(!res.headersSent)json(500,{error:'Ошибка сервера'});else res.destroy();}
});
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Night With Vampiress http://127.0.0.1:'+server.address().port));




