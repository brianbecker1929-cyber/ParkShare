import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {getSessionWindow} from '../api/_booking-rules.js';
import {formatBookingEmailTimes} from '../api/_booking-email-times.js';
import {deriveEmailSpotStates} from '../api/_driveway-image.js';
import {confirmationEmailHtml,hostBookingNotificationHtml,extensionConfirmedHtml,hostExtensionConfirmedHtml,refundConfirmedHtml} from '../api/_email.js';
import {guestBookingEmailLinks} from '../api/_guest-email.js';
import {verifyGuestToken} from '../api/_guest-booking.js';

process.env.APP_URL='https://guest-mail-review.invalid';
process.env.SUPABASE_URL='https://guest-mail-db.invalid';
process.env.GUEST_BOOKING_SECRET='guest-email-test-only-key-32-bytes-minimum';
const ID='00000000-0000-4000-8000-000000000011';
const guest={id:ID,kind:'guest',isGuest:true,name:'Guest driver',email:'guest@example.invalid',version:1,bookingId:42,
  expiresAt:new Date(Date.now()+30*86400000).toISOString()};
const booking={id:42,listing_id:7,renter_id:ID,hours:1,total:11.5,paid_at:'2026-12-31T15:00:00Z',
  property_time_zone:'America/Toronto',spot_label:'A',vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'TEST 123'};
const source=await readFile(new URL('../api/stripe-webhook.js',import.meta.url),'utf8');
const functionSource=source.slice(source.indexOf('async function sendBookingConfirmationEmail('),source.indexOf('\nasync function processPaidCheckout('));

test('guest confirmation delivers its recoverable management link only to its own mailbox',async()=>{
  const deliveries=[],profileReads=[],driverCalls=[];
  const db={from(table){let id;return {select(){return this;},eq(k,value){assert.equal(k,'id');id=value;return this;},async single(){
    if(table==='listings')return {data:{title:'Synthetic driveway',address:'Synthetic address',spaces:1,spots:[{forRent:true}],host_id:'host'}};
    assert.equal(table,'profiles');profileReads.push(id);
    return id===ID?{data:null,error:{code:'PGRST116'}}:{data:{name:'Host',email:'host@example.invalid'}};
  }};}};
  const image=async()=>Buffer.from('synthetic-image');
  const deps={supabaseAdmin:db,getSessionWindow,formatBookingEmailTimes,deriveEmailSpotStates,
    readBookingLegalCopy:async()=>null,bookingAgreementAttachment:()=>assert.fail('Legacy mail has no new agreement attachment'),
    renderParkingSpotImage:image,renderHostLogoPng:image,renderDriverPortraitPng:image,renderHostPortraitPng:image,
    resolveBookingRecipient:async(actual,id)=>{assert.equal(actual,db);assert.equal(id,ID);return guest;},
    guestBookingEmailLinks,confirmationEmailHtml,hostBookingNotificationHtml,
    sendDriverBookingConfirmation:async(actual,b,payload)=>{assert.equal(actual,db);assert.equal(b.id,42);driverCalls.push(payload);deliveries.push({audience:'driver',...payload});},
    sendEmail:async payload=>{deliveries.push({audience:'host',...payload});},SUPPORT_EMAIL:'support@example.invalid',SUPPORT_PHONE:'416-670-0559',console:{error(){}}};
  const send=new Function(...Object.keys(deps),functionSource+';return sendBookingConfirmationEmail;')(...Object.values(deps));
  await send(booking);
  assert.equal(deliveries.length,2);assert.equal(driverCalls.length,1);
  const driver=deliveries.find(x=>x.audience==='driver'),host=deliveries.find(x=>x.audience==='host');
  assert.equal(driver.to,guest.email);assert.equal(host.to,'host@example.invalid');
  const match=driver.html.match(/href="(https:\/\/guest-mail-review\.invalid\/guest-booking\?guest_booking=42#access=([^"\s]+))"/);
  assert.ok(match,'Guest receipt must contain a functional secure management link');
  assert.equal(new URL(match[1]).searchParams.get('guest_booking'),'42');assert.equal(verifyGuestToken(match[2],{purpose:'manage'}).sub,ID);
  assert.doesNotMatch(driver.html,/view_booking=|Message Host|Continue the conversation/);
  assert.doesNotMatch(JSON.stringify(host),/#access=|guest@example\.invalid|Guest booking link/);
  assert.doesNotMatch(host.html,/Message Driver/);
  for(const mail of deliveries) {assert.match(mail.html,/PK-42/);assert.match(mail.html,/TEST 123/);assert.match(mail.html,/\$11\.50 CAD/);}
  assert.deepEqual(profileReads,[ID,'host']);
});

test('guest extension and refund receipts retain secure guest management and remove account-only conversation actions',()=>{
  const links=guestBookingEmailLinks(guest);
  assert.equal(links.guest,true);assert.equal(new URL(links.manageReservationUrl).origin,process.env.APP_URL);
  const driver=extensionConfirmedHtml({...links,bookingId:42,amountCharged:'$0.00 CAD',amountChargedCents:0,spotLabel:'A',newEndTime:'12:00 PM',newEndDateFull:'December 31, 2026'});
  assert.match(driver,/guest-booking\?guest_booking=42#access=/);assert.doesNotMatch(driver,/extend_booking=|Message Host|Continue the conversation/);
  assert.match(driver,/No additional payment was needed/);
  const refund=refundConfirmedHtml({...links,audience:'driver',amountCents:1150,bookingId:42,refundId:'re_fixture',recipientName:'Guest driver'});
  assert.match(refund,/guest-booking\?guest_booking=42#access=/);assert.match(refund,/Manage Guest Booking/);assert.doesNotMatch(refund,/\/my-bookings|\/transactions/);
  const host=hostExtensionConfirmedHtml({bookingId:42,driverName:'Guest driver',guestRenter:true});
  assert.doesNotMatch(host,/#access=|Message Driver/);assert.match(host,/host-dashboard/);
});

test('registered email rendering does not require any guest signing secret',()=>{
  const prior=process.env.GUEST_BOOKING_SECRET;delete process.env.GUEST_BOOKING_SECRET;
  try {
    assert.deepEqual(guestBookingEmailLinks({id:ID,name:'Driver'}),{});
    const html=confirmationEmailHtml({bookingId:42,manageReservationUrl:'https://www.myparkshare.ca/?view_booking=42'});
    assert.match(html,/view_booking=42/);assert.match(html,/Message Host/);assert.doesNotMatch(html,/#access=/);
  }finally{process.env.GUEST_BOOKING_SECRET=prior;}
});

test('late refund and receipt emails use Contact support after guest access expires or is revoked',()=>{
  for(const expired of [{...guest,expiresAt:new Date(Date.now()-1000).toISOString()},
    {...guest,revokedAt:new Date().toISOString()}]) {
    const links=guestBookingEmailLinks(expired);
    assert.deepEqual(links,{guest:true,guestAccessUnavailable:true,
      manageReservationUrl:process.env.APP_URL+'/contact',extendUrl:process.env.APP_URL+'/contact'});
    const refund=refundConfirmedHtml({...links,audience:'driver',amountCents:1150,bookingId:42,refundId:'re_late'});
    assert.match(refund,/\$11\.50/);assert.match(refund,/Contact support/);assert.match(refund,/guest-mail-review\.invalid\/contact/);
    assert.doesNotMatch(refund,/#access=|Manage Guest Booking/);
    const receipt=extensionConfirmedHtml({...links,bookingId:42});
    assert.match(receipt,/Contact support/);assert.doesNotMatch(receipt,/#access=|>View Booking<|>Add More Time</);
  }
});
