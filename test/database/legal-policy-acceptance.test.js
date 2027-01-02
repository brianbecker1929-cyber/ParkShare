import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {uuid_ossp} from '@electric-sql/pglite/contrib/uuid_ossp';
import {loadSnapshot,restoreSnapshot,applyProposals,assertLocalRehearsalUrl} from '../../scripts/qa-schema-rehearsal.mjs';
import {createParkingTariff,quoteParking} from '../../src/lib/parkingPricing.js';
import {createAvailabilityPreset} from '../../src/lib/listingAvailability.js';
import {LEGAL_DRAFT_RELEASE} from '../../shared/legalRelease.js';
import {LEGAL_PUBLISHED_RELEASE} from '../../shared/legalPublishedRelease.js';
import {LEGAL_PREVIOUS_PUBLISHED_RELEASE} from '../../shared/legalPreviousRelease.js';
import {bookingAgreementAttachment} from '../../api/_booking-legal-copy.js';

const HOST='00000000-0000-4000-8000-00000000f101',DRIVER='00000000-0000-4000-8000-00000000f102';
const LEGACY_GUEST='00000000-0000-4000-8000-00000000f103',QA_GUEST='00000000-0000-4000-8000-00000000f104';
const APP='00000000-0000-4000-8000-00000000f105';
const release='2027-01-01-draft',bundle='a'.repeat(64),documents=[{id:'terms',url:'/legal/versions/2027-01-01-draft/terms.html',sha256:'b'.repeat(64)}];
const vehicle={vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'LEGAL123'};
let db,client,bookingId,bookingBefore,legacyBefore,legacyRpcBefore,draftRpcBefore,listingId,previousCopyBefore,previousReleaseBefore,previousReceiptBefore;
const migration=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const first=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
async function denied(fn,code){await db.exec('savepoint rejected');try{await assert.rejects(fn,error=>!code||error.code===code);}finally{await db.exec('rollback to savepoint rejected;release savepoint rejected');}}
const legacyGuest=(id=LEGACY_GUEST)=>first("select public.guest_create_participant($1,'guest@example.invalid',$2::jsonb,$3,$4,now()+interval '60 days') data",[id,JSON.stringify(vehicle),'c'.repeat(64),'d'.repeat(64)]);
const qaGuest=(id=QA_GUEST,hash=bundle)=>first("select public.guest_create_participant_with_legal($1,'qa-guest@example.invalid',$2::jsonb,$3,$4,now()+interval '60 days',$5,$6,$7::jsonb) data",[id,JSON.stringify(vehicle),'e'.repeat(64),'f'.repeat(64),release,hash,JSON.stringify(documents)]);
async function record(id=DRIVER,role='driver',context='driver_checkout',hash=bundle,manifest=documents){
 return (await first("select public.record_legal_policy_acceptance($1,'registered',$2,$3,$4,$5,$6::jsonb) data",[id,role,context,release,hash,JSON.stringify(manifest)])).data;
}
const publishedGuest=(name='Prince',id=QA_GUEST,hash=LEGAL_PUBLISHED_RELEASE.bundleSha256,archive=LEGAL_PUBLISHED_RELEASE)=>(first("select public.guest_create_participant_with_named_legal($1,'named-guest@example.invalid',$2::jsonb,$3,$4,now()+interval '60 days',$5,$6,$7::jsonb,$8) data",[id,JSON.stringify(vehicle),'1'.repeat(64),'2'.repeat(64),archive.id,hash,JSON.stringify(archive.documents),name]));
const publishedRecord=async(id=DRIVER,role='driver',context='driver_checkout',archive=LEGAL_PUBLISHED_RELEASE)=>(await first("select public.record_legal_policy_acceptance($1,'registered',$2,$3,$4,$5,$6::jsonb) data",[id,role,context,archive.id,archive.bundleSha256,JSON.stringify(archive.documents)])).data;

