import {call,close} from './night-cdp.mjs';
import fs from 'node:fs';
const tab=(await (await fetch('http://127.0.0.1:9437/json/list')).json()).find(t=>t.type==='page');
const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.method==='Runtime.consoleAPICalled')console.log(x.params.args.map(a=>a.description||a.value));if(x.method==='Runtime.exceptionThrown')console.log(x.params.exceptionDetails)};
ws.send(JSON.stringify({id:1,method:'Runtime.enable'}));await new Promise(r=>setTimeout(r,300));ws.close();close();
