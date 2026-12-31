import assert from 'node:assert/strict';
import {before,beforeEach,after,mock,test} from 'node:test';

process.env.STRIPE_SECRET_KEY='sk_test_guest_api_fixture';
process.env.SUPABASE_URL='https://guest-api.invalid';
process.env.SUPABASE_ANON_KEY='synthetic-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY='synthetic-service';
process.env.APP_URL='https://guest-api.invalid';
process.env.GUEST_BOOKING_SECRET='guest-test-only-key-32-bytes-minimum-fixture';
process.env.GUEST_CHECKOUT_ENABLED='true';
process.env.VERCEL_ENV='preview';
process.env.VERCEL_PROJECT_ID='prj_guest_test_fixture';

const ID='00000000-0000-4000-8000-000000000011',OTHER='00000000-0000-4000-8000-000000000012';
const HOST='00000000-0000-4000-8000-000000000013',HOLD='10000000-0000-4000-8000-000000000011';
let helper,sessionHandler,bookingHandler,extendHandler,cancelHandler,lib;
let tables,participant,queries,requests;
const response=()=>({statusCode:200,headers:{},headersSent:false,
  status(n){this.statusCode=n;return this;},setHeader(k,v){this.headers[k]=v;},getHeader(k){return this.headers[k];},
  json(body){this.body=body;this.headersSent=true;return this;}});
function headers(token,{origin='https://guest-api.invalid'}={}) {
  return {host:'guest-api.invalid',origin,...(token?{cookie:`${helper.GUEST_COOKIE}=${token}`}:{})};
}
const token=(purpose='checkout')=>helper.createGuestToken({participantId:ID,purpose,expiresAt:participant.expiresAt,version:1});
async function run(handler,{method='GET',body,query={},access=token(),origin,extraHeaders={}}={}) {
  const res=response();
  await handler({method,body,query,headers:{...headers(access,{origin}),...extraHeaders}},res);
  return res;
}
before(async()=>{
  mock.method(globalThis,'fetch',async(input,options={})=>{
    const url=new URL(typeof input==='string'?input:input.url);
    assert.equal(url.origin,'https://guest-api.invalid','Tests never contact live providers');
    requests.push({path:url.pathname,method:options.method||'GET'});
    const table=url.pathname.split('/').at(-1);
    if(table==='guest_resolve_participant') {
      const args=JSON.parse(options.body);queries.push({table,args});
      return Response.json(args.p_id===ID?participant:null);
    }
    assert.equal(options.method||'GET','GET','Endpoint checks must not write bookings or payment data');
    assert.ok(Object.hasOwn(tables,table),`Unexpected table ${table}`);
    queries.push({table,params:url.searchParams});
    let rows=tables[table].filter(row=>[...url.searchParams].every(([k,v])=>{
      if(v.startsWith('eq.'))return String(row[k])===v.slice(3);
      if(v.startsWith('in.('))return v.slice(4,-1).split(',').includes(String(row[k]));
      if(v==='not.is.null')return row[k]!=null;
      return true;
    }));
    if(url.searchParams.has('limit'))rows=rows.slice(0,Number(url.searchParams.get('limit')));
    const selected=url.searchParams.get('select');
    if(selected&&selected!=='*')rows=rows.map(row=>Object.fromEntries(selected.split(',').filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]])));
    const one=(new Headers(options.headers).get('accept')||'').includes('vnd.pgrst.object');
    return Response.json(one?rows[0]??null:rows);
  });
  helper=await import('../api/_guest-booking.js');lib=await import('../api/_lib.js');
  for(const [object,name] of [[lib.stripe.accounts,'retrieve'],[lib.stripe.charges,'retrieve'],[lib.stripe.refunds,'create'],[lib.stripe.checkout.sessions,'create']]) {
    mock.method(object,name,()=>assert.fail('No Stripe mutation or provider lookup is needed by these checks'));
  }
  ({default:sessionHandler}=await import('../api/guest-session.js'));
  ({default:bookingHandler}=await import('../api/guest-booking.js'));
  ({default:extendHandler}=await import('../api/create-extend-session.js'));
  ({default:cancelHandler}=await import('../api/cancel-booking.js'));
});
beforeEach(()=>{
  process.env.GUEST_CHECKOUT_ENABLED='true';queries=[];requests=[];
  participant={id:ID,kind:'guest',isGuest:true,name:'Guest driver',email:'guest@example.invalid',version:1,
    vehicle:{vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'TEST 123'},
    expiresAt:new Date(Date.now()+86400000).toISOString(),bookingId:42,initialHoldId:HOLD};
  tables={bookings:[{id:42,listing_id:7,renter_id:ID,hours:1,total:11.5,subtotal:10,status:'confirmed',
    paid_at:new Date(Date.now()-600000).toISOString(),application_state:'applied',property_time_zone:'America/Toronto',
    spot_label:'A',pricing_quote:null,accepted_pricing_quote:null,cancellation_policy_version:null,
    vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'TEST 123',
    stripe_checkout_session_id:'cs_not_for_browser',stripe_connected_account_id:'acct_host',stripe_payment_intent_id:'pi_not_for_browser'}],
    booking_holds:[],booking_extensions:[],pending_booking_extensions:[],profiles:[{id:HOST,name:'Host'}],
    listings:[{id:7,host_id:HOST,title:'Test driveway',address:'Synthetic private address',lat:43,lng:-79,spaces:2,spots:[{forRent:true}],time_zone:'America/Toronto',availability:null,is_paused:false}]};
});
after(()=>mock.restoreAll());