before(async()=>{
 const url=process.env.TEST_DATABASE_URL;
 if(url){assertLocalRehearsalUrl(url);client=new pg.Client({connectionString:url});await client.connect();db={query:(...args)=>client.query(...args),exec:sql=>client.query(sql),close:()=>client.end()};}
 else db=await PGlite.create({extensions:{btree_gist,uuid_ossp}});
 await db.exec('drop schema if exists parkshare_private cascade');await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
 for(const name of ['20261019182335_multiple_refund_ledger_005188.sql','20261020205407_extension_settlement_005116_005260.sql','20261021210715_initial_booking_refund_history.sql','20261101195507_qa_listing_pause_005445.sql','20261111033631_cancellation_reason_fee_policy.sql'])await db.exec(await migration(name));
 for(const [id,role] of [[HOST,'host'],[DRIVER,'driver']])await db.query("insert into auth.users(id,email,raw_user_meta_data)values($1,$2,jsonb_build_object('name','Synthetic legal rehearsal','role',$3::text))",[id,id+'@example.invalid',role]);
 const zone='America/Toronto';
 const listing=listingId=(await first("insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone,availability,spots)values($1,'Synthetic legal driveway','123 Synthetic Street, Toronto ON M5V 2T6',3,2,43.65,-79.38,$2,$3::jsonb,'[{\"forRent\":true},{\"forRent\":true}]') returning id",[HOST,zone,JSON.stringify(createAvailabilityPreset('anytime',zone))])).id;
 for(const name of ['20261122163447_host_listing_applications_staff_approval.sql','20261122164153_host_application_service_identity_access.sql'])await db.exec('begin;'+await migration(name)+'commit;');
 await db.exec(await migration('20261223153658_multi_rate_listing_and_booking_snapshots.sql'));
 const tariff=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});await db.query('update public.listings set pricing_tariff=$1::jsonb where id=$2',[JSON.stringify(tariff),listing]);
 await db.exec(await migration('20261224150441_long_stay_cancellation_policy.sql'));
 const quote=quoteParking({tariff,startsAt:'2030-01-04T14:00:00Z',endsAt:'2030-01-04T16:00:00Z',timeZone:zone});
 const hold=(await first("select public.reserve_priced_booking_hold($1,$2,'A',$3,$4,now()+interval '30 minutes',$5::jsonb) id",[listing,DRIVER,quote.startsAt,quote.endsAt,JSON.stringify(quote)])).id;
 const metadata={hold_id:hold,listing_id:String(listing),renter_id:DRIVER,host_id:HOST,connected_account_id:'acct_synthetic',hours:'2',subtotal_cents:String(quote.subtotalCents),service_fee_cents:String(quote.serviceFeeCents),total_cents:String(quote.totalCents),spot_label:'A',cancellation_policy_version:'scheduled-full-refund-1h-v1'};
 await db.query("update public.booking_holds set stripe_checkout_session_id='cs_test_legal_legacy',expected_total_cents=$2,expected_connected_account_id='acct_synthetic',checkout_metadata=$3::jsonb where id=$1",[hold,quote.totalCents,JSON.stringify(metadata)]);
 const row={listing_id:listing,renter_id:DRIVER,hours:2,total:quote.totalCents/100,subtotal:quote.subtotalCents/100,service_fee:quote.serviceFeeCents/100,
  stripe_checkout_session_id:'cs_test_legal_legacy',stripe_payment_intent_id:'pi_synthetic',stripe_charge_id:'ch_synthetic',stripe_connected_account_id:'acct_synthetic',spot_label:'A',paid_at:quote.startsAt,property_time_zone:zone,pricing_quote:quote};
 bookingId=(await first('select public.settle_initial_booking_checkout($1,$2::jsonb,false) data',[hold,JSON.stringify(row)])).data.booking.id;
 bookingBefore=(await first('select to_jsonb(b) data from public.bookings b where id=$1',[bookingId])).data;
 await db.exec(await migration('20261231142427_guest_booking_participants.sql'));
 legacyBefore=(await legacyGuest()).data;
 legacyRpcBefore=(await first("select pg_get_functiondef('public.guest_create_participant(uuid,text,jsonb,text,text,timestamptz)'::regprocedure) definition")).definition;
 await db.exec(await migration('20270101235000_qa_legal_policy_acceptance.sql'));
 await db.exec(await migration('20270102003000_qa_booking_legal_copies.sql'));
 draftRpcBefore=(await first("select pg_get_functiondef('public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb)'::regprocedure) definition")).definition;
 await db.exec(await migration('20270102055844_legal_published_release_and_guest_name.sql'));
 previousReleaseBefore=(await first('select to_jsonb(r) data from parkshare_private.legal_policy_releases r where release_id=$1',[LEGAL_PREVIOUS_PUBLISHED_RELEASE.id])).data;
 previousReceiptBefore=await publishedRecord(HOST,'driver','driver_checkout',LEGAL_PREVIOUS_PUBLISHED_RELEASE);
 const previousBooking=await settleWithLegal({subject:HOST,receipt:previousReceiptBefore,daysAhead:30,session:'cs_test_legal_previous'});
 previousCopyBefore=(await first('select public.read_booking_legal_copy($1,$2) data',[previousBooking.id,HOST])).data;
 await db.exec(await migration('20270102141023_legal_launch_jan11_release.sql'));
});
beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));after(()=>db?.close());

