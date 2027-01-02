import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {archivedPolicyText,bookingAgreementAttachment,readBookingLegalCopy} from '../api/_booking-legal-copy.js';
import {getSessionWindow} from '../api/_booking-rules.js';
import {formatBookingEmailTimes} from '../api/_booking-email-times.js';
import {confirmationEmailHtml,hostBookingNotificationHtml} from '../api/_email.js';
import {sendDriverBookingConfirmation} from '../api/_booking-confirmation-delivery.js';

const SUBJECT='00000000-0000-4000-8000-00000000b321';
export function legalCopyFixture(){return {bookingId:42,subjectId:SUBJECT,acceptanceId:'00000000-0000-4000-8000-00000000b322',
 releaseId:LEGAL_DRAFT_RELEASE.id,bundleSha256:LEGAL_DRAFT_RELEASE.bundleSha256,documents:structuredClone(LEGAL_DRAFT_RELEASE.documents),acceptedAt:'2027-01-01T23:00:00Z',snapshot:{
 booking:{id:42,listing_id:7,renter_id:SUBJECT,hours:2,total:11.5,subtotal:10,service_fee:1.5,created_at:'2027-01-01T23:05:00Z',paid_at:'2027-01-01T23:05:00Z',booking_date:'2030-02-04',scheduled_starts_at:'2030-02-04T14:00:00Z',property_time_zone:'America/Toronto',spot_label:'B',vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'FROZEN123',cancellation_policy_version:'scheduled-full-refund-1h-v1'},
 listing:{title:'Original driveway',address:'123 Original Street'},driver:{name:'Original Driver',email:'driver@example.invalid'},host:{name:'Original Host'},
 supplier:{name:'ESKA Technologies Inc.',service:'MyParkShare',email:'info@myparkshare.ca',phone:'416-670-0559',city:'Vaughan, Ontario'},
 startsAt:'2030-02-04T14:00:00Z',endsAt:'2030-02-04T16:00:00Z'}};}
const booking={id:42,renter_id:SUBJECT};

test('the server reads the booking-bound receipt independently of current activation flags and keeps legacy mail unchanged',async()=>{
 const copy=legalCopyFixture(),calls=[];const db={async rpc(name,args){calls.push({name,args});return {data:copy};}};
 assert.deepEqual(await readBookingLegalCopy(db,booking),copy);assert.deepEqual(calls,[{name:'read_booking_legal_copy',args:{p_booking_id:42,p_subject_id:SUBJECT}}]);
 assert.equal(await readBookingLegalCopy({rpc:async()=>({data:null})},booking),null);
 assert.equal(await readBookingLegalCopy({rpc:async()=>({error:{code:'PGRST202'}})},booking),null);
 await assert.rejects(()=>readBookingLegalCopy({rpc:async()=>({error:{code:'network_failure'}})},booking));
 await assert.rejects(()=>readBookingLegalCopy({rpc:async()=>({data:{...copy,subjectId:'someone-else'}})},booking));
});

test('the TXT attachment contains all five accepted policy texts, frozen booking/contact details and exact version links',async()=>{
 const copy=legalCopyFixture();const result=await bookingAgreementAttachment(copy,{origin:'https://policy-qa.invalid'});
 assert.equal(result.attachment.filename,'MyParkShare_PK-42_Agreement_2027-01-01-draft.txt');
 const text=Buffer.from(result.attachment.content,'base64').toString('utf8');
 for(const document of copy.documents){
  const html=await readFile(new URL('../public'+document.url,import.meta.url),'utf8');assert.ok(text.includes(archivedPolicyText(html)));
  assert.ok(text.includes('https://policy-qa.invalid'+document.url));
 }
 for(const value of ['Original Driver','driver@example.invalid','Original Host','123 Original Street','416-670-0559','11.50 CAD','FROZEN123','America/Toronto','2030-02-04T14:00:00Z'])assert.ok(text.includes(value),value);
 assert.doesNotMatch(text,/<article>|<script|#access=|stripe_checkout_session|Part F/);
 assert.doesNotMatch(result.html,/https:\/\/www\.myparkshare\.ca/);assert.match(result.html,/2027-01-01-draft\/privacy\.html/);
});

test('archive text decoding preserves approved text and readable pricing/cancellation table rows',()=>{
 assert.equal(archivedPolicyText('<article><h1>Terms &amp; policies</h1><p>Keep &lt;this&gt; &quot;copy&quot;.</p><ul><li>First</li></ul><table><tr><th>Period</th><th>Refund</th></tr><tr><td>Hourly</td><td>Full</td></tr></table></article>'),
  'Terms & policies\n\nKeep <this> "copy".\n\n- First\n\nPeriod | Refund\nHourly | Full');
});

test('missing or changed archived files fail instead of attaching newer current policy text',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'parkshare-legal-copy-'));try{
  const copy=legalCopyFixture(),folder=path.join(root,'public','legal','versions',copy.releaseId);await mkdir(folder,{recursive:true});
  await writeFile(path.join(folder,'manifest.json'),JSON.stringify(LEGAL_DRAFT_RELEASE));
  for(const d of copy.documents)await writeFile(path.join(folder,d.id+'.html'),await readFile(new URL('../public'+d.url,import.meta.url)));
  await writeFile(path.join(folder,'terms.html'),'<article><p>Changed later</p></article>');
  await assert.rejects(()=>bookingAgreementAttachment(copy,{origin:'https://policy-qa.invalid',root}),/has changed/);
  await assert.rejects(()=>bookingAgreementAttachment({...copy,documents:copy.documents.slice(1)},{origin:'https://policy-qa.invalid'}),/does not match/);
  await assert.rejects(()=>bookingAgreementAttachment({...copy,releaseId:'../escape'},{origin:'https://policy-qa.invalid'}),/invalid/);
 }finally{await rm(root,{recursive:true,force:true});}
});

