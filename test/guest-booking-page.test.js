import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transform} from 'esbuild';
import * as guestRules from '../src/lib/guestBooking.js';
import {formatParkingCents,savedPricingReceipt} from '../src/lib/bookingPricingPresentation.js';
import {scheduledCancellationText} from '../src/lib/bookingCancellation.js';
import {CANCELLATION_REASONS} from '../src/lib/cancellationReasons.js';

const source=(await readFile(new URL('../src/components/GuestBookingPage.jsx',import.meta.url),'utf8')).replace(/^import .*\n/gm,'').replace('export default function','function');
const compiled=await transform(source,{loader:'jsx'});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const walk=(node,out=[])=>{if(!node||typeof node!=='object')return out;out.push(node);for(const child of React.Children.toArray(node.props?.children))walk(child,out);return out;};
const result=(booking=null,pending=false)=>({booking,pending});
const paid=(changes={})=>({id:42,listing_id:7,status:'confirmed',application_state:'applied',paid_at:new Date(Date.now()-1800000).toISOString(),
  startsAt:new Date(Date.now()-1800000).toISOString(),endsAt:new Date(Date.now()+1800000).toISOString(),hours:1,total:11.5,
  spot_label:'B',vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'GUEST 12',property_time_zone:'America/Toronto',
  listings:{title:'Synthetic parking',address:'Synthetic location'},...changes});

function harness({hash='',search='',reply=async()=>({ok:true,body:result()}),onFindParking=()=>{}}={}){
 const slots=[],effects=[],requests=[],writes=[],history=[],timers=new Map(),redirects=[];
 let cursor=0,dirty=false,tree,timer=0;
 const location={hash,search,pathname:'/guest-booking',assign:url=>redirects.push(url)};
 const window={location,history:{state:null,replaceState(state,title,url){history.push(url);location.hash='';}},setTimeout:fn=>{timers.set(++timer,fn);return timer;},clearTimeout:id=>timers.delete(id)};
 const values={React,...guestRules,formatParkingCents,savedPricingReceipt,scheduledCancellationText,CANCELLATION_REASONS,window,
  crypto:{randomUUID:()=> '00000000-0000-4000-8000-00000000c201'},
  fetch:async(path,options={})=>{
   assert.ok(path.startsWith('/api/'),'guest page makes only same-origin application requests');
   requests.push({path,options,body:options.body?JSON.parse(options.body):null,hashAtRequest:location.hash});
   const answer=await reply(path,requests.at(-1));return {ok:answer.ok!==false,status:answer.status||200,json:async()=>answer.body};
  },
  useState(initial){const n=cursor++;if(!(n in slots))slots[n]={value:typeof initial==='function'?initial():initial};return [slots[n].value,next=>{writes.push(n);const value=typeof next==='function'?next(slots[n].value):next;if(value!==slots[n].value){slots[n].value=value;dirty=true;}}];},
  useRef(initial){const n=cursor++;return slots[n]||(slots[n]={current:initial});},
  useEffect(fn,deps){const n=cursor++,old=slots[n];if(!old||deps.some((value,i)=>value!==old.deps[i])){slots[n]={deps,cleanup:old?.cleanup};effects.push(()=>{slots[n].cleanup?.();slots[n].cleanup=fn();});}}
 };
 const Page=new Function(...Object.keys(values),compiled.code+';return GuestBookingPage;')(...Object.values(values));
 function render(){let guard=0;do{dirty=false;cursor=0;tree=Page({onFindParking});for(const effect of effects.splice(0))effect();assert.ok(++guard<10,'guest page effects settle');}while(dirty);return tree;}
 const flush=async()=>{await tick();render();await tick();render();};
 render();
 return {requests,writes,history,redirects,timers,location,render,flush,
  html:()=>renderToStaticMarkup(render()),
  find:predicate=>{const hit=walk(render()).find(predicate);assert.ok(hit,'expected guest page control');return hit;},
  async timer(){const entry=timers.entries().next().value;if(!entry)return false;timers.delete(entry[0]);await entry[1]();await flush();return true;},
  stop(){for(const slot of slots)slot?.cleanup?.();}
 };
}