test('the additive legal migration preserves existing bookings, guest acceptance and the original creation RPC',async()=>{
 assert.deepEqual((await first('select to_jsonb(b) data from public.bookings b where id=$1',[bookingId])).data,bookingBefore);
 assert.deepEqual((await first('select public.guest_resolve_participant($1) data',[LEGACY_GUEST])).data,legacyBefore);
 assert.equal((await first("select pg_get_functiondef('public.guest_create_participant(uuid,text,jsonb,text,text,timestamptz)'::regprocedure) definition")).definition,legacyRpcBefore);
 assert.equal((await first("select pg_get_functiondef('public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb)'::regprocedure) definition")).definition,draftRpcBefore);
 const legacy=(await legacyGuest('00000000-0000-4000-8000-00000000f110')).data;assert.equal(legacy.termsVersion,'guest-checkout-2026-12-31');
 assert.equal((await first('select count(*)::int count from parkshare_private.legal_policy_acceptances')).count,1);
});

test('January 11 preparation leaves the stored January 2 release, receipt and booking agreement unchanged',async()=>{
 assert.deepEqual((await first('select to_jsonb(r) data from parkshare_private.legal_policy_releases r where release_id=$1',[LEGAL_PREVIOUS_PUBLISHED_RELEASE.id])).data,previousReleaseBefore);
 assert.deepEqual(await publishedRecord(HOST,'driver','driver_checkout',LEGAL_PREVIOUS_PUBLISHED_RELEASE),previousReceiptBefore);
 const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[previousCopyBefore.bookingId,HOST])).data;
 assert.deepEqual(copy,previousCopyBefore);assert.equal(copy.snapshot.supplier.email,'info@myparkshare.ca');
 const attachment=await bookingAgreementAttachment(copy,{origin:'https://legal-previous-qa.invalid'});
 const text=Buffer.from(attachment.attachment.content,'base64').toString('utf8');
 assert.match(text,/Policy version: 2027-01-02/);assert.match(text,/legal-previous-qa\.invalid\/legal\/versions\/2027-01-02\/terms\.html/);
 assert.match(text,/info@myparkshare\.ca/);assert.doesNotMatch(text,/customerservice@myparkshare\.ca/);
});

test('registered acceptance pins an immutable manifest, retries once, and uses database time',async()=>{
 const before=(await first('select now() now')).now;const receipt=await record(),replay=await record();
 assert.deepEqual(replay,receipt);assert.equal(receipt.subjectId,DRIVER);assert.equal(receipt.releaseId,release);assert.ok(Date.parse(receipt.acceptedAt)>=new Date(before).getTime()-1);
 assert.equal((await first('select count(*)::int count from parkshare_private.legal_policy_acceptances')).count,2);
 await denied(()=>record(DRIVER,'driver','driver_checkout','0'.repeat(64)),'22023');
 await denied(()=>record(DRIVER,'driver','driver_checkout',bundle,[{...documents[0],sha256:'0'.repeat(64)}]),'22023');
 await denied(()=>db.exec("update parkshare_private.legal_policy_acceptances set accepted_at=now()-interval '1 day'"),'55000');
 await denied(()=>db.exec('delete from parkshare_private.legal_policy_releases'),'55000');
});

