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
import {SHORT_STAY_CANCELLATION_POLICY as V1,LONG_STAY_CANCELLATION_POLICY as V2} from '../../src/lib/bookingCancellation.js';

// A hosted connection is rejected before any reset or DDL. CI uses native
// PostgreSQL; developer runs without TEST_DATABASE_URL use disposable PGlite.
const url=process.env.TEST_DATABASE_URL,zone='America/Toronto';
const HOST='00000000-0000-4000-8000-00000000d101',DRIVER='00000000-0000-4000-8000-00000000d102',OTHER='00000000-0000-4000-8000-00000000d103';
const rates=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});
let db,client,listing,legacyBefore,legacyId;
const sql=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const first=async(query,args=[])=>(await db.query(query,args)).rows[0];
async function denied(fn,code){await db.exec('savepoint denied');try{await assert.rejects(fn,e=>e.code===code);}finally{await db.exec('rollback to savepoint denied;release savepoint denied');}}
function quote(startsAt,hours=744){return quoteParking({tariff:rates,startsAt,endsAt:new Date(new Date(startsAt).getTime()+hours*3600000),timeZone:zone});}
async function registered(q,{version=V2,spot='A',driver=DRIVER,session='cs_test_policy',scheduled=true}={}){
 const id=(await first("select public.reserve_priced_booking_hold($1,$2,$3,$4,$5,now()+interval '30 minutes',$6::jsonb) id",[listing,driver,spot,q.startsAt,q.endsAt,JSON.stringify(q)])).id;
 const metadata={hold_id:id,listing_id:String(listing),renter_id:driver,host_id:HOST,connected_account_id:'acct_synthetic',hours:String(q.hours),
  subtotal_cents:String(q.subtotalCents),service_fee_cents:String(q.serviceFeeCents),total_cents:String(q.totalCents),spot_label:spot};
 if(version!==null)metadata.cancellation_policy_version=version;
 await db.query('update public.booking_holds set stripe_checkout_session_id=$2,expected_total_cents=$3,expected_connected_account_id=$4,checkout_metadata=$5::jsonb where id=$1',
  [id,session,q.totalCents,'acct_synthetic',JSON.stringify(metadata)]);
 const row={listing_id:listing,renter_id:driver,hours:q.hours,total:q.totalCents/100,subtotal:q.subtotalCents/100,service_fee:q.serviceFeeCents/100,
  stripe_checkout_session_id:session,stripe_payment_intent_id:'pi_synthetic',stripe_charge_id:'ch_synthetic',stripe_connected_account_id:'acct_synthetic',spot_label:spot,
  paid_at:scheduled?new Date().toISOString():q.startsAt,booking_date:scheduled?q.startsAt.slice(0,10):null,start_hour:scheduled?9:null,
  scheduled_starts_at:scheduled?q.startsAt:null,property_time_zone:zone,pricing_quote:q};
 return {id,row};
}
async function settle(r){return (await first('select public.settle_initial_booking_checkout($1,$2::jsonb,false) result',[r.id,JSON.stringify(r.row)])).result;}
async function booking(noticeHours=48,version=V2){
 const start=(await first("select date_trunc('hour',clock_timestamp())+($1::text||' hours')::interval start",[noticeHours])).start;
 return (await settle(await registered(quote(start),{version}))).booking;
}
function operation(b,changes={}){return {booking_id:b.id,request_key:'synthetic-policy-cancel',requested_by:DRIVER,actor:'driver',action:'cancel',reason_code:'driver_plans',
 explanation:'Disposable cancellation policy test',fee_payer:'parkshare',connected_account_id:b.stripe_connected_account_id,payment_intent_id:b.stripe_payment_intent_id,
 charge_id:b.stripe_charge_id,livemode:false,gross_cents:Math.round(b.total*100),amount_cents:Math.round(b.total*100),processing_fee_cents:0,...changes};}
const reserve=async op=>(await first('select public.reserve_booking_refund($1::jsonb) result',[JSON.stringify(op)])).result;

before(async()=>{
 if(url){assertLocalRehearsalUrl(url);client=new pg.Client({connectionString:url});await client.connect();db={query:(...args)=>client.query(...args),exec:sql=>client.query(sql),close:()=>client.end()};}
 else db=await PGlite.create({extensions:{btree_gist,uuid_ossp}});
 await db.exec('drop schema if exists parkshare_private cascade');
 await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
 for(const name of ['20261019182335_multiple_refund_ledger_005188.sql','20261020205407_extension_settlement_005116_005260.sql',
  '20261021210715_initial_booking_refund_history.sql','20261101195507_qa_listing_pause_005445.sql','20261111033631_cancellation_reason_fee_policy.sql'])await db.exec(await sql(name));
 for(const [id,role] of [[HOST,'host'],[DRIVER,'driver'],[OTHER,'driver']])await db.query("insert into auth.users(id,email,raw_user_meta_data)values($1,$2,jsonb_build_object('name','Synthetic policy test','role',$3::text))",[id,id+'@example.invalid',role]);
 listing=(await first("insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone,availability,spots)values($1,'Synthetic policy driveway','123 Synthetic Street, Toronto ON M5V 2T6',3,2,43.65,-79.38,$2,$3::jsonb,'[{\"forRent\":true},{\"forRent\":true}]') returning id",[HOST,zone,JSON.stringify(createAvailabilityPreset('anytime',zone))])).id;
 for(const name of ['20261122163447_host_listing_applications_staff_approval.sql','20261122164153_host_application_service_identity_access.sql'])await db.exec('begin;'+await sql(name)+'commit;');
 await db.exec(await sql('20261223153658_multi_rate_listing_and_booking_snapshots.sql'));
 await db.query('update public.listings set pricing_tariff=$1::jsonb where id=$2',[JSON.stringify(rates),listing]);
 const old=await settle(await registered(quote('2030-01-04T14:00Z'),{version:null,spot:'B',driver:OTHER,session:'cs_test_legacy_policy'}));
 legacyId=old.booking.id;legacyBefore=await first('select to_jsonb(b) data from public.bookings b where id=$1',[legacyId]);
 await db.exec(await sql('20261224150441_long_stay_cancellation_policy.sql'));
});
beforeEach(async()=>{await db.exec('begin');});
afterEach(async()=>{await db.exec('rollback');});
after(async()=>{await db?.close();});

