import test from 'node:test';
import assert from 'node:assert/strict';
import {newScheduledCancellationPolicy,bookingCancellationNoticeMs,scheduledCancellationText,
  SHORT_STAY_CANCELLATION_POLICY as V1,LONG_STAY_CANCELLATION_POLICY as V2} from '../src/lib/bookingCancellation.js';
import {evaluateCancellation} from '../api/_cancellation-policy.js';
import {decideRefund} from '../api/_refund-policy.js';
import {confirmationEmailHtml,hostBookingNotificationHtml} from '../api/_email.js';

const start=Date.parse('2030-01-04T14:00:00Z'),hour=3600000;
const scheduled=(version=V2,changes={})=>({renter_id:'driver',status:'confirmed',hours:744,total:287.5,
  paid_at:'2030-01-01T14:00Z',booking_date:'2030-01-04',start_hour:9,
  scheduled_starts_at:new Date(start).toISOString(),property_time_zone:'America/Toronto',cancellation_policy_version:version,...changes});
const evaluate=(booking,now,userId='driver')=>evaluateCancellation({booking,now:new Date(now),userId,hostId:'host'});

test('only new scheduled stays of at least 168 elapsed hours select the 24-hour terms',()=>{
  for(const hours of [1,24,167.75])assert.equal(newScheduledCancellationPolicy(hours),V1);
  for(const hours of [168,168.25,744,745])assert.equal(newScheduledCancellationPolicy(hours),V2);
  for(const value of [null,0,-1,NaN,Infinity,'invalid'])assert.equal(newScheduledCancellationPolicy(value),null);
});
test('the accepted 24-hour deadline includes the exact cutoff and rejects the next millisecond',()=>{
  for(const offset of [-1,0,1]){
    const result=evaluate(scheduled(),start-24*hour+offset);
    assert.equal(result.allowed,offset<=0);
    if(offset>0){assert.equal(result.code,'late');assert.match(result.message,/24 hours/);}
    else assert.equal(result.fullRefund,true);
  }
});
test('legacy months, unversioned bookings and extended short bookings keep one-hour terms',()=>{
  for(const version of [V1,null,undefined,'']){
    const b={...scheduled(),cancellation_policy_version:version};
    assert.equal(bookingCancellationNoticeMs(b),hour);
    assert.equal(evaluate(b,start-hour).allowed,true);
    assert.equal(evaluate(b,start-hour+1).code,'late');
  }
  assert.equal(evaluate(scheduled(V1,{hours:168}),start-2*hour).allowed,true);
});
test('saved terms govern independently of later duration changes and unknown versions fail closed',()=>{
  assert.equal(evaluate(scheduled(V2,{hours:1}),start-2*hour).allowed,false);
  assert.equal(evaluate(scheduled('future-unknown'),start-48*hour).code,'support_required');
  assert.match(scheduledCancellationText('future-unknown'),/support review/);
});
test('the Host cutoff and Book Now support path remain unchanged',()=>{
  assert.equal(evaluate(scheduled(),start-1,'host').allowed,true);
  assert.equal(evaluate(scheduled(),start,'host').code,'started');
  assert.equal(evaluate(scheduled(V1,{booking_date:null,start_hour:null}),start-48*hour).code,'book_now');
});
test('an ordinary long-stay Driver cancellation refunds the full original dollars as integer cents',()=>{
  const result=decideRefund({user:{id:'driver'},booking:scheduled(),hostId:'host',now:new Date(start-24*hour),
    body:{action:'cancel',reasonCode:'driver_plans',explanation:'Synthetic policy test'}});
  assert.equal(result.error,undefined);assert.equal(result.amount,28750);assert.equal(result.gross,28750);
});
test('Driver and Host confirmations state the accepted terms including the refundable fee',()=>{
  for(const render of [confirmationEmailHtml,hostBookingNotificationHtml]){
    const base={bookingId:1,bookingScheduled:true};
    const html=render({...base,cancellationPolicyVersion:V2});
    assert.match(html,/24 hours before arrival/);assert.match(html,/including the service fee/);
    assert.doesNotMatch(html,/one hour before arrival/);
    assert.match(render({...base,cancellationPolicyVersion:V1}),/one hour before arrival/);
    assert.match(render({...base,bookingScheduled:false,cancellationPolicyVersion:V1}),/Book Now starts immediately/);
    assert.doesNotMatch(render({bookingId:1}),/Accepted cancellation terms/);
  }
});
