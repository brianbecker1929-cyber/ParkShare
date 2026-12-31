import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {uuid_ossp} from '@electric-sql/pglite/contrib/uuid_ossp';
import {loadSnapshot,restoreSnapshot,applyProposals,assertLocalRehearsalUrl} from '../../scripts/qa-schema-rehearsal.mjs';
import {createParkingTariff,quoteParking,quoteParkingExtension} from '../../src/lib/parkingPricing.js';
import {createAvailabilityPreset} from '../../src/lib/listingAvailability.js';

const url=process.env.TEST_DATABASE_URL,zone='America/Toronto';
const HOST='00000000-0000-4000-8000-00000000e101',DRIVER='00000000-0000-4000-8000-00000000e102',GUEST='00000000-0000-4000-8000-00000000e103';
const CONCURRENT_DRIVER='00000000-0000-4000-8000-00000000e108';
const tariff=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});
const FUTURE=new Date(Math.floor(Date.now()/900000)*900000+86400000).toISOString(),NEXT=new Date(Math.floor(Date.now()/900000)*900000+2*86400000).toISOString();
const vehicle={id:'primary',vehicleType:'sedan',vehicleMake:'Toyota',vehicleModel:'Corolla',vehicleColour:'White',licensePlate:'GUEST123'};
let db,client,listing,legacyId,legacyBefore,originalCounts,signupWasBlocked=false,signupBlockedAtAuth=false;
const sql=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const first=async(query,args=[])=>(await db.query(query,args)).rows[0];
async function denied(fn,code){await db.exec('savepoint denied');try{await assert.rejects(fn,e=>!code||e.code===code);}finally{await db.exec('rollback to savepoint denied;release savepoint denied');}}
const guestArgs=(id=GUEST,email='guest@example.invalid',ip='a'.repeat(64),emailDigest='b'.repeat(64))=>[id,email,JSON.stringify(vehicle),ip,emailDigest];
async function guest(...args){return (await first("select public.guest_create_participant($1,$2,$3::jsonb,$4,$5,now()+interval '60 days') data",guestArgs(...args))).data;}
function quote(start,hours=2){return quoteParking({tariff,startsAt:start,endsAt:new Date(new Date(start).getTime()+hours*3600000),timeZone:zone});}
async function hold(q,renter=GUEST,spot='A'){
 return (await first("select public.reserve_priced_booking_hold($1,$2,$3,$4,$5,now()+interval '30 minutes',$6::jsonb) id",[listing,renter,spot,q.startsAt,q.endsAt,JSON.stringify(q)])).id;
}
async function registered(q,{renter=GUEST,session='cs_test_guest',spot='A'}={}){
 const id=await hold(q,renter,spot);
 const metadata={hold_id:id,listing_id:String(listing),renter_id:renter,host_id:HOST,connected_account_id:'acct_synthetic',hours:String(q.hours),
  subtotal_cents:String(q.subtotalCents),service_fee_cents:String(q.serviceFeeCents),total_cents:String(q.totalCents),spot_label:spot,cancellation_policy_version:'scheduled-full-refund-1h-v1'};
 await db.query('update public.booking_holds set stripe_checkout_session_id=$2,expected_total_cents=$3,expected_connected_account_id=$4,checkout_metadata=$5::jsonb where id=$1',[id,session,q.totalCents,'acct_synthetic',JSON.stringify(metadata)]);
 return {id,row:{listing_id:listing,renter_id:renter,hours:q.hours,total:q.totalCents/100,subtotal:q.subtotalCents/100,service_fee:q.serviceFeeCents/100,
  stripe_checkout_session_id:session,stripe_payment_intent_id:'pi_synthetic',stripe_charge_id:'ch_synthetic',stripe_connected_account_id:'acct_synthetic',spot_label:spot,
  paid_at:q.startsAt,property_time_zone:zone,pricing_quote:q}};
}
async function settle(r){return (await first('select public.settle_initial_booking_checkout($1,$2::jsonb,false) data',[r.id,JSON.stringify(r.row)])).data;}
async function active(hours=8){
 await guest();const starts=(await first("select date_trunc('minute',now())-interval '1 hour' start")).start;
 const q=quote(starts,hours),r=await registered(q);return {q,booking:(await settle(r)).booking};
}
async function installGuestMigration(migration){
 if(!url)return db.exec(migration);
 // Pause the real migration transaction immediately before its backfill and
 // attempt an actual Auth signup from a second PostgreSQL connection. This
 // exercises the Auth -> profile lock/trigger handover, not merely SQL text.
 const boundary=migration.indexOf('\nINSERT INTO parkshare_private.booking_participants(id,kind,registered_profile_id)');
 assert.ok(boundary>0);const peer=new pg.Client({connectionString:url});await peer.connect();let signup;
 try{
  const migrationPid=(await first('select pg_backend_pid() pid')).pid;
  const signupPid=(await peer.query('select pg_backend_pid() pid')).rows[0].pid;
  await db.exec(migration.slice(0,boundary));
  signup=peer.query("insert into auth.users(id,email,raw_user_meta_data)values($1,'concurrentdriver@example.invalid','{\"name\":\"Concurrent driver\",\"role\":\"driver\"}')",[CONCURRENT_DRIVER]);
  signup.catch(()=>{});
  for(let attempt=0;attempt<200;attempt++){
   const locks=await first(`select $1::int=any(pg_blocking_pids($2::int)) blocked,
    exists(select 1 from pg_locks where pid=$2 and relation='auth.users'::regclass and not granted) at_auth,
    exists(select 1 from pg_locks where pid=$1 and relation='auth.users'::regclass and mode='AccessExclusiveLock' and granted) auth_exclusive`,[migrationPid,signupPid]);
   signupWasBlocked=locks.blocked;signupBlockedAtAuth=locks.at_auth;
   assert.equal(locks.auth_exclusive,true,'The migration must take its final Auth FK-removal lock before waiting for profile writes');
   if(signupWasBlocked)break;
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.equal(signupWasBlocked,true,'Concurrent profile creation must wait for the backfill/trigger transaction');
  assert.equal(signupBlockedAtAuth,true,'Signup must queue before taking an Auth lock, rather than hold Auth while waiting for profiles');
  await db.exec(migration.slice(boundary));await signup;
  originalCounts.auth_count++;originalCounts.profile_count++;
 }catch(error){await db.exec('rollback');await signup?.catch(()=>{});throw error;}
 finally{await peer.end();}
}
before(async()=>{
 if(url){assertLocalRehearsalUrl(url);client=new pg.Client({connectionString:url});await client.connect();db={query:(...args)=>client.query(...args),exec:sql=>client.query(sql),close:()=>client.end()};}
 else db=await PGlite.create({extensions:{btree_gist,uuid_ossp}});
 await db.exec('drop schema if exists parkshare_private cascade');await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
 for(const name of ['20261019182335_multiple_refund_ledger_005188.sql','20261020205407_extension_settlement_005116_005260.sql','20261021210715_initial_booking_refund_history.sql','20261101195507_qa_listing_pause_005445.sql','20261111033631_cancellation_reason_fee_policy.sql'])await db.exec(await sql(name));
 for(const [id,role] of [[HOST,'host'],[DRIVER,'driver']])await db.query("insert into auth.users(id,email,raw_user_meta_data)values($1,$2,jsonb_build_object('name','Synthetic guest rehearsal','role',$3::text))",[id,id+'@example.invalid',role]);
 listing=(await first("insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone,availability,spots)values($1,'Synthetic guest driveway','123 Synthetic Street, Toronto ON M5V 2T6',3,2,43.65,-79.38,$2,$3::jsonb,'[{\"forRent\":true},{\"forRent\":true}]') returning id",[HOST,zone,JSON.stringify(createAvailabilityPreset('anytime',zone))])).id;
 for(const name of ['20261122163447_host_listing_applications_staff_approval.sql','20261122164153_host_application_service_identity_access.sql'])await db.exec('begin;'+await sql(name)+'commit;');
 await db.exec(await sql('20261223153658_multi_rate_listing_and_booking_snapshots.sql'));
 await db.query('update public.listings set pricing_tariff=$1::jsonb where id=$2',[JSON.stringify(tariff),listing]);
 await db.exec(await sql('20261224150441_long_stay_cancellation_policy.sql'));
 const q=quote('2030-01-04T14:00Z');legacyId=(await settle(await registered(q,{renter:DRIVER,session:'cs_test_legacy_guest',spot:'B'}))).booking.id;
 legacyBefore=(await first('select to_jsonb(b) data from public.bookings b where id=$1',[legacyId])).data;
 originalCounts=await first('select (select count(*)::int from auth.users) auth_count,(select count(*)::int from public.profiles) profile_count');
 await installGuestMigration(await sql('20261231142427_guest_booking_participants.sql'));
});
beforeEach(async()=>{await db.exec('begin');});afterEach(async()=>{await db.exec('rollback');});after(async()=>{await db?.close();});

test('guest migration preserves legacy reservations and registered identities without creating auth accounts',async()=>{
 assert.deepEqual((await first('select to_jsonb(b) data from public.bookings b where id=$1',[legacyId])).data,legacyBefore);
 assert.deepEqual(await first('select (select count(*)::int from auth.users) auth_count,(select count(*)::int from public.profiles) profile_count'),originalCounts);
 assert.equal((await first('select public.guest_resolve_participant($1) data',[DRIVER])).data.kind,'registered');
 await guest();assert.equal((await first('select count(*)::int n from auth.users where id=$1',[GUEST])).n,0);assert.equal((await first('select count(*)::int n from public.profiles where id=$1',[GUEST])).n,0);
});
test('exact renter references preserve their previous delete actions and service-only participant storage',async()=>{
 const rows=(await db.query("select conrelid::regclass::text relation,confdeltype action from pg_constraint where confrelid='parkshare_private.booking_participants'::regclass and contype='f' order by 1")).rows;
 assert.deepEqual(rows.map(r=>[r.relation,r.action]),[['booking_hold_attempts','c'],['booking_holds','c'],['bookings','r'],['pending_booking_extensions','r'],['zero_cost_booking_extensions','a']]);
 for(const role of ['anon','authenticated']){
  assert.equal((await first("select has_table_privilege($1,'parkshare_private.booking_participants','SELECT,INSERT,UPDATE,DELETE') allowed",[role])).allowed,false);
  assert.equal((await first("select has_function_privilege($1,'public.guest_create_participant(uuid,text,jsonb,text,text,timestamptz)','EXECUTE') allowed",[role])).allowed,false);
  assert.equal((await first("select has_function_privilege($1,'public.guest_resolve_participant(uuid)','EXECUTE') allowed",[role])).allowed,false);
 }
});
test('new legitimate profiles automatically receive their same registered reservation identity',async()=>{
 const id='00000000-0000-4000-8000-00000000e104';await db.query("insert into auth.users(id,email,raw_user_meta_data)values($1,'newdriver@example.invalid','{\"name\":\"New driver\",\"role\":\"driver\"}')",[id]);
 const person=(await first('select public.guest_resolve_participant($1) data',[id])).data;assert.equal(person.id,id);assert.equal(person.kind,'registered');assert.equal(person.email,'newdriver@example.invalid');
});
test('native concurrent signup waits for migration and can book with its registered identity',{skip:!url},async()=>{
 assert.equal(signupWasBlocked,true);assert.equal(signupBlockedAtAuth,true);
 const person=(await first('select public.guest_resolve_participant($1) data',[CONCURRENT_DRIVER])).data;
 assert.equal(person.id,CONCURRENT_DRIVER);assert.equal(person.kind,'registered');assert.equal(person.email,'concurrentdriver@example.invalid');
 assert.ok(await hold(quote(FUTURE),CONCURRENT_DRIVER));
});
test('guest quotas aggregate across new participant IDs by email and IP with bounded retry recovery',async()=>{
 for(let i=0;i<4;i++)await guest(`00000000-0000-4000-8000-${String(900+i).padStart(12,'0')}`);
 await denied(()=>guest('00000000-0000-4000-8000-000000000999'),'P0091');
 await db.exec("update parkshare_private.guest_checkout_attempts set created_at=now()-interval '3 hours'");
 await guest('00000000-0000-4000-8000-000000000999');
 for(let i=0;i<11;i++)await guest(`00000000-0000-4000-8000-${String(1000+i).padStart(12,'0')}`,`guest${i}@example.invalid`,'a'.repeat(64),String(i+1).padStart(64,'0'));
 await denied(()=>guest('00000000-0000-4000-8000-000000002000','another@example.invalid','a'.repeat(64),'c'.repeat(64)),'P0091');
});
test('one guest identity cannot acquire another initial hold, even after its first hold is deleted',async()=>{
 await guest();const q=quote(FUTURE),id=await hold(q);
 await denied(()=>hold(quote(NEXT)),'P0092');
 await db.query('delete from public.booking_holds where id=$1',[id]);
 await denied(()=>hold(quote(NEXT)),'P0092');
});
test('guest paid settlement uses existing snapshots, preserves fee math and replays once',async()=>{
 await guest();const r=await registered(quote(FUTURE));
 const first=await settle(r);assert.equal(first.applied,true);assert.equal(first.booking.total,6.9);assert.equal(first.booking.renter_id,GUEST);
 assert.equal((await settle(r)).applied,false);const recipient=(await db.query('select public.guest_resolve_participant($1) data',[GUEST])).rows[0].data;assert.equal(recipient.bookingId,first.booking.id);
 await denied(()=>hold(quote(NEXT)),'P0092');
});
test('active guest can extend the same reservation for zero cost atomically without a new auth user',async()=>{
 const {q,booking}=await active(),next=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+3600000)}).quote;
 const args=[booking.id,GUEST,'00000000-0000-4000-8000-00000000e106',JSON.stringify(q),JSON.stringify(next)];
 const apply=()=>first('select public.apply_zero_cost_booking_extension($1,$2,$3,$4::jsonb,$5::jsonb) data',args);
 assert.equal((await apply()).data.applied,true);assert.equal((await apply()).data.applied,false);
 const row=await first('select hours,total from public.bookings where id=$1',[booking.id]);assert.equal(Number(row.hours),9);assert.equal(Number(row.total),17.25);
 assert.equal((await first('select count(*)::int n from auth.users where id=$1',[GUEST])).n,0);
});
test('revoked guest identities cannot reserve holds and malformed contacts fail validation',async()=>{
 await guest();await db.query('update parkshare_private.booking_participants set revoked_at=now() where id=$1',[GUEST]);await denied(()=>hold(quote(FUTURE)),'P0092');
 await denied(()=>guest('00000000-0000-4000-8000-00000000e107','not-an-email'),'22023');
});

