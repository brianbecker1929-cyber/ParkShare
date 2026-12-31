import assert from 'node:assert/strict';
import test from 'node:test';
import {createRefundHandler} from '../api/_booking-refund-handler.js';
import {LONG_STAY_CANCELLATION_POLICY} from '../src/lib/bookingCancellation.js';

const GUEST='00000000-0000-4000-8000-00000000a201';
const OTHER='00000000-0000-4000-8000-00000000a202';
const HOST='00000000-0000-4000-8000-00000000a203';
function fixture({owner=GUEST,changes={}}={}){
  const writes=[],reads=[],providerCalls=[];
  const booking={id:42,listing_id:7,renter_id:owner,hours:1,total:11.5,status:'confirmed',paid_at:new Date().toISOString(),
    booking_date:'2030-01-01',start_hour:9,scheduled_starts_at:new Date(Date.now()+48*3600000).toISOString(),
    property_time_zone:'America/Toronto',stripe_payment_intent_id:'pi_synthetic',stripe_charge_id:'ch_synthetic',
    stripe_connected_account_id:'acct_synthetic',...changes};
  const db={from(table){
    const filters=[];
    const q={select(){reads.push(table);return q;},eq(k,v){filters.push([k,v]);return q;},order(){return q;},limit(){return q;},
      upsert(value){writes.push({table,value});return Promise.resolve({data:null,error:null});},
      single:async()=>({data:table==='bookings'?booking:table==='listings'?{host_id:HOST}:null,error:null})};
    return q;
  }};
  const payments=new Proxy({}, {get(_target,name){providerCalls.push(name);assert.fail('Denied/review-only guest action must not invoke Stripe');}});
  const actor={id:GUEST,email:'guest@example.invalid',name:'Guest driver',isGuest:true,guest:true,user_metadata:{role:'host'}};
  const handler=createRefundHandler({db,payments,authenticate:async()=>actor,live:false});
  async function call(body){const res={headers:{},status(code){this.code=code;return this;},setHeader(k,v){this.headers[k]=v;},json(value){this.body=value;return this;}};
    await handler({method:'POST',headers:{origin:'https://guest.invalid'},body:{bookingId:42,...body}},res);return res;}
  return {call,writes,reads,providerCalls,booking};
}

test('a guest reservation principal cannot list staff review queues',async()=>{
  const f=fixture(),r=await f.call({action:'reviews'});
  assert.equal(r.code,403);assert.match(r.body.error,/Staff access/);assert.deepEqual(f.reads,[]);assert.deepEqual(f.providerCalls,[]);
});

test('own guest booking cannot expose Host/staff refund operation lookup',async()=>{
  const f=fixture(),r=await f.call({action:'lookup'});
  assert.equal(r.code,403);assert.match(r.body.error,/Host or staff/);
  assert.equal(f.reads.includes('booking_refund_operations'),false);assert.deepEqual(f.providerCalls,[]);
});

test('guessing another guest booking number is refused before any financial lookup or mutation',async()=>{
  const f=fixture({owner:OTHER}),r=await f.call({action:'cancel',reasonCode:'driver_plans'});
  assert.equal(r.code,403);assert.equal(r.body.code,'forbidden');assert.deepEqual(f.writes,[]);assert.deepEqual(f.providerCalls,[]);
});

test('guest cannot request arbitrary partial refunds or choose a Host cancellation reason',async()=>{
  for(const body of [{action:'refund',reasonCode:'host_partial',amountCents:1,requestId:'10000000-0000-4000-8000-000000000001'},
    {action:'cancel',reasonCode:'host_unavailable'}]){
    const f=fixture(),r=await f.call(body);assert.ok([400,403].includes(r.code));assert.deepEqual(f.writes,[]);assert.deepEqual(f.providerCalls,[]);
  }
});

test('guest cannot supply financial authority fields or select the fee payer',async()=>{
  for(const key of ['feePayer','fee_payer','actor','role','processingFee','reimbursementCents']){
    const f=fixture(),r=await f.call({action:'cancel',reasonCode:'driver_plans',[key]:'host'});
    assert.equal(r.code,400,key);assert.deepEqual(f.writes,[]);assert.deepEqual(f.providerCalls,[]);
  }
});

test('guest Book Now cancellation keeps the existing support-review boundary',async()=>{
  const f=fixture({changes:{booking_date:null,start_hour:null,scheduled_starts_at:null}}),r=await f.call({action:'cancel',reasonCode:'driver_plans'});
  assert.equal(r.code,409);assert.deepEqual(f.writes,[]);assert.deepEqual(f.providerCalls,[]);
});

test('guest short-stay and long-stay late cancellations preserve accepted notice rules',async()=>{
  for(const changes of [{scheduled_starts_at:new Date(Date.now()+30*60000).toISOString()},
    {hours:168,cancellation_policy_version:LONG_STAY_CANCELLATION_POLICY,scheduled_starts_at:new Date(Date.now()+2*3600000).toISOString()}]){
    const f=fixture({changes}),r=await f.call({action:'cancel',reasonCode:'driver_plans'});
    assert.equal(r.code,409);assert.deepEqual(f.writes,[]);assert.deepEqual(f.providerCalls,[]);
  }
});

test('guest can submit their own access problem for support review without granting time or issuing a refund',async()=>{
  const f=fixture(),r=await f.call({action:'cancel',reasonCode:'driver_access',explanation:'The driveway is blocked.'});
  assert.equal(r.code,202);assert.equal(r.body.reviewRequired,true);assert.equal(r.body.bookingStatus,'confirmed');
  assert.equal(f.writes.length,1);assert.equal(f.writes[0].table,'booking_cancellation_reviews');
  assert.equal(f.writes[0].value.requested_by,GUEST);assert.equal(f.writes[0].value.booking_id,42);
  assert.deepEqual(f.providerCalls,[]);
});