test('the final release is seeded with exact immutable archive bytes and service-only readiness',async()=>{
 const row=await first('select * from parkshare_private.legal_policy_releases where release_id=$1',[LEGAL_PUBLISHED_RELEASE.id]);
 assert.equal(row.bundle_sha256,LEGAL_PUBLISHED_RELEASE.bundleSha256);assert.deepEqual(row.documents,LEGAL_PUBLISHED_RELEASE.documents);assert.equal(row.review_status,'approved');
 const ready=hash=>first('select public.legal_policy_published_release_ready($1,$2) ready',[LEGAL_PUBLISHED_RELEASE.id,hash]);
 assert.equal((await ready(LEGAL_PUBLISHED_RELEASE.bundleSha256)).ready,true);assert.equal((await ready('0'.repeat(64))).ready,false);
 for(const role of ['anon','authenticated'])for(const signature of ['public.guest_create_participant_with_named_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb,text)','public.legal_policy_published_release_ready(text,text)']){
  assert.equal((await first("select has_function_privilege($1,$2,'EXECUTE') permitted",[role,signature])).permitted,false);
 }
 await denied(()=>db.query("update parkshare_private.legal_policy_releases set documents='[]'::jsonb where release_id=$1",[LEGAL_PUBLISHED_RELEASE.id]),'55000');
 await db.exec('alter table parkshare_private.booking_participants disable trigger preserve_guest_legal_acceptance');assert.equal((await ready(LEGAL_PUBLISHED_RELEASE.bundleSha256)).ready,false);
});

test('both final releases retain separate readiness and reject cross-version manifests',async()=>{
 for(const archive of [LEGAL_PREVIOUS_PUBLISHED_RELEASE,LEGAL_PUBLISHED_RELEASE]){
  assert.equal((await first('select public.legal_policy_published_release_ready($1,$2) ready',[archive.id,archive.bundleSha256])).ready,true);
  assert.equal((await first('select parkshare_private.valid_legal_release_documents($1,$2::jsonb) valid',[archive.id,JSON.stringify(archive.documents)])).valid,true);
 }
 assert.equal((await first('select public.legal_policy_published_release_ready($1,$2) ready',[LEGAL_PREVIOUS_PUBLISHED_RELEASE.id,LEGAL_PUBLISHED_RELEASE.bundleSha256])).ready,false);
 assert.equal((await first('select parkshare_private.valid_legal_release_documents($1,$2::jsonb) valid',[LEGAL_PUBLISHED_RELEASE.id,JSON.stringify(LEGAL_PREVIOUS_PUBLISHED_RELEASE.documents)])).valid,false);
 await denied(()=>db.query('select public.record_legal_policy_acceptance($1,\'registered\',\'driver\',\'driver_checkout\',$2,$3,$4::jsonb)',[DRIVER,LEGAL_PREVIOUS_PUBLISHED_RELEASE.id,LEGAL_PUBLISHED_RELEASE.bundleSha256,JSON.stringify(LEGAL_PUBLISHED_RELEASE.documents)]),'22023');
});

test('final guests atomically retain a real immutable name without changing draft or legacy creation',async()=>{
 const guest=(await publishedGuest()).data;assert.equal(guest.name,'Prince');assert.equal(guest.termsVersion,LEGAL_PUBLISHED_RELEASE.id);assert.equal(guest.legalAcceptance.acceptedAt,guest.termsAcceptedAt);
 const participant=await first('select contact_name,terms_version from parkshare_private.booking_participants where id=$1',[QA_GUEST]);assert.equal(participant.contact_name,'Prince');
 assert.equal((await first('select count(*)::int count from auth.users where id=$1',[QA_GUEST])).count,0);
 await denied(()=>db.query("update parkshare_private.booking_participants set contact_name='Replacement' where id=$1",[QA_GUEST]),'55000');
 await denied(()=>db.query("update parkshare_private.booking_participants set terms_version='2027-01-01-draft',contact_name=null where id=$1",[QA_GUEST]),'55000');
 let index=0;for(const name of [null,'','  ',' Untrimmed ','a'.repeat(121),'Name\nInjected','Name\u0085Injected','Name\u2028Injected']){
  const id='00000000-0000-4000-8000-'+String(9100+(index++)).padStart(12,'0');await denied(()=>publishedGuest(name,id),'22023');
  assert.equal((await first('select count(*)::int count from parkshare_private.booking_participants where id=$1',[id])).count,0);
  assert.equal((await first('select count(*)::int count from parkshare_private.guest_checkout_attempts where id=$1',[id])).count,0);
 }
 await denied(()=>publishedGuest('Name','00000000-0000-4000-8000-000000009199','0'.repeat(64)),'22023');
});