test('policy migration preserves every field on an existing accepted monthly booking',async()=>{
 assert.deepEqual(await first('select to_jsonb(b) data from public.bookings b where id=$1',[legacyId]),legacyBefore);
 assert.equal(legacyBefore.data.cancellation_policy_version,V1);assert.equal(legacyBefore.data.total,287.5);
});
test('policy marker is service-only and reports the exact accepted version',async()=>{
 assert.equal((await first('select public.scheduled_cancellation_policy_version() version')).version,V2);
 for(const role of ['anon','authenticated']){
  assert.equal((await first("select has_function_privilege($1,'public.scheduled_cancellation_policy_version()','EXECUTE') allowed",[role])).allowed,false);
 }
 assert.equal((await first("select has_function_privilege('service_role','public.scheduled_cancellation_policy_version()','EXECUTE') allowed")).allowed,true);
});
test('settlement freezes the server hold policy, ignores payload downgrades and applies only once',async()=>{
 const q=quote('2030-01-05T14:00Z'),r=await registered(q);r.row.cancellation_policy_version=V1;
 const a=await settle(r);assert.equal(a.applied,true);assert.equal(a.booking.cancellation_policy_version,V2);
 assert.deepEqual(a.booking.accepted_pricing_quote,q);assert.equal(a.booking.total,287.5);assert.equal(a.booking.service_fee,37.5);
 assert.equal((await settle(r)).applied,false);
 assert.equal((await first('select count(*)::int n from public.booking_holds where id=$1',[r.id])).n,0);
});
test('old in-flight long-stay checkouts missing the new metadata keep their original one-hour terms',async()=>{
 const r=await registered(quote('2030-01-05T14:00Z'),{version:null});r.row.cancellation_policy_version=V2;
 assert.equal((await settle(r)).booking.cancellation_policy_version,V1);
});
test('unrecognized policies and 24-hour policies attached to short or Book Now holds cannot settle',async()=>{
 for(const opts of [{version:'forged'},{hours:167.75},{scheduled:false}]){
  await db.exec('savepoint scenario');
  try{const r=await registered(quote('2030-01-05T14:00Z',opts.hours||744),opts);await denied(()=>settle(r),'22023');}
  finally{await db.exec('rollback to savepoint scenario;release savepoint scenario');}
 }
});
test('the accepted cancellation policy cannot be changed after settlement',async()=>{
 const b=await booking();await denied(()=>db.query('update public.bookings set cancellation_policy_version=$1 where id=$2',[V1,b.id]),'42501');
});
test('database refund reservation blocks a late 24-hour Driver cancellation before any provider request',async()=>{
 const b=await booking(2);await denied(()=>reserve(operation(b)),'P0079');
 assert.equal((await first('select count(*)::int n from public.booking_refund_operations')).n,0);
 assert.equal((await first('select cancellation_requested_at from public.bookings where id=$1',[b.id])).cancellation_requested_at,null);
});
test('timely long-stay cancellation reserves the full refund once and can safely resume later',async()=>{
 const b=await booking(48),op=operation(b),a=await reserve(op);assert.equal(Number(a.amount_cents),Math.round(b.total*100));
 // Local-only clock simulation: a retry after the original accepted operation
 // must return that operation, rather than creating a second refund.
 await db.query("update public.bookings set scheduled_starts_at=clock_timestamp()+interval '2 hours' where id=$1",[b.id]);
 assert.equal((await reserve(op)).id,a.id);
 assert.equal((await first('select count(*)::int n from public.booking_refund_operations')).n,1);
});
test('legacy long bookings, Host cancellations and approved staff exceptions retain their existing paths',async()=>{
 for(const kind of ['legacy','host','staff']){
  await db.exec('savepoint scenario');
  try{
   const b=await booking(2,kind==='legacy'?V1:V2);
   const changes=kind==='host'?{actor:'host',requested_by:HOST,reason_code:'host_unavailable'}:kind==='staff'?{actor:'staff',reason_code:'staff_exception'}:{};
   assert.equal(Number((await reserve(operation(b,changes))).amount_cents),Math.round(b.total*100));
  }finally{await db.exec('rollback to savepoint scenario;release savepoint scenario');}
 }
});
test('staff eligibility verification cannot bypass the accepted Driver deadline',async()=>{
 const b=await booking(2);await denied(()=>reserve(operation(b,{actor:'staff',reason_code:'staff_driver_eligible'})),'P0079');
});
