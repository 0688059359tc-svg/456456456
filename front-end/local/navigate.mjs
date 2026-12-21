import {call,close} from './night-cdp.mjs';
console.log(await call('Page.navigate',{url:'http://127.0.0.1:4173/api/session'}));close();