test('January 2 guests can still be created and settled with their named original agreement after January 11 preparation',async()=>{
 const archive=LEGAL_PREVIOUS_PUBLISHED_RELEASE;
 const guest=(await publishedGuest('Prior Consumer',QA_GUEST,archive.bundleSha256,archive)).data;
 assert.equal(guest.termsVersion,archive.id);assert.equal(guest.name,'Prior Consumer');
 await denied(()=>db.query('update parkshare_private.booking_participants set terms_version=$1 where id=$2',[LEGAL_PUBLISHED_RELEASE.id,QA_GUEST]),'55000');
 const booking=await settleWithLegal({subject:QA_GUEST,receipt:guest.legalAcceptance});
 const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,QA_GUEST])).data;
 assert.equal(copy.releaseId,archive.id);assert.deepEqual(copy.documents,archive.documents);assert.equal(copy.snapshot.driver.name,'Prior Consumer');
 assert.equal(copy.snapshot.supplier.email,'info@myparkshare.ca');assert.equal(copy.snapshot.supplier.address,null);
});

test('the service validates role and context rather than trusting a claimed Host identity',async()=>{
 await denied(()=>record(DRIVER,'host','host_application'),'42501');
 await denied(()=>record(DRIVER,'driver','host_application'),'42501');
 assert.equal((await record(HOST,'host','host_application')).role,'host');
 assert.equal((await record(HOST,'driver','driver_checkout')).role,'driver');
});

test('versioned guests atomically retain quota validation and receive a matching legal receipt without Auth registration',async()=>{
 const result=(await qaGuest()).data;assert.equal(result.termsVersion,release);assert.equal(result.legalAcceptance.subjectId,QA_GUEST);assert.equal(result.legalAcceptance.acceptedAt,result.termsAcceptedAt);
 assert.equal((await first('select count(*)::int count from auth.users where id=$1',[QA_GUEST])).count,0);
 await denied(()=>qaGuest('00000000-0000-4000-8000-00000000f120','invalid'),'22023');
 assert.equal((await first("select count(*)::int count from parkshare_private.booking_participants where id='00000000-0000-4000-8000-00000000f120'")).count,0);
 assert.equal((await first("select count(*)::int count from parkshare_private.guest_checkout_attempts where id='00000000-0000-4000-8000-00000000f120'")).count,0);
 await denied(()=>db.query("update parkshare_private.booking_participants set terms_version='guest-checkout-2026-12-31' where id=$1",[QA_GUEST]),'55000');
 await denied(()=>db.query("update parkshare_private.booking_participants set terms_accepted_at=now()-interval '1 day' where id=$1",[LEGACY_GUEST]),'55000');
});

test('Host application binding verifies its owner and receipt and cannot rewrite historical acceptance',async()=>{
 await db.query("insert into parkshare_private.host_listing_applications(id,host_id,property_key,address,document_type,document_path,document_mime,document_size)values($1,$2,$3,'Synthetic property','tax','synthetic/legal-proof.pdf','application/pdf',50)",[APP,HOST,'f'.repeat(64)]);
 const hostReceipt=await record(HOST,'host','host_application'),driverReceipt=await record();
 await denied(()=>first('select public.bind_host_application_legal_acceptance($1,$2,$3)',[HOST,APP,driverReceipt.id]),'42501');
 await denied(()=>first('select public.bind_host_application_legal_acceptance($1,$2,$3)',[DRIVER,APP,hostReceipt.id]),'42501');
 assert.equal((await first('select public.bind_host_application_legal_acceptance($1,$2,$3) bound',[HOST,APP,hostReceipt.id])).bound,true);
 await denied(()=>db.query('update parkshare_private.host_listing_applications set legal_acceptance_id=null where id=$1',[APP]),'55000');
 await db.query("update parkshare_private.host_listing_applications set status='submitted' where id=$1",[APP]);
 await denied(()=>first('select public.bind_host_application_legal_acceptance($1,$2,$3)',[HOST,APP,hostReceipt.id]),'42501');
});

test('the final archived Host receipt can bind to its owner’s new draft application',async()=>{
 await db.query("insert into parkshare_private.host_listing_applications(id,host_id,property_key,address,document_type,document_path,document_mime,document_size)values($1,$2,$3,'Synthetic property','tax','synthetic/final-proof.pdf','application/pdf',50)",[APP,HOST,'f'.repeat(64)]);
 const receipt=await publishedRecord(HOST,'host','host_application');
 assert.equal((await first('select public.bind_host_application_legal_acceptance($1,$2,$3) bound',[HOST,APP,receipt.id])).bound,true);
 assert.equal((await first('select legal_acceptance_id from parkshare_private.host_listing_applications where id=$1',[APP])).legal_acceptance_id,receipt.id);
});