const webhookSource=await readFile(new URL('../api/stripe-webhook.js',import.meta.url),'utf8');
const confirmationSource=webhookSource.slice(webhookSource.indexOf('async function sendBookingConfirmationEmail('),webhookSource.indexOf('\nasync function processPaidCheckout('));
test('the real confirmation path sends the complete frozen copy only to the Driver and gates repeat provider sends',async()=>{
 const copy=legalCopyFixture(),driver=[],host=[];let sentAt=null,attempts=0;
 const db={rpc:async name=>{assert.equal(name,'read_booking_legal_copy');return {data:copy};},from(table){let id,update;
  return {select(){return this;},eq(k,value){if(k==='id')id=value;return this;},is(){return this;},update(value){update=value;return this;},
   async single(){
    if(table==='bookings')return {data:{confirmation_email_sent_at:sentAt,status:'confirmed'}};
    if(table==='listings')return {data:{title:'Changed listing',address:'Changed later address',host_id:'host',spaces:1,spots:[{forRent:true}]}};
    assert.equal(table,'profiles');return {data:{name:id==='host'?'Changed Host':'Changed Driver',email:id==='host'?'host@example.invalid':'changed@example.invalid'}};
   },async maybeSingle(){assert.equal(table,'bookings');sentAt=update.confirmation_email_sent_at;return {data:{id:42}};}};
 }};
 const image=async()=>Buffer.from('synthetic-image');
 const deps={supabaseAdmin:db,getSessionWindow,formatBookingEmailTimes,deriveEmailSpotStates:()=>[true],
  renderParkingSpotImage:image,renderHostLogoPng:image,renderDriverPortraitPng:image,renderHostPortraitPng:image,
  resolveBookingRecipient:()=>assert.fail('Registered receipt uses its frozen contact'),readBookingLegalCopy,bookingAgreementAttachment,
  confirmationEmailHtml,hostBookingNotificationHtml,guestBookingEmailLinks:()=>assert.fail('Not a guest fixture'),
  sendDriverBookingConfirmation:(actual,b,payload,options)=>sendDriverBookingConfirmation(actual,b,payload,{...options,send:async value=>{driver.push(value);if(++attempts===1)throw Error('Synthetic provider outage');return {id:'accepted-on-retry'};}}),
  sendEmail:async payload=>{host.push(payload);return {id:'host-accepted'};},SUPPORT_EMAIL:'info@myparkshare.ca',SUPPORT_PHONE:'416-670-0559',console:{error(){}}};
 const send=new Function(...Object.keys(deps),confirmationSource+';return sendBookingConfirmationEmail;')(...Object.values(deps));
 await send({...copy.snapshot.booking,hours:4,total:99});assert.equal(sentAt,null);assert.equal(host.length,1);
 await send({...copy.snapshot.booking,hours:4,total:99},{driverOnly:true});assert.ok(sentAt);assert.equal(host.length,1);
 await send({...copy.snapshot.booking,hours:4,total:99},{driverOnly:true});assert.equal(driver.length,2,'Provider acceptance prevents a third send');
 for(const payload of driver){
  assert.equal(payload.to,'driver@example.invalid');assert.match(payload.html,/Original Driver/);assert.match(payload.html,/123 Original Street/);
  assert.match(payload.html,/11\.50 CAD/);assert.doesNotMatch(payload.html,/Changed later address|Changed Driver|99\.00 CAD/);
  const attachment=payload.attachments.find(x=>x.filename.endsWith('.txt'));assert.ok(attachment);
  const text=Buffer.from(attachment.content,'base64').toString('utf8');assert.match(text,/Original Driver/);assert.match(text,/2027-01-01-draft/);
 }
 assert.deepEqual(driver[0].attachments,driver[1].attachments,'Retry retains the same original attachment');
 assert.equal(host[0].attachments.some(x=>x.filename.endsWith('.txt')),false);assert.doesNotMatch(host[0].html,/driver@example.invalid/);
});

