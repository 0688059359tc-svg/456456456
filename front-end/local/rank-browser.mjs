import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const files=new URL('../',import.meta.url);
const content={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.webm':'video/webm','.mp4':'video/mp4','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    const asset=new URL(req.url.slice(1),files);
    if(!asset.href.startsWith(files.href))throw Error('Invalid asset');
    const bytes=await readFile(asset);
    res.writeHead(200,{'Content-Type':content[asset.pathname.match(/\.[^.]+$/)?.[0]]??'application/octet-stream'}).end(bytes);
  }catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=await mkdtemp(join(tmpdir(),'nwv-ranks-'));
const url='http://127.0.0.1:'+server.address().port+'/local/'+(process.argv[3]??'rank-visual.html');
const chrome=spawn(process.argv[2],['--headless=new','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size='+ (process.argv[4]??'1100,700'),
 url],{windowsHide:true,stdio:'ignore'});
let socket;
try{
  let page;
  for(let i=0;i<60&&!page;i++){
    await new Promise(resolve=>setTimeout(resolve,150));
    try{
      const port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];
      page=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.url===url);
    }catch{}
  }
  if(!page)throw Error('Chrome debugging unavailable');
  await new Promise(resolve=>setTimeout(resolve,1000));
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  let result;
  for(let id=1;id<=4;id++){
    const response=new Promise(resolve=>socket.onmessage=e=>{const message=JSON.parse(e.data);if(message.id===id)resolve(message)});
    socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression:'(async()=>{while(!window.rankCheck)await new Promise(r=>setTimeout(r,50));return window.rankCheck})()',awaitPromise:true,returnByValue:true}}));
    let timeout;
    result=await Promise.race([response,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Browser test timed out')),35000)})]).finally(()=>clearTimeout(timeout));
    if(!result.error?.message.includes('Execution context was destroyed'))break;
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  if(result.error||result.result.exceptionDetails)throw Error(JSON.stringify(result));
  console.log(result.result.result.value);
} finally {
  socket?.close();
  chrome.kill();
  server.close();
}



