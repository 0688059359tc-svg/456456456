const tab=(await (await fetch('http://127.0.0.1:9437/json/list')).json()).find(t=>t.type==='page');
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let id=0;
export function call(method,params={}){
 const key=++id;
 return new Promise(resolve=>{function read(e){const v=JSON.parse(e.data);if(v.id!==key)return;ws.removeEventListener('message',read);resolve(v.result??v.error)}ws.addEventListener('message',read);ws.send(JSON.stringify({id:key,method,params}));});
}
export async function evaluate(fn){const r=await call('Runtime.evaluate',{expression:'('+fn.toString()+')()',awaitPromise:true,returnByValue:true});return r.exceptionDetails??r.result?.value;}
export function close(){ws.close()}