test('guest hold cannot outlive its secure management identity',async()=>{await guest();await denied(()=>hold(quote(new Date(Date.now()+61*86400000).toISOString())),'P0092');});

test('guest consent is recorded by the server with an immutable versioned identity',async()=>{
 const person=await guest();assert.equal(person.termsVersion,'guest-checkout-2026-12-31');assert.ok(Number.isFinite(Date.parse(person.termsAcceptedAt)));
 const row=await first('select terms_version,terms_accepted_at,registered_profile_id from parkshare_private.booking_participants where id=$1',[GUEST]);assert.equal(row.registered_profile_id,null);assert.equal(row.terms_version,person.termsVersion);
});
test('guest paid extensions preserve accepted prices and settle once through the existing financial RPC',async()=>{
 const {q,booking}=await active(2);
 const delta=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+6*3600000)});
 const held=await first("select * from public.reserve_extension_checkout_hold($1,$2,6,now()+interval '30 minutes')",[booking.id,GUEST]);
 await db.query("update public.booking_holds set stripe_checkout_session_id='cs_test_guest_delta',expected_connected_account_id='acct_synthetic',expected_total_cents=$2 where id=$1",[held.hold_id,delta.totalCents]);
 await db.query(`insert into public.pending_booking_extensions(booking_id,renter_id,added_hours,expected_total_cents,expected_service_fee_cents,expected_connected_account_id,stripe_checkout_session_id,hold_id,pricing_quote,previous_pricing_quote)
 values($1,$2,6,$3,$4,'acct_synthetic','cs_test_guest_delta',$5,$6::jsonb,$7::jsonb)`,[booking.id,GUEST,delta.totalCents,delta.serviceFeeCents,held.hold_id,JSON.stringify(delta.quote),JSON.stringify(q)]);
 const apply=()=>first("select * from public.apply_paid_booking_extension('cs_test_guest_delta',$1,$2,6,$3,'pi_guest_delta','ch_guest_delta','acct_synthetic',now())",[booking.id,GUEST,delta.totalCents]);
 assert.equal((await apply()).applied,true);assert.equal((await apply()).applied,false);
 const saved=await first('select hours,total,pricing_quote,accepted_pricing_quote from public.bookings where id=$1',[booking.id]);assert.equal(Number(saved.hours),8);assert.equal(Number(saved.total),6.9);assert.deepEqual(saved.pricing_quote,delta.quote);assert.deepEqual(saved.accepted_pricing_quote,q);
});