test('email capability is stripped before its one explicit POST exchange; subsequent reads contain no token',async()=>{
 const h=harness({hash:'#access=synthetic.private.token',reply:async path=>({body:path==='/api/guest-session'?{guest:true}:result(paid())})});try{
  await h.flush();assert.equal(h.location.hash,'');assert.equal(h.history[0],'/guest-booking');
  assert.deepEqual(h.requests.map(request=>request.path),['/api/guest-session','/api/guest-booking']);
  assert.equal(h.requests[0].hashAtRequest,'');assert.deepEqual(h.requests[0].body,{action:'exchange',token:'synthetic.private.token'});
  for(const request of h.requests){assert.equal(request.options.credentials,'same-origin');assert.equal(request.options.headers?.Authorization,undefined);assert.ok(!request.path.includes('token'));}
  assert.match(h.html(),/Booking confirmed/);assert.match(h.html(),/Spot|Parking spot/);assert.match(h.html(),/GUEST 12/);
 }finally{h.stop();}
});

test('Stripe return parameters never confirm parking while the server reports a pending payment',async()=>{
 const h=harness({search:'?checkout=returned&booking_success=1&session_id=forged',reply:async()=>({body:result(null,true)})});try{
  await h.flush();assert.match(h.html(),/Waiting for payment confirmation/);assert.doesNotMatch(h.html(),/>Booking confirmed</);
  assert.ok(h.requests.every(request=>request.options.method==='GET'));
  let polls=0;while(await h.timer()){assert.ok(++polls<20,'polling is bounded');}
  assert.equal(h.requests.length,12);assert.equal(h.timers.size,0);
 }finally{h.stop();}
});

test('rejected, disputed, missing-paid and unapplied guest records do not grant confirmation or additional time',async()=>{
 for(const booking of [paid({application_state:'rejected'}),paid({status:'disputed'}),paid({paid_at:null}),paid({application_state:'pending'})]){
  const h=harness({reply:async()=>({body:result(booking)})});try{
   await h.flush();assert.match(h.html(),/Booking needs review/);assert.doesNotMatch(h.html(),/>Booking confirmed</);
   assert.doesNotMatch(h.html(),/Review additional time|Submit request/);
  }finally{h.stop();}
 }
});

test('an expired access link reveals an error, performs no reservation read, and keeps map navigation usable',async()=>{
 let navigations=0;const h=harness({hash:'#access=expired',onFindParking:()=>navigations++,reply:async()=>({ok:false,status:401,body:{error:'This guest booking link is invalid or expired.'}})});try{
  await h.flush();assert.match(h.html(),/invalid or expired/);assert.equal(h.requests.length,1);
  h.find(node=>node.type==='button'&&node.props.children==='Find parking on the map').props.onClick();assert.equal(navigations,1);
  assert.doesNotMatch(h.html(),/>Booking confirmed</);
 }finally{h.stop();}
});

test('leaving the guest page while a read is pending suppresses every stale state write',async()=>{
 const pending=deferred(),h=harness({reply:()=>pending.promise});await tick();h.stop();const writes=h.writes.length;
 pending.resolve({body:result(paid())});await tick();assert.equal(h.writes.length,writes);
});

test('guest additional-time review is a preview and changing hours invalidates that quote before payment',async()=>{
 const h=harness({reply:async(path,request)=>({body:path==='/api/guest-booking'?result(paid()):{
  subtotalCents:100,serviceFeeCents:15,totalCents:115,endsAt:new Date(Date.now()+5400000).toISOString(),timeZone:'America/Toronto'}})});try{
  await h.flush();await h.find(node=>node.type==='button'&&node.props.children==='Review additional time').props.onClick();h.render();
  const preview=h.requests.find(request=>request.path==='/api/create-extend-session');assert.equal(preview.body.preview,true);
  const stale=h.find(node=>node.type==='button'&&node.props.children==='Pay for additional time').props.onClick;
  h.find(node=>node.type==='input'&&node.props.id==='guest-added-hours').props.onChange({target:{value:'2'}});h.render();
  await stale();assert.equal(h.requests.filter(request=>request.path==='/api/create-extend-session').length,1);
  assert.equal(h.redirects.length,0);
 }finally{h.stop();}
});

