import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {useExtensionPrice} from '../src/lib/useExtensionPrice.js';

const later=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const quote=amount=>({subtotalCents:amount,serviceFeeCents:0,totalCents:amount,endsAt:'2027-01-04T23:00:00.000Z',timeZone:'America/Toronto'});
async function harness(fetcher){
 const dom=new JSDOM('<div id="root"></div>',{url:'https://qa.example.invalid'}),old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,act:globalThis.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 let actor='A',active=true,value;const requests=[];
 globalThis.fetch=async(url,init)=>{requests.push(JSON.parse(init.body));return fetcher(url,init,requests.length);};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:actor},access_token:'synthetic'}},error:null})}};
 let props={supabase:client,userId:'A',bookingId:42,addedHours:1,isContextCurrent:()=>active};
 const root=createRoot(document.getElementById('root'));
 function View(p){value=useExtensionPrice(p);return React.createElement('output',null,value.pricePreview?.totalCents ?? value.priceError);}
 const render=async changes=>{props={...props,...changes};await act(async()=>{root.render(React.createElement(View,props));});};
 const stop=async()=>{await act(async()=>{root.unmount();});dom.window.close();Object.assign(globalThis,{window:old.window,document:old.document,fetch:old.fetch,IS_REACT_ACT_ENVIRONMENT:old.act});};
 await render();
 return {render,requests,get value(){return value;},setActor:id=>{actor=id;},invalidate:()=>{active=false;},stop};
}
test('the displayed free-extension price is server-reviewed and has a stable retry ID',async()=>{
 const h=await harness(async()=>Response.json(quote(0)));
 try{assert.equal(h.value.pricePreview.totalCents,0);assert.equal(h.requests.length,1);assert.equal(h.requests[0].preview,true);assert.equal(h.requests[0].bookingId,42);
  const id=h.value.requestId;await h.render({});assert.equal(h.value.requestId,id);assert.equal(h.requests.length,1);
 }finally{await h.stop();}
});
test('changing duration clears the old quote until the new price arrives',async()=>{
 const pending=later();const h=await harness(async(url,init,n)=>n===1?Response.json(quote(0)):pending.promise);
 try{await h.render({addedHours:2});assert.equal(h.value.pricePreview,null);await act(async()=>pending.resolve(Response.json(quote(345))));assert.equal(h.value.pricePreview.totalCents,345);assert.equal(h.value.pricePreview.hours,2);}
 finally{await h.stop();}
});
test('an account switch before a reply prevents publishing another account’s price',async()=>{
 const pending=later(),h=await harness(async()=>pending.promise);
 try{h.setActor('B');await act(async()=>pending.resolve(Response.json(quote(0))));assert.equal(h.value.pricePreview,null);assert.match(h.value.priceError,/account changed/i);}
 finally{await h.stop();}
});
test('A to B to A cannot revive an earlier quote with the same string key',async()=>{
 const pending=later(),h=await harness(async(url,init,n)=>n===1?Response.json(quote(0)):pending.promise.then(()=>Response.json(quote(500))));
 try{h.setActor('B');await h.render({userId:'B'});assert.equal(h.value.pricePreview,null);h.setActor('A');await h.render({userId:'A'});assert.equal(h.value.pricePreview,null);await act(async()=>pending.resolve(Response.json(quote(500))));assert.equal(h.value.pricePreview.totalCents,500);}
 finally{await h.stop();}
});
test('malformed and negative preview totals never enable confirmation',async()=>{
 for(const body of [{...quote(-1)},{...quote(100),serviceFeeCents:10},{totalCents:100}]){
  const h=await harness(async()=>Response.json(body));try{assert.equal(h.value.pricePreview,null);assert.match(h.value.priceError,/unavailable/i);}finally{await h.stop();}
 }
});