test('audit tables and mutation RPCs are inaccessible to browser roles; schema readiness detects a removed guard',async()=>{
 assert.equal((await first('select public.legal_policy_acceptances_ready() ready')).ready,true);
 for(const role of ['anon','authenticated']){
  for(const table of ['legal_policy_acceptances','legal_policy_releases'])assert.equal((await first("select has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') permitted",[role,'parkshare_private.'+table])).permitted,false);
  for(const signature of ['public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb)','public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb)','public.bind_host_application_legal_acceptance(uuid,uuid,uuid)','public.legal_policy_acceptances_ready()'])assert.equal((await first("select has_function_privilege($1,$2,'EXECUTE') permitted",[role,signature])).permitted,false);
 }
 assert.equal((await first("select has_table_privilege('service_role','parkshare_private.legal_policy_acceptances','UPDATE,DELETE') permitted")).permitted,false);
 await db.exec('alter table parkshare_private.legal_policy_acceptances disable trigger preserve_legal_policy_acceptances');assert.equal((await first('select public.legal_policy_acceptances_ready() ready')).ready,false);
});

async function settleWithLegal({subject=DRIVER,receipt,metadataPatch={},withLegal=true,beforeSettlement,daysAhead=7,session='cs_test_legal_copy'}={}){
 const tariff=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});
 const start=new Date(Date.now()+daysAhead*86400_000);start.setUTCHours(14,0,0,0);
 const quote=quoteParking({tariff,startsAt:start,endsAt:new Date(start.getTime()+2*3600_000),timeZone:'America/Toronto'});
 const hold=(await first("select public.reserve_priced_booking_hold($1,$2,'A',$3,$4,now()+interval '30 minutes',$5::jsonb) id",[listingId,subject,quote.startsAt,quote.endsAt,JSON.stringify(quote)])).id;
 const consumerName=[LEGAL_PREVIOUS_PUBLISHED_RELEASE.id,LEGAL_PUBLISHED_RELEASE.id].includes(receipt?.releaseId)&&receipt.subjectKind==='registered'?(await first('select btrim(name) name from public.profiles where id=$1',[subject])).name:undefined;
 const metadata={hold_id:hold,listing_id:String(listingId),renter_id:subject,host_id:HOST,connected_account_id:'acct_synthetic',hours:'2',subtotal_cents:String(quote.subtotalCents),service_fee_cents:String(quote.serviceFeeCents),total_cents:String(quote.totalCents),spot_label:'A',cancellation_policy_version:'scheduled-full-refund-1h-v1',
  ...(consumerName?{legal_consumer_name:consumerName}:{}),
  ...(withLegal?{legal_acceptance_id:receipt.id,legal_release_id:receipt.releaseId,legal_bundle_sha256:receipt.bundleSha256,legal_accepted_at:receipt.acceptedAt}:{}),...metadataPatch};
 await db.query("update public.booking_holds set stripe_checkout_session_id=$4,expected_total_cents=$2,expected_connected_account_id='acct_synthetic',checkout_metadata=$3::jsonb where id=$1",[hold,quote.totalCents,JSON.stringify(metadata),session]);
 if(beforeSettlement)await beforeSettlement();
 const row={listing_id:listingId,renter_id:subject,hours:2,total:quote.totalCents/100,subtotal:quote.subtotalCents/100,service_fee:quote.serviceFeeCents/100,
  stripe_checkout_session_id:session,stripe_payment_intent_id:'pi_'+session,stripe_charge_id:'ch_'+session,stripe_connected_account_id:'acct_synthetic',spot_label:'A',paid_at:quote.startsAt,property_time_zone:'America/Toronto',pricing_quote:quote};
 return (await first('select public.settle_initial_booking_checkout($1,$2::jsonb,false) data',[hold,JSON.stringify(row)])).data.booking;
}