test('guest feature metadata is public and never creates an account, session or reservation',async()=>{
  const res=await run(sessionHandler,{access:null});
  assert.equal(res.statusCode,200);assert.deepEqual(res.body,{enabled:true,guest:false});assert.equal(requests.length,0);
  process.env.GUEST_CHECKOUT_ENABLED='false';
  assert.deepEqual((await run(sessionHandler,{access:null})).body,{enabled:false,guest:false});
});
test('one signed guest cookie exposes only its owned confirmed reservation and safe display fields',async()=>{
  tables.bookings.push({...tables.bookings[0],id:99,renter_id:OTHER,total:999});
  const res=await run(bookingHandler,{query:{bookingId:99,renterId:OTHER}});
  assert.equal(res.statusCode,200);assert.equal(res.body.booking.id,42);assert.equal(res.body.booking.charged_total,11.5);
  assert.equal(res.body.booking.listings.address,'Synthetic private address');assert.ok(res.body.booking.sessionStartsAt);assert.ok(res.body.booking.sessionEndsAt);
  for(const secret of ['renter_id','stripe_checkout_session_id','stripe_payment_intent_id','stripe_connected_account_id','email','token'])assert.equal(res.body.booking[secret],undefined);
  assert.equal(res.headers['Cache-Control'],'private, no-store');assert.equal(res.headers['Referrer-Policy'],'no-referrer');
  assert.equal(queries.find(q=>q.table==='bookings').params.get('renter_id'),`eq.${ID}`);
});
test('existing guest access survives turning off NEW guest checkout',async()=>{
  process.env.GUEST_CHECKOUT_ENABLED='false';
  const res=await run(bookingHandler);assert.equal(res.statusCode,200);assert.equal(res.body.booking.id,42);
});
test('a return to an earlier guest tab cannot display the reservation from a replacement cookie',async()=>{
  const matching=await run(bookingHandler,{query:{expectedHoldId:HOLD,expectedBookingId:'42'}});
  assert.equal(matching.statusCode,200);assert.equal(matching.body.booking.id,42);
  for(const query of [{expectedHoldId:OTHER},{expectedBookingId:'99'},{expectedHoldId:''},{expectedBookingId:['42']}]) {
    queries=[];const res=await run(bookingHandler,{query});assert.equal(res.statusCode,403);
    assert.equal(queries.some(q=>q.table==='bookings'),false,'a scope assertion never selects another booking');
    assert.equal(res.body.booking,undefined);
  }
});
test('missing, forged, expired, revoked and foreign guest capabilities cannot read any booking',async()=>{
  for(const access of [null,token()+'x',helper.createGuestToken({participantId:OTHER,purpose:'checkout',expiresAt:participant.expiresAt})]) {
    queries=[];const res=await run(bookingHandler,{access});assert.equal(res.statusCode,401);assert.equal(queries.some(q=>q.table==='bookings'),false);
  }
  const expired=helper.createGuestToken({participantId:ID,purpose:'checkout',expiresAt:new Date(Date.now()-1000)}, {now:Date.now()-10000});
  assert.equal((await run(bookingHandler,{access:expired})).statusCode,401);
  const saved=token();participant.revokedAt=new Date().toISOString();assert.equal((await run(bookingHandler,{access:saved})).statusCode,401);
});
test('a secure email link exchanges by explicit same-origin POST into an HttpOnly cookie',async()=>{
  const manage=token('manage');
  const res=await run(sessionHandler,{method:'POST',body:{action:'exchange',token:manage},access:null});
  assert.equal(res.statusCode,200);assert.deepEqual(res.body,{guest:true});
  assert.match(res.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax/);assert.match(res.headers['Set-Cookie'],/^__Host-/);
  assert.equal((await run(sessionHandler,{method:'POST',body:{action:'exchange',token:manage},origin:'https://attacker.invalid'})).statusCode,403);
  assert.equal((await run(sessionHandler,{method:'GET',query:{token:manage},access:null})).body.guest,false);
  assert.equal((await run(sessionHandler,{method:'POST',body:{action:'exchange',token:token('checkout')},access:null})).statusCode,401);
});
test('a checkout return remains pending until the signed webhook creates a reservation',async()=>{
  tables.bookings=[];participant.bookingId=null;
  tables.booking_holds=[{id:HOLD,renter_id:ID,expires_at:participant.expiresAt,stripe_checkout_session_id:'cs_private'}];
  const res=await run(bookingHandler,{query:{checkout:'returned',booking_success:'1'}});
  assert.equal(res.statusCode,200);assert.equal(res.body.booking,null);assert.equal(res.body.pending,true);
  assert.deepEqual(res.body.checkout,{holdId:HOLD,expiresAt:participant.expiresAt});assert.doesNotMatch(JSON.stringify(res.body),/cs_private/);
});
test('rejected or unconfirmed financial audits cannot expose the precise driveway',async()=>{
  tables.bookings[0].application_state='rejected';
  const res=await run(bookingHandler);assert.equal(res.statusCode,200);
  assert.equal(res.body.booking.listings.lat,null);assert.notEqual(res.body.booking.listings.address,'Synthetic private address');
});
test('guest extension preview uses the saved price and returns the exact quote without touching Stripe',async()=>{
  const before=structuredClone(tables.bookings);
  const res=await run(extendHandler,{method:'POST',body:{bookingId:42,addedHours:1,preview:true}});
  assert.equal(res.statusCode,200);assert.equal(res.body.totalCents,1150);assert.equal(res.body.subtotalCents,1000);assert.equal(res.body.serviceFeeCents,150);
  assert.deepEqual(tables.bookings,before);
});
test('guest capabilities never grant staff/refund-lookup/partial-refund authority',async()=>{
  for(const body of [{action:'reviews'},{bookingId:42,action:'lookup'},{bookingId:42,action:'refund',reasonCode:'staff_error',amountCents:100}]) {
    const res=await run(cancelHandler,{method:'POST',body});assert.ok([400,403].includes(res.statusCode));
  }
  tables.bookings[0].renter_id=OTHER;
  assert.equal((await run(cancelHandler,{method:'POST',body:{bookingId:42,action:'cancel',reasonCode:'driver_plans'}})).statusCode,403);
  assert.equal((await run(cancelHandler,{method:'POST',body:{bookingId:42,action:'cancel',reasonCode:'driver_plans'},origin:'https://attacker.invalid'})).statusCode,403);
});


