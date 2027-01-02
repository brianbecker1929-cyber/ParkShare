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

const HOST='00000000-0000-4000-8000-00000000f101',DRIVER='00000000-0000-4000-8000-00000000f102';
const LEGACY_GUEST='00000000-0000-4000-8000-00000000f103',QA_GUEST='00000000-0000-4000-8000-00000000f104';
const APP='00000000-0000-4000-8000-00000000f105';
const release='2027-01-01-draft',bundle='a'.repeat(64),documents=[{id:'terms',url:'/legal/versions/2027-01-01-draft/terms.html',sha256:'b'.repeat(64)}];
const vehicle={vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'LEGAL123'};
let db,client,bookingId,bookingBefore,legacyBefore,legacyRpcBefore;
const migration=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const first=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
async function denied(fn,code){await db.exec('savepoint rejected');try{await assert.rejects(fn,error=>!code||error.code===code);}finally{await db.exec('rollback to savepoint rejected;release savepoint rejected');}}
const legacyGuest=(id=LEGACY_GUEST)=>first("select public.guest_create_participant($1,'guest@example.invalid',$2::jsonb,$3,$4,now()+interval '60 days') data",[id,JSON.stringify(vehicle),'c'.repeat(64),'d'.repeat(64)]);
const qaGuest=(id=QA_GUEST,hash=bundle)=>first("select public.guest_create_participant_with_legal($1,'qa-guest@example.invalid',$2::jsonb,$3,$4,now()+interval '60 days',$5,$6,$7::jsonb) data",[id,JSON.stringify(vehicle),'e'.repeat(64),'f'.repeat(64),release,hash,JSON.stringify(documents)]);
async function record(id=DRIVER,role='driver',context='driver_checkout',hash=bundle,manifest=documents){
 return (await first("select public.record_legal_policy_acceptance($1,'registered',$2,$3,$4,$5,$6::jsonb) data",[id,role,context,release,hash,JSON.stringify(manifest)])).data;
}

before(async()=>{
 const url=process.env.TEST_DATABASE_URL;
 if(url){assertLocalRehearsalUrl(url);client=new pg.Client({connectionString:url});await client.connect();db={query:(...args)=>client.query(...args),exec:sql=>client.query(sql),close:()=>client.end()};}
 else db=await PGlite.create({extensions:{btree_gist,uuid_ossp}});
 await db.exec('drop schema if exists parkshare_private cascade');await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
 for(const name of ['20261019182335_multiple_refund_ledger_005188.sql','20261020205407_extension_settlement_005116_005260.sql','20261021210715_initial_booking_refund_history.sql','20261101195507_qa_listing_pause_005445.sql','20261111033631_cancellation_reason_fee_policy.sql'])await db.exec(await migration(name));
 for(const [id,role] of [[HOST,'host'],[DRIVER,'driver']])await db.query("insert into auth.users(id,email,raw_user_meta_data)values($1,$2,jsonb_build_object('name','Synthetic legal rehearsal','role',$3::text))",[id,id+'@example.invalid',role]);
 const zone='America/Toronto';
 const listing=(await first("insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone,availability,spots)values($1,'Synthetic legal driveway','123 Synthetic Street, Toronto ON M5V 2T6',3,2,43.65,-79.38,$2,$3::jsonb,'[{\"forRent\":true},{\"forRent\":true}]') returning id",[HOST,zone,JSON.stringify(createAvailabilityPreset('anytime',zone))])).id;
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
});
beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));after(()=>db?.close());

test('the additive legal migration preserves existing bookings, guest acceptance and the original creation RPC',async()=>{
 assert.deepEqual((await first('select to_jsonb(b) data from public.bookings b where id=$1',[bookingId])).data,bookingBefore);
 assert.deepEqual((await first('select public.guest_resolve_participant($1) data',[LEGACY_GUEST])).data,legacyBefore);
 assert.equal((await first("select pg_get_functiondef('public.guest_create_participant(uuid,text,jsonb,text,text,timestamptz)'::regprocedure) definition")).definition,legacyRpcBefore);
 const legacy=(await legacyGuest('00000000-0000-4000-8000-00000000f110')).data;assert.equal(legacy.termsVersion,'guest-checkout-2026-12-31');
 assert.equal((await first('select count(*)::int count from parkshare_private.legal_policy_acceptances')).count,0);
});

test('registered acceptance pins an immutable manifest, retries once, and uses database time',async()=>{
 const before=(await first('select now() now')).now;const receipt=await record(),replay=await record();
 assert.deepEqual(replay,receipt);assert.equal(receipt.subjectId,DRIVER);assert.equal(receipt.releaseId,release);assert.ok(Date.parse(receipt.acceptedAt)>=new Date(before).getTime()-1);
 assert.equal((await first('select count(*)::int count from parkshare_private.legal_policy_acceptances')).count,1);
 await denied(()=>record(DRIVER,'driver','driver_checkout','0'.repeat(64)),'22023');
 await denied(()=>record(DRIVER,'driver','driver_checkout',bundle,[{...documents[0],sha256:'0'.repeat(64)}]),'22023');
 await denied(()=>db.exec("update parkshare_private.legal_policy_acceptances set accepted_at=now()-interval '1 day'"),'55000');
 await denied(()=>db.exec('delete from parkshare_private.legal_policy_releases'),'55000');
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

test('audit tables and mutation RPCs are inaccessible to browser roles; schema readiness detects a removed guard',async()=>{
 assert.equal((await first('select public.legal_policy_acceptances_ready() ready')).ready,true);
 for(const role of ['anon','authenticated']){
  for(const table of ['legal_policy_acceptances','legal_policy_releases'])assert.equal((await first("select has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') permitted",[role,'parkshare_private.'+table])).permitted,false);
  for(const signature of ['public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb)','public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb)','public.bind_host_application_legal_acceptance(uuid,uuid,uuid)','public.legal_policy_acceptances_ready()'])assert.equal((await first("select has_function_privilege($1,$2,'EXECUTE') permitted",[role,signature])).permitted,false);
 }
 assert.equal((await first("select has_table_privilege('service_role','parkshare_private.legal_policy_acceptances','UPDATE,DELETE') permitted")).permitted,false);
 await db.exec('alter table parkshare_private.legal_policy_acceptances disable trigger preserve_legal_policy_acceptances');assert.equal((await first('select public.legal_policy_acceptances_ready() ready')).ready,false);
});