test('cancelling an unpaid guest checkout targets its server-owned hold and refreshes without a second payment',async()=>{
 let released=false;const h=harness({reply:async(path,request)=>{
  if(path==='/api/cancel-booking-checkout'){assert.deepEqual(request.body,{holdId:'synthetic-hold'});released=true;return{body:{status:'released'}};}
  return{body:{booking:null,pending:!released,...(!released?{checkout:{holdId:'synthetic-hold'}}:{})}};
 }});try{
  await h.flush();await h.find(node=>node.type==='button'&&node.props.children==='Cancel unpaid checkout').props.onClick();await h.flush();
  assert.equal(released,true);assert.match(h.html(),/No confirmed reservation yet/);assert.equal(h.redirects.length,0);
  assert.ok(!h.requests.some(request=>request.path==='/api/create-checkout-session'));
 }finally{h.stop();}
});

test('changing cancellation reason clears consent and invalidates a cached submission callback',async()=>{
 const h=harness({reply:async()=>({body:result(paid())})});try{
  await h.flush();
  h.find(node=>node.type==='select'&&node.props.id==='guest-cancel-reason').props.onChange({target:{value:'driver_plans'}});h.render();
  h.find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:true}});h.render();
  const stale=h.find(node=>node.type==='button'&&node.props.children==='Submit request').props.onClick;
  h.find(node=>node.type==='select'&&node.props.id==='guest-cancel-reason').props.onChange({target:{value:'driver_access'}});h.render();
  await stale();assert.equal(h.requests.some(request=>request.path==='/api/cancel-booking'),false);
  assert.equal(h.find(node=>node.type==='button'&&node.props.children==='Submit request').props.disabled,true);
 }finally{h.stop();}
});

test('refreshing a pending checkout invalidates a cached unpaid-hold release callback',async()=>{
 const h=harness({reply:async()=>({body:{booking:null,pending:true,checkout:{holdId:'synthetic-hold'}}})});try{
  await h.flush();const stale=h.find(node=>node.type==='button'&&node.props.children==='Cancel unpaid checkout').props.onClick;
  h.find(node=>node.type==='button'&&node.props.children==='Refresh booking status').props.onClick();h.render();
  await stale();assert.equal(h.requests.some(request=>request.path==='/api/cancel-booking-checkout'),false);
 }finally{h.stop();}
});

test('unmounting blocks cached financial callbacks before they can submit a request',async()=>{
 for(const pending of [false,true]){
  const h=harness({reply:async()=>({body:pending?{booking:null,pending:true,checkout:{holdId:'synthetic-hold'}}:result(paid())})});
  await h.flush();const callback=h.find(node=>node.type==='button'&&node.props.children===(pending?'Cancel unpaid checkout':'Review additional time')).props.onClick;
  h.stop();const count=h.requests.length;await callback();assert.equal(h.requests.length,count);
 }
});

test('an additional-time preview arriving after duration changes cannot revive the old payment quote',async()=>{
 const pending=deferred(),h=harness({reply:async path=>path==='/api/create-extend-session'?pending.promise:{body:result(paid())}});try{
  await h.flush();const work=h.find(node=>node.type==='button'&&node.props.children==='Review additional time').props.onClick();await tick();
  h.find(node=>node.type==='input'&&node.props.id==='guest-added-hours').props.onChange({target:{value:'2'}});h.render();
  pending.resolve({body:{subtotalCents:100,serviceFeeCents:15,totalCents:115,endsAt:new Date(Date.now()+5400000).toISOString()}});
  await work;h.render();assert.equal(walk(h.render()).some(node=>node.type==='button'&&node.props.children==='Pay for additional time'),false);
 }finally{h.stop();}
});