test('guest management exposes only a matching owned unpaid extension cancellation reference',async()=>{
 const extension={booking_id:42,renter_id:ID,hold_id:HOLD,stripe_checkout_session_id:'cs_extra',expected_connected_account_id:'acct_host',expected_total_cents:1150,added_hours:1};
 const hold={id:HOLD,listing_id:7,renter_id:ID,spot_label:'A',starts_at:'2030-01-01T11:00:00Z',ends_at:'2030-01-01T12:00:00Z',expires_at:'2030-01-01T11:30:00Z',stripe_checkout_session_id:'cs_extra',expected_connected_account_id:'acct_host',expected_total_cents:1150};
 tables.pending_booking_extensions=[extension];tables.booking_holds=[hold];
 const res=await run(bookingHandler);
 assert.equal(res.statusCode,200);assert.deepEqual(res.body.extensionCheckout,{holdId:HOLD,expiresAt:hold.expires_at});
 assert.doesNotMatch(JSON.stringify(res.body),/cs_extra|acct_host/);
 const p=queries.find(x=>x.table==='pending_booking_extensions').params;
 assert.equal(p.get('booking_id'),'eq.42');assert.equal(p.get('renter_id'),`eq.${ID}`);
 for(const changed of [{...extension,renter_id:OTHER},{...extension,booking_id:99},{...extension,stripe_checkout_session_id:'cs_other'},{...extension,expected_connected_account_id:'acct_other'}]){
  tables.pending_booking_extensions=[changed];assert.equal((await run(bookingHandler)).body.extensionCheckout,null);
 }
 tables.pending_booking_extensions=[extension];tables.booking_holds=[{...hold,renter_id:OTHER}];
 assert.equal((await run(bookingHandler)).body.extensionCheckout,null);
});


test('guest management cannot mutate or exchange from an alias different from its trusted return origin',async()=>{
 const mismatched={host:'another-preview.invalid'};
 const exchange=await run(sessionHandler,{method:'POST',body:{action:'exchange',token:token('manage')},extraHeaders:mismatched});
 assert.equal(exchange.statusCode,403);assert.equal(exchange.headers['Set-Cookie'],undefined);
 queries=[];
 const extension=await run(extendHandler,{method:'POST',body:{bookingId:42,addedHours:1,preview:true},extraHeaders:mismatched});
 assert.equal(extension.statusCode,403);assert.equal(queries.length,0);
});