test('settlement binds registered acceptance before deleting the hold and freezes the original booking and contacts',async()=>{
 const receipt=await record();const booking=await settleWithLegal({receipt});
 assert.equal((await first("select count(*)::int count from public.booking_holds where stripe_checkout_session_id='cs_test_legal_copy'")).count,0);
 const read=async()=>(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,DRIVER])).data;
 const copy=await read();assert.equal(copy.acceptanceId,receipt.id);assert.equal(copy.releaseId,release);assert.deepEqual(copy.documents,documents);
 assert.equal(copy.snapshot.booking.hours,2);assert.equal(copy.snapshot.listing.address,'123 Synthetic Street, Toronto ON M5V 2T6');
 assert.equal(copy.snapshot.supplier.phone,'416-670-0559');
 await db.query("update public.profiles set name='Changed later' where id=$1",[DRIVER]);
 await db.query("update public.listings set address='456 Changed Street, Toronto ON M5V 2T6' where id=$1",[listingId]);
 assert.deepEqual(await read(),copy);
 assert.equal((await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,HOST])).data,null);
 await denied(()=>db.query("update parkshare_private.booking_legal_copies set snapshot='{}'::jsonb where booking_id=$1",[booking.id]),'55000');
});

test('guest settlement binds its private principal without creating an account or exposing the copy to browser roles',async()=>{
 const guest=(await qaGuest()).data;const booking=await settleWithLegal({subject:QA_GUEST,receipt:guest.legalAcceptance});
 const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,QA_GUEST])).data;
 assert.equal(copy.subjectId,QA_GUEST);assert.equal(copy.snapshot.driver.email,'qa-guest@example.invalid');assert.equal(copy.snapshot.driver.name,'Guest Driver');
 assert.equal((await first('select count(*)::int count from auth.users where id=$1',[QA_GUEST])).count,0);
 for(const role of ['anon','authenticated']){
  assert.equal((await first("select has_table_privilege($1,'parkshare_private.booking_legal_copies','SELECT,INSERT,UPDATE,DELETE') permitted",[role])).permitted,false);
  assert.equal((await first("select has_function_privilege($1,'public.read_booking_legal_copy(bigint,uuid)','EXECUTE') permitted",[role])).permitted,false);
 }
 assert.equal((await first('select public.booking_legal_copies_ready() ready')).ready,true);
 await db.exec('alter table public.bookings disable trigger capture_booking_legal_copy');
 assert.equal((await first('select public.booking_legal_copies_ready() ready')).ready,false);
});

test('final guest settlement freezes the supplied consumer name and trusted supplier address in its retained copy',async()=>{
 const guest=(await publishedGuest()).data;const address='123 Synthetic Business Road, Toronto ON M5V 2T6';
 const booking=await settleWithLegal({subject:QA_GUEST,receipt:guest.legalAcceptance,metadataPatch:{legal_supplier_address:address}});
 const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,QA_GUEST])).data;
 assert.equal(copy.releaseId,LEGAL_PUBLISHED_RELEASE.id);assert.equal(copy.snapshot.driver.name,'Prince');assert.equal(copy.snapshot.supplier.address,address);assert.deepEqual(copy.documents,LEGAL_PUBLISHED_RELEASE.documents);
 assert.equal(copy.snapshot.supplier.email,'customerservice@myparkshare.ca');
 const attachment=await bookingAgreementAttachment(copy,{origin:'https://legal-final-qa.invalid'}),text=Buffer.from(attachment.attachment.content,'base64').toString('utf8');
 assert.match(text,/Prince/);assert.ok(text.includes(address));assert.match(text,/legal-final-qa\.invalid\/legal\/versions\/2027-01-11\/terms\.html/);
 const refreshed=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,QA_GUEST])).data;assert.deepEqual(refreshed,copy);
});

test('final registered settlement freezes the trusted pre-payment profile name despite subsequent Profile edits',async()=>{
 const receipt=await publishedRecord();await db.query("update public.profiles set name='  Synthetic Consumer  ' where id=$1",[DRIVER]);
 const booking=await settleWithLegal({receipt,beforeSettlement:()=>db.query("update public.profiles set name='  ' where id=$1",[DRIVER])});const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,DRIVER])).data;
 assert.equal(copy.snapshot.driver.name,'Synthetic Consumer');assert.equal(copy.snapshot.supplier.address,null);
});

test('a January 2 registered receipt still freezes the pre-payment name and original supplier contact when settled later',async()=>{
 const receipt=await publishedRecord(DRIVER,'driver','driver_checkout',LEGAL_PREVIOUS_PUBLISHED_RELEASE);
 await db.query("update public.profiles set name='Prior Consumer' where id=$1",[DRIVER]);
 const booking=await settleWithLegal({receipt,beforeSettlement:()=>db.query("update public.profiles set name='Changed later' where id=$1",[DRIVER])});
 const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,DRIVER])).data;
 assert.equal(copy.releaseId,LEGAL_PREVIOUS_PUBLISHED_RELEASE.id);assert.equal(copy.snapshot.driver.name,'Prior Consumer');assert.equal(copy.snapshot.supplier.email,'info@myparkshare.ca');
});

