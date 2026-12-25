import * as bookingCancellation from '../src/lib/bookingCancellation.js';
import {bookingPricingSummary} from '../src/lib/bookingPricingPresentation.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transform} from 'esbuild';
import {matchesBookingDateRange} from '../src/lib/bookingDateFilter.js';
import {getBookingDisplayStatus,cancellationDeadlineError} from '../src/lib/bookingTime.js';
import {canReadCancelledBookingTitle,privateBookingListing} from '../src/lib/privateListingAccess.js';

// Run the real component, including its action and load effect. External
// services and visual children are replaced; no live bookings are changed.
const source=await readFile(process.env.QA_DRIVER_BOOKINGS_SOURCE_FILE||new URL('../src/App.jsx',import.meta.url),'utf8');
const begin=source.indexOf('function MyBookingsView(');
const whole=source.slice(begin,source.indexOf('function ReviewModal(',begin));
const compiled=await transform(whole,{loader:'jsx'});
const names=[...whole.matchAll(/const \[(\w+), \w+\] = useState/g)].map(m=>m[1]);
const windowCode=source.slice(source.indexOf('function clientBookingWindow('),source.indexOf('async function requestBookingCancellation('));
const helpers=new Function(windowCode+';return {clientBookingWindow,clientBookingDisplay};')();
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const later=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const row=(status='confirmed')=>({id:42,listing_id:7,status,hours:1,total:17.25,paid_at:'2050-10-01T00:00Z',booking_date:'2050-10-20',start_hour:9,scheduled_starts_at:'2050-10-20T13:00Z',property_time_zone:'America/Toronto',listings:{title:'Fixture driveway',address:'PRIVATE ADDRESS'}});
const success=bookings=>Response.json({bookings});
const nodes=tree=>!React.isValidElement(tree)?[]:[tree,...React.Children.toArray(tree.props.children).flatMap(nodes)];
const text=node=>!React.isValidElement(node)?String(node??''):React.Children.toArray(node.props.children).map(text).join('');
function harness({fetcher=async()=>success([]),auth=async()=>({data:{session:{access_token:'A-token',user:{id:'A'}}}}),photo=async()=>null,highlightBookingId}={}){
  const state={},requests=[],photos=[],effects=[],refs=[],cleanups=new Map(),dependencies=new Map();let cursor=0,refCursor=0,tree;
  const components=Object.fromEntries([...whole.matchAll(/<([A-Z]\w*)\b/g)].map(m=>[m[1],props=>React.createElement('span',null,props.children)]));
  const values={...bookingCancellation,bookingPricingSummary,React,...components,...helpers,matchesBookingDateRange,getBookingDisplayStatus,cancellationDeadlineError,
    C:new Proxy({},{get:()=>'#000'}),money:v=>'$'+Number(v).toFixed(2),bookingEventFromRow:()=>null,
    useState:initial=>{const key=names[cursor++];if(!(key in state))state[key]=typeof initial==='function'?initial():initial;return [state[key],v=>{state[key]=typeof v==='function'?v(state[key]):v;}];},
    useRef:initial=>refs[refCursor++]||(refs[refCursor-1]={current:initial}),useEffect:(fn,deps)=>effects.push({fn,deps}),
    useBookingCancellation:()=>({target:null,busy:false,error:'',notice:''}),
    supabase:{auth:{getSession:auth}},fetch:(url,init)=>{requests.push({url,...init});return fetcher(url,init);},
    fetchPrivateCoverDataUrl:(...args)=>{photos.push(args);return photo(...args);},setInterval:()=>1,clearInterval:()=>{},
  };
  const View=new Function(...Object.keys(values),compiled.code+';return MyBookingsView;')(...Object.values(values));
  function render(){cursor=0;refCursor=0;effects.length=0;tree=View({user:{id:'A'},highlightBookingId});return tree;}
  function commit(){render();effects.forEach(({fn,deps},i)=>{const previous=dependencies.get(i);if(previous&&deps.every((v,j)=>Object.is(v,previous[j])))return;cleanups.get(i)?.();dependencies.set(i,deps);cleanups.set(i,fn());});render();}
  function button(label){return nodes(tree).find(n=>n.type==='button'&&text(n)===label);}
  return {state,requests,photos,render,commit,button,html:()=>renderToStaticMarkup(tree),click(label){const b=button(label);assert.ok(b,'Missing button: '+label);assert.ok(!b.props.disabled);b.props.onClick();commit();},stop(){for(const cleanup of cleanups.values())if(typeof cleanup==='function')cleanup();}};
}