test('manual refresh retries a transient access-link exchange without replaying a payment',async()=>{
 let exchanges=0;const h=harness({hash:'#access=synthetic.private.token',reply:async path=>{
  if(path==='/api/guest-session')return ++exchanges===1?{ok:false,status:503,body:{error:'Temporarily unavailable.'}}:{body:{guest:true}};
  return {body:result(paid())};
 }});try{
  await h.flush();assert.match(h.html(),/Temporarily unavailable/);assert.equal(exchanges,1);
  h.find(node=>node.type==='button'&&node.props.children==='Refresh booking status').props.onClick();await h.flush();
  assert.equal(exchanges,2);assert.match(h.html(),/Booking confirmed/);
  assert.equal(h.requests.filter(request=>request.path==='/api/guest-booking').length,1);
  assert.equal(h.requests.some(request=>/create.*session/.test(request.path)),false);
  assert.equal(h.location.hash,'');
 }finally{h.stop();}
});

test('pending additional-time checkout preserves the confirmed departure, blocks a second checkout and polls only reads',async()=>{
 const booking=paid(),h=harness({search:'?extension=success',reply:async()=>({body:{...result(booking),extensionCheckout:{holdId:'extension-hold',expiresAt:new Date(Date.now()+1800000).toISOString()}}})});try{
  await h.flush();const markup=h.html();assert.match(markup,/Booking confirmed/);assert.match(markup,/Additional-time checkout in progress/);
  assert.match(markup,/return alone does not grant additional parking time/);assert.doesNotMatch(markup,/Review additional time/);
  assert.equal(h.timers.size,1);await h.timer();assert.equal(h.requests.length,2);
  assert.ok(h.requests.every(request=>request.options.method==='GET'));
 }finally{h.stop();}
});

test('cancelling an unpaid extension refreshes its existing reservation without replaying a checkout',async()=>{
 let released=false;const h=harness({reply:async(path,request)=>{
  if(path==='/api/cancel-extension-checkout'){assert.deepEqual(request.body,{holdId:'extension-hold'});released=true;return{body:{status:'released'}};}
  return {body:{...result(paid()),extensionCheckout:released?null:{holdId:'extension-hold'}}};
 }});try{
  await h.flush();await h.find(node=>node.type==='button'&&node.props.children==='Cancel unpaid additional-time checkout').props.onClick();await h.flush();
  assert.equal(released,true);assert.match(h.html(),/Booking confirmed/);assert.match(h.html(),/Review additional time/);
  assert.doesNotMatch(h.html(),/Additional-time checkout in progress/);assert.equal(h.redirects.length,0);
  assert.equal(h.requests.some(request=>request.path==='/api/create-extend-session'),false);
 }finally{h.stop();}
});

test('Stripe return asserts its checkout and booking context without trusting those IDs as confirmation',async()=>{
 const h=harness({search:'?checkout=extension_returned&guest_checkout=hold-A&guest_booking=42',reply:async()=>({body:result(paid())})});try{
  await h.flush();assert.match(h.html(),/Booking confirmed/);
  h.find(node=>node.type==='button'&&node.props.children==='Refresh booking status').props.onClick();await h.flush();
  for(const request of h.requests){
   const query=new URL(request.path,'https://example.invalid').searchParams;
   assert.equal(query.get('expectedHoldId'),'hold-A');assert.equal(query.get('expectedBookingId'),'42');
   assert.equal(request.options.method,'GET');
  }
 }finally{h.stop();}
});

test('a replacement browser cookie error hides prior confirmation and every financial action',async()=>{
 let reads=0;const h=harness({reply:async()=>++reads===1?{body:result(paid())}:{ok:false,status:403,body:{error:'This browser is showing a different guest checkout. Open the matching booking email.'}}});try{
  await h.flush();const stale=h.find(node=>node.type==='button'&&node.props.children==='Review additional time').props.onClick;
  h.find(node=>node.type==='button'&&node.props.children==='Refresh booking status').props.onClick();await h.flush();
  assert.match(h.html(),/different guest checkout/);assert.doesNotMatch(h.html(),/Booking confirmed|Review additional time|Submit request/);
  assert.equal(new URL(h.requests.at(-1).path,'https://example.invalid').searchParams.get('expectedBookingId'),'42');
  const count=h.requests.length;await stale();assert.equal(h.requests.length,count);
 }finally{h.stop();}
});