const processSource=webhookSource.slice(webhookSource.indexOf('async function processPaidCheckout('),webhookSource.indexOf('// A signed expired/async-failed'));
test('matching paid webhook retries only unsent current reservations with a durable copy, without financial replay or Host notifications',async()=>{
 const cases=[{}, {status:'cancelled'},{cancelled_at:new Date().toISOString()},{cancellation_requested_at:new Date().toISOString()},
  {refund_status:'refunded'},{refund_total_amount:1},{refund_pending_amount:1},{confirmation_email_sent_at:new Date().toISOString()},
  {account:'acct_other'},{amount:1151},{currency:'usd'},{intent:'pi_other'},{copy:false},{expired:true}];
 for(const changes of cases){
  const copy=legalCopyFixture();copy.snapshot.endsAt=new Date(Date.now()+(changes.expired?-1:1)*86400_000).toISOString();
  const row={id:42,renter_id:SUBJECT,status:'confirmed',application_state:'applied',total:11.5,stripe_connected_account_id:'acct_original',stripe_checkout_session_id:'cs_original',stripe_payment_intent_id:'pi_original',...changes};
  const sends=[];const db={from(table){assert.equal(table,'bookings','Retry cannot enter another settlement/read path');return {select(){return this;},eq(){return this;},maybeSingle:async()=>({data:row})};},
   rpc:async name=>{assert.equal(name,'read_booking_legal_copy');return {data:changes.copy===false?null:copy};}};
  const deps={supabaseAdmin:db,readCheckoutDb:fn=>fn(),readBookingLegalCopy,
   sendBookingConfirmationEmail:async(b,options)=>sends.push({b,options}),console:{error(){}}};
  const process=new Function(...Object.keys(deps),processSource+';return processPaidCheckout;')(...Object.values(deps));
  await process({id:'cs_original',mode:'payment',currency:changes.currency||'cad',payment_status:'paid',amount_total:changes.amount||1150,payment_intent:changes.intent||'pi_original'},changes.account||'acct_original',{});
  assert.equal(sends.length,Object.keys(changes).length===0?1:0,JSON.stringify(changes));
  if(sends.length)assert.deepEqual(sends[0].options,{driverOnly:true});
 }
});

test('the deployed webhook explicitly bundles the retained policy archive',async()=>{
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.equal(config.functions['api/stripe-webhook.js'].includeFiles,'public/legal/versions/**');
});

test('the final retry send gate suppresses a cancellation/refund/end reached during rendering and fails closed on read errors',async()=>{
 for(const change of [{status:'cancelled'},{cancelled_at:'2030-01-01'},{cancellation_requested_at:'2030-01-01'},
  {refund_status:'pending'},{refund_total_amount:1},{refund_pending_amount:1},{expired:true},{error:true}]){
  let sends=0,writes=0;
  const db={from(){return {select(columns){assert.match(columns,/refund_pending_amount/);return this;},eq(){return this;},
   single:async()=>change.error?{error:{code:'synthetic_outage'}}:{data:{status:'confirmed',...change}},update(){writes++;throw Error('No acceptance timestamp may be written');}};}};
  const run=()=>sendDriverBookingConfirmation(db,booking,{to:'driver@example.invalid'},{requireCurrentReservation:true,
   notAfter:change.expired?'2029-12-31T00:00:00Z':'2030-01-02T00:00:00Z',now:()=>new Date('2030-01-01T00:00:00Z'),send:async()=>{sends++;return {id:'unexpected'};}});
  if(change.error)await assert.rejects(run,/Unable to check/);else assert.equal(await run(),'not_current');
  assert.equal(sends,0);assert.equal(writes,0);
 }
});