test('Driver can retry an actual failed booking read without leaving My bookings',async()=>{
  let count=0;const h=harness({fetcher:async()=>++count===1?Response.json({},{status:503}):success([row()])});
  h.commit();await tick();h.render();assert.match(h.html(),/role="alert"/);assert.match(h.html(),/couldn&#x27;t load/);
  h.click('Retry bookings');assert.ok(h.button('Loading bookings…').props.disabled);assert.doesNotMatch(h.html(),/couldn&#x27;t load|don't have any bookings/);
  await tick();h.render();assert.match(h.html(),/Fixture driveway/);assert.ok(h.button('Refresh bookings'));assert.equal(h.requests.length,2);
  for(const request of h.requests){assert.equal(request.url,'/api/account-bookings?view=driver');assert.equal(request.headers.Authorization,'Bearer A-token');assert.equal(request.cache,'no-store');assert.equal(request.method,undefined);}
  h.stop();
});
test('Refresh picks up Host cancellation and retains the selected date range',async()=>{
  let count=0;const h=harness({fetcher:async()=>success([row(++count===1?'confirmed':'refunded')])});h.commit();await tick();
  h.state.fromDate='2050-10-20';h.state.toDate='2050-10-20';h.render();assert.match(h.html(),/Upcoming/);
  h.click('Refresh bookings');assert.doesNotMatch(h.html(),/PRIVATE ADDRESS/);await tick();h.render();
  assert.match(h.html(),/Cancelled/);assert.equal(h.state.fromDate,'2050-10-20');assert.equal(h.state.toDate,'2050-10-20');assert.equal(h.state.dbBookings[0].canCancel,false);h.stop();
});
test('BUG-005485 past cancelled booking retains its title when collapsed, expanded and refreshed',async()=>{
  const original={id:7,title:'Driveway at 123 Fixture Lane',address:'SEPARATE PRIVATE ADDRESS',lat:43.123456,lng:-79.123456,
    spots:[{lat:43.123456}],description:'PRIVATE ACCESS CODE',profiles:{name:'PRIVATE HOST NAME'}};
  const b={...row('refunded'),renter_id:'A',application_state:'applied',paid_at:'2020-10-01T00:00Z',
    booking_date:'2020-10-20',scheduled_starts_at:'2020-10-20T13:00Z',stripe_checkout_session_id:'cs_fixture_paid'};
  b.listings=privateBookingListing(original,false,canReadCancelledBookingTitle({userId:'A',listingId:7,booking:b}));
  const h=harness({fetcher:async()=>success([b])});
  try{
    h.commit();await tick();h.render();
    for(const action of [null,'View details+','Hide details−','Refresh bookings']) {
      if(action){h.click(action);await tick();h.render();}
      const html=h.html();assert.match(html,/Driveway at 123 Fixture Lane/);assert.match(html,/Cancelled/);
      assert.doesNotMatch(html,/Private parking|SEPARATE PRIVATE ADDRESS|PRIVATE ACCESS CODE|PRIVATE HOST NAME|43\.123456/);
    }
    assert.equal(h.state.dbBookings[0].canCancel,false);assert.equal(h.state.dbBookings[0].canReview,false);
    assert.equal(h.photos.length,0,'Cancelled history never requests private photos');
  }finally{h.stop();}
});
test('refreshed empty history is a successful read, distinct from loading or failure',async()=>{
  const h=harness();h.commit();assert.ok(h.button('Loading bookings…').props.disabled);assert.match(h.html(),/role="status"/);assert.doesNotMatch(h.html(),/don't have any bookings/);
  await tick();h.render();assert.match(h.html(),/don&#x27;t have any bookings/);h.click('Refresh bookings');await tick();h.render();assert.ok(h.button('Refresh bookings'));assert.equal(h.requests.length,2);h.stop();
});
test('late private cover from a previous read cannot paint the refreshed booking',async()=>{
  const oldPhoto=later();let count=0;const h=harness({fetcher:async()=>success([row()]),photo:()=>++count===1?oldPhoto.promise:Promise.resolve('CURRENT IMAGE')});
  h.commit();await tick();h.render();h.click('Refresh bookings');assert.equal(h.requests[0].signal.aborted,true);await tick();h.render();oldPhoto.resolve('STALE IMAGE');await tick();
  assert.equal(h.state.dbBookings[0].listing.img,'CURRENT IMAGE');h.stop();
});
test('repeated failures remain retryable, and unmount retires a pending retry',async()=>{
  const pending=later();let count=0;const h=harness({fetcher:async()=>++count<3?Response.json({},{status:503}):pending.promise});h.commit();await tick();h.render();h.click('Retry bookings');await tick();h.render();assert.ok(h.button('Retry bookings'));
  h.click('Retry bookings');await tick();h.stop();const saved=structuredClone(h.state);pending.resolve(success([row()]));await tick();assert.deepEqual(h.state,saved);assert.equal(h.requests[2].signal.aborted,true);assert.equal(h.photos.length,0);
});
test('retry rechecks the account before reading private bookings',async()=>{
  let owner='A';const h=harness({auth:async()=>({data:{session:{access_token:owner+'-token',user:{id:owner}}}}),fetcher:async()=>Response.json({},{status:503})});h.commit();await tick();h.render();owner='B';h.click('Retry bookings');await tick();h.render();assert.equal(h.requests.length,1);assert.ok(h.button('Retry bookings'));assert.deepEqual(h.state.dbBookings,[]);h.stop();
});

test('actual booking load retains the property zone so the displayed date and filter agree',async()=>{
  const b={...row(),booking_date:'2050-10-20',start_hour:21,scheduled_starts_at:'2050-10-21T01:00Z'};
  const h=harness({fetcher:async()=>success([b])});h.commit();await tick();h.render();
  assert.match(h.state.dbBookings[0].date,/Oct 20, 2050/);
  assert.equal(h.state.dbBookings[0].timeZoneLabel,'America/Toronto local time');
  h.state.fromDate='2050-10-20';h.state.toDate='2050-10-20';h.render();assert.match(h.html(),/Fixture driveway/);assert.match(h.html(),/Showing 1 of 1 bookings/);
  h.state.fromDate='2050-10-21';h.state.toDate='2050-10-21';h.render();assert.doesNotMatch(h.html(),/Fixture driveway/);assert.match(h.html(),/No bookings found for these dates/);h.stop();
});

test('BUG-005465 reservation references use each saved booking ID, independent of listing and list order',async()=>{
  let rows=[{...row(),id:82},{...row(),id:81}];
  const h=harness({fetcher:async()=>success(rows)});
  try{
    h.commit();await tick();h.render();
    let html=h.html();assert.match(html,/Reservation #PK-82/);assert.match(html,/Reservation #PK-81/);
    assert.doesNotMatch(html,/Reservation #PK-db-|Reservation #PK-7\b/);
    rows=[rows[1],rows[0]];h.click('Refresh bookings');await tick();h.render();html=h.html();
    assert.ok(html.indexOf('Reservation #PK-81')<html.indexOf('Reservation #PK-82'));
    h.state.fromDate='2050-10-21';h.render();assert.doesNotMatch(h.html(),/Reservation #PK-/);
  }finally{h.stop();}
});

test('BUG-005465 a historical reservation number remains visible while collapsed, expanded and email-highlighted',async()=>{
  for(const status of ['completed','refunded']){
    const h=harness({fetcher:async()=>success([{...row(status),id:81}]),highlightBookingId:'81'});
    try{
      h.commit();await tick();h.render();
      for(const action of [null,'Hide details−','View details+','Refresh bookings']){
        if(action){h.click(action);await tick();h.render();}
        assert.equal((h.html().match(/Reservation #PK-81/g)||[]).length,1);
      }
    }finally{h.stop();}
  }
});

test('immediate booking date stays aligned with the property display after refreshing',async()=>{
  const b={...row(),booking_date:null,start_hour:null,scheduled_starts_at:null,paid_at:'2050-10-21T01:00Z'};
  const h=harness({fetcher:async()=>success([b])});h.commit();await tick();h.state.fromDate='2050-10-20';h.state.toDate='2050-10-20';h.render();
  assert.match(h.html(),/Fixture driveway/);assert.match(h.state.dbBookings[0].date,/Oct 20, 2050/);
  h.click('Refresh bookings');await tick();h.render();assert.match(h.html(),/Showing 1 of 1 bookings/);assert.equal(h.state.fromDate,'2050-10-20');h.stop();
});

test('Driver cancellation action expires at the one-hour boundary without reloading bookings',async()=>{
  const b=row(),h=harness({fetcher:async()=>success([b])});h.commit();await tick();h.render();assert.match(h.html(),/Cancel booking/);assert.equal(h.state.dbBookings[0].canCancel,true);
  const deadline=Date.parse(b.scheduled_starts_at)-3600000;h.state.currentTime=deadline;h.render();assert.match(h.html(),/Cancel booking/);
  h.state.currentTime=deadline+1;h.render();assert.doesNotMatch(h.html(),/Cancel booking/);assert.match(h.html(),/Upcoming/);assert.equal(h.requests.length,1);assert.equal(h.state.dbBookings[0].canCancel,true);h.stop();
});

for (const status of ['completed','refunded']) {
  test(`email-highlighted ${status} booking can collapse, expand and retain its choice on refresh`,async()=>{
    const h=harness({fetcher:async()=>success([row(status)]),highlightBookingId:'42'});
    h.commit();await tick();h.render();
    assert.match(h.html(),/PRIVATE ADDRESS/);
    assert.match(h.html(),/America\/Toronto local time/);
    assert.match(h.html(),/aria-expanded="true"/);
    h.click('Hide details−');
    assert.doesNotMatch(h.html(),/PRIVATE ADDRESS/);
    assert.match(h.html(),/aria-expanded="false"/);
    assert.ok(h.button('View details+'));
    h.click('Refresh bookings');await tick();h.render();
    assert.doesNotMatch(h.html(),/PRIVATE ADDRESS/);
    h.click('View details+');
    assert.match(h.html(),/PRIVATE ADDRESS/);
    assert.match(h.html(),/aria-expanded="true"/);
    h.stop();
  });
}
test('unhighlighted past bookings stay collapsed and upcoming bookings stay expanded',async()=>{
  for(const status of ['completed','refunded','confirmed']){
    const h=harness({fetcher:async()=>success([row(status)])});h.commit();await tick();h.render();
    if(status==='confirmed') {assert.match(h.html(),/PRIVATE ADDRESS/);assert.ok(!h.button('View details+'));}
    else {assert.doesNotMatch(h.html(),/PRIVATE ADDRESS/);h.click('View details+');assert.match(h.html(),/PRIVATE ADDRESS/);h.click('Hide details−');assert.doesNotMatch(h.html(),/PRIVATE ADDRESS/);}
    h.stop();
  }
});



test('Driver history derives each cancellation deadline from its saved terms, including legacy months',async()=>{
 const start=Date.parse(row().scheduled_starts_at);
 const rows=[{...row(),id:42,hours:744,cancellation_policy_version:bookingCancellation.LONG_STAY_CANCELLATION_POLICY},
  {...row(),id:43,hours:744,cancellation_policy_version:bookingCancellation.SHORT_STAY_CANCELLATION_POLICY},
  {...row(),id:44,hours:168,cancellation_policy_version:null},{...row(),id:45,cancellation_policy_version:'unknown'}];
 const h=harness({fetcher:async()=>success(rows)});
 try{h.commit();await tick();h.render();
  const [long,legacy,extended,unknown]=h.state.dbBookings;
  assert.equal(long.cancellationDeadline,start-24*3600000);
  assert.equal(legacy.cancellationDeadline,start-3600000);assert.equal(extended.cancellationDeadline,start-3600000);
  assert.ok(Number.isNaN(unknown.cancellationDeadline));assert.equal(unknown.canCancel,false);
  assert.match(h.html(),/Cancel at least 24 hours before arrival/);
 }finally{h.stop();}
});