test('participant CHECK constraints reject NULL-shaped registered identity or guest contact/consent',async()=>{
 const badId='00000000-0000-4000-8000-00000000e199';
 await denied(()=>db.query("insert into parkshare_private.booking_participants(id,kind)values($1,'registered')",[badId]),'23514');
 for(const missing of ['contact_email','vehicle','terms_version']){
  const fields={contact_email:'guest@example.invalid',vehicle,terms_version:'guest-checkout-2026-12-31'};fields[missing]=null;
  await denied(()=>db.query("insert into parkshare_private.booking_participants(id,kind,contact_email,vehicle,expires_at,terms_version,terms_accepted_at)values($1,'guest',$2,$3::jsonb,now()+interval '60 days',$4,now())",[badId,fields.contact_email,fields.vehicle===null?null:JSON.stringify(fields.vehicle),fields.terms_version]),'23514');
 }
});

test('guest mailbox shares two active unpaid holds across distinct principals; settled payments do not consume quota',async()=>{
 const ids=['00000000-0000-4000-8000-00000000e201','00000000-0000-4000-8000-00000000e202','00000000-0000-4000-8000-00000000e203'];
 for(const id of ids)await guest(id);
 const q1=quote(FUTURE),q2=quote(NEXT),q3=quote(new Date(Date.parse(NEXT)+86400000).toISOString());
 const firstCheckout=await registered(q1,{renter:ids[0],session:'cs_test_guest_quota'});
 await hold(q2,ids[1]);let refusal;
 await denied(async()=>{try{await hold(q3,ids[2]);}catch(error){refusal=error;throw error;}},'P0058');
 const detail=JSON.parse(refusal.detail);assert.equal(detail.version,1);assert.equal(detail.reason,'active_checkouts');assert.deepEqual(detail.limits,['active_checkouts']);assert.ok(Date.parse(detail.retry_at)>Date.now());
 await settle(firstCheckout);assert.ok(await hold(q3,ids[2]));
});
test('guest readiness is a service-only read probe and detects a missing protection',async()=>{
 assert.equal((await first('select public.guest_booking_participants_ready() ready')).ready,true);
 for(const role of ['anon','authenticated'])assert.equal((await first("select has_function_privilege($1,'public.guest_booking_participants_ready()','EXECUTE') allowed",[role])).allowed,false);
 await db.exec('alter table public.booking_holds disable trigger guard_guest_booking_hold');
 assert.equal((await first('select public.guest_booking_participants_ready() ready')).ready,false);
});