for(const [label,metadataPatch] of [['blank',{legal_supplier_address:''}],['control characters',{legal_supplier_address:'Name\nInjected'}],['overlong',{legal_supplier_address:'a'.repeat(501)}]])test('final retained supplier address rejects '+label,async()=>{
 const receipt=await publishedRecord();await denied(()=>settleWithLegal({receipt,metadataPatch}),'22023');assert.equal((await first('select count(*)::int count from parkshare_private.booking_legal_copies')).count,1);
});

test('final registered settlement has a database backstop for a missing consumer name',async()=>{
 const receipt=await publishedRecord();
 await denied(()=>settleWithLegal({receipt,metadataPatch:{legal_consumer_name:null}}),'22023');assert.equal((await first('select count(*)::int count from parkshare_private.booking_legal_copies')).count,1);
});

test('legacy settlement remains unchanged and a forged or incomplete legal receipt cannot become a retained agreement',async()=>{
 const booking=await settleWithLegal({withLegal:false});
 assert.equal((await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,DRIVER])).data,null);
 assert.equal((await first('select count(*)::int count from parkshare_private.booking_legal_copies')).count,1);
});

test('the actual database receipt resolves the byte-pinned five-policy archive into a printable agreement copy',async()=>{
 const receipt=await record(DRIVER,'driver','driver_checkout',LEGAL_DRAFT_RELEASE.bundleSha256,LEGAL_DRAFT_RELEASE.documents);
 const booking=await settleWithLegal({receipt});
 const copy=(await first('select public.read_booking_legal_copy($1,$2) data',[booking.id,DRIVER])).data;
 const result=await bookingAgreementAttachment(copy,{origin:'https://legal-db-qa.invalid'});
 const text=Buffer.from(result.attachment.content,'base64').toString('utf8');
 assert.match(text,/Synthetic legal driveway/);assert.match(text,/6\.90 CAD/);assert.match(text,/Terms of Service/);assert.match(text,/Privacy Policy/);
 assert.match(text,/legal-db-qa\.invalid\/legal\/versions\/2027-01-01-draft\/terms\.html/);
});

test('a legacy direct insert with a matching hold but SQL-null metadata does not require new legal terms',async()=>{
 const start=new Date(Date.now()+8*86400_000);start.setUTCHours(14,0,0,0);const end=new Date(start.getTime()+3600_000);
 const hold=(await first("select public.create_booking_hold($1,$2,'A',$3,$4,now()+interval '30 minutes') id",[listingId,DRIVER,start,end])).id;
 await db.query("update public.booking_holds set stripe_checkout_session_id='cs_null_legacy',checkout_metadata=null where id=$1",[hold]);
 const row=await first("insert into public.bookings(listing_id,renter_id,hours,total,subtotal,service_fee,status,paid_at,stripe_checkout_session_id,spot_label,property_time_zone)values($1,$2,1,3.45,3,0.45,'confirmed',$3,'cs_null_legacy','A','America/Toronto') returning id",[listingId,DRIVER,start]);
 assert.equal((await first('select public.read_booking_legal_copy($1,$2) data',[row.id,DRIVER])).data,null);
});

test('another registered user’s otherwise valid Driver receipt cannot bind to this reservation',async()=>{
 const receipt=await record(HOST,'driver','driver_checkout');
 await denied(()=>settleWithLegal({receipt}),'22023');
 assert.equal((await first('select count(*)::int count from parkshare_private.booking_legal_copies')).count,1);
});

for(const patch of [{legal_release_id:'different-version'},{legal_bundle_sha256:'0'.repeat(64)},
 {legal_accepted_at:'1999-01-01T00:00:00Z'},{legal_acceptance_id:null}]){
 test('settlement rejects mismatched agreement metadata '+Object.keys(patch)[0],async()=>{
  const receipt=await record();await denied(()=>settleWithLegal({receipt,metadataPatch:patch}),'22023');
  assert.equal((await first('select count(*)::int count from parkshare_private.booking_legal_copies')).count,1);
 });
}
