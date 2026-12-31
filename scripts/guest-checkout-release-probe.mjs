// Final stage for the callers' validated disposable catalog rehearsals.
// Opens no connections and makes no provider calls or hosted writes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {identifier} from './qa-schema-rehearsal.mjs';
import {createParkingTariff,quoteParking} from '../src/lib/parkingPricing.js';
import {createAvailabilityPreset} from '../src/lib/listingAvailability.js';

export const guestReleaseMigrations=[
 '20261122163447_host_listing_applications_staff_approval.sql',
 '20261122164153_host_application_service_identity_access.sql',
 '20261223153658_multi_rate_listing_and_booking_snapshots.sql',
 '20261224150441_long_stay_cancellation_policy.sql',
 '20261231142427_guest_booking_participants.sql',
];
async function captureRows(db,shape){
 if(!shape)shape=(await db.query("select table_schema,table_name,array_agg(column_name::text order by ordinal_position) columns from information_schema.columns c where table_schema in('public','auth','storage','parkshare_private') and exists(select 1 from information_schema.tables t where t.table_schema=c.table_schema and t.table_name=c.table_name and t.table_type='BASE TABLE') group by table_schema,table_name order by table_schema,table_name")).rows;
 const rows=[];
 for(const table of shape){
  const name=identifier(table.table_schema)+'.'+identifier(table.table_name);
  // Host approval adds one reviewed private bucket. Compare every original
  // bucket field while checking that specific new bucket separately below.
  const filter=table.table_schema==='storage'&&table.table_name==='buckets'?"where id<>'host-ownership-documents'":'';
  const result=(await db.query(`select count(*)::int count,md5(coalesce(string_agg(row::text,'|' order by row::text),'')) digest from(select (select jsonb_object_agg(k,v) from jsonb_each(to_jsonb(t)) j(k,v) where k=any($1::text[])) row from ${name} t ${filter}) original`,[table.columns])).rows[0];
  rows.push({table:name,...result});
 }
 return {shape,rows};
}
export async function runGuestCheckoutReleaseProbe(db,report){
 report.checks??=[];report.migrations??=[];
 const check=async(name,fn)=>{await fn();report.checks.push({name:'guest checkout release: '+name,status:'passed'});};
 assert.equal((await db.query("select count(*)::int n from storage.buckets where id='host-ownership-documents'")).rows[0].n,0,'Host approval prerequisites must not already be installed');
 const before=await captureRows(db);
 for(const name of guestReleaseMigrations){
  const sql=await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
  await db.exec(name.startsWith('202611')?'begin;'+sql+'commit;':sql);
  report.migrations.push({name,sha256:createHash('sha256').update(sql).digest('hex'),status:'passed'});
 }
 const unchanged=async()=>assert.deepEqual((await captureRows(db,before.shape)).rows,before.rows);
 const bucket=(await db.query("select public,file_size_limit from storage.buckets where id='host-ownership-documents'")).rows[0];
 assert.equal(bucket.public,false);assert.equal(Number(bucket.file_size_limit),5242880);
 await check('full release chain preserves every original row and field in all four application schemas',unchanged);
 await check('registered identities backfill without creating any Auth or profile account',async()=>{
  const counts=(await db.query("select (select count(*) from public.profiles)::int profiles,(select count(*) from parkshare_private.booking_participants where kind='registered')::int participants,(select count(*) from parkshare_private.booking_participants where kind='guest')::int guests")).rows[0];
  assert.equal(counts.profiles,counts.participants);assert.equal(counts.guests,0);
 });
 await check('all five renter references retain deletion rules and service-only access',async()=>{
  const refs=(await db.query("select conrelid::regclass::text relation,confdeltype action from pg_constraint where confrelid='parkshare_private.booking_participants'::regclass and contype='f' order by 1")).rows;
  assert.deepEqual(refs.map(row=>[row.relation,row.action]),[['booking_hold_attempts','c'],['booking_holds','c'],['bookings','r'],['pending_booking_extensions','r'],['zero_cost_booking_extensions','a']]);
  for(const role of ['anon','authenticated']){
   for(const table of ['booking_participants','guest_checkout_attempts'])assert.equal((await db.query("select has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') allowed",[role,'parkshare_private.'+table])).rows[0].allowed,false);
   for(const name of ['guest_create_participant(uuid,text,jsonb,text,text,timestamp with time zone)','guest_resolve_participant(uuid)'])assert.equal((await db.query("select has_function_privilege($1,$2,'EXECUTE') allowed",[role,'public.'+name])).rows[0].allowed,false);
  }
 });
 await check('synthetic guest settles accepted prices once without an Auth or profile account',async()=>{
  await db.exec('begin');
  try{
   const listing=(await db.query('select id,host_id from public.listings order by id limit 1')).rows[0];assert.ok(listing,'Rehearsal must seed a legacy listing');
   const tariff=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250}),zone='America/Toronto';
   await db.query('update public.listings set price=3,spaces=greatest(spaces,1),pricing_tariff=$2::jsonb,availability=$3::jsonb,time_zone=$4 where id=$1',[listing.id,JSON.stringify(tariff),JSON.stringify(createAvailabilityPreset('anytime',zone)),zone]);
   const guest=randomUUID(),vehicle={id:'primary',vehicleType:'sedan',vehicleMake:'Toyota',vehicleModel:'Corolla',vehicleColour:'White',licensePlate:'REHEARSE'};
   await db.query("select public.guest_create_participant($1,'guest@example.invalid',$2::jsonb,$3,$4,now()+interval '60 days')",[guest,JSON.stringify(vehicle),'a'.repeat(64),'b'.repeat(64)]);
   const startsAt=new Date(Math.ceil(Date.now()/900000)*900000+10*86400000),q=quoteParking({tariff,startsAt,endsAt:new Date(startsAt.getTime()+2*3600000),timeZone:zone});
   const hold=(await db.query("select public.reserve_priced_booking_hold($1,$2,'A',$3,$4,now()+interval '30 minutes',$5::jsonb) id",[listing.id,guest,q.startsAt,q.endsAt,JSON.stringify(q)])).rows[0].id;
   const session='cs_test_guest_rehearsal',metadata={hold_id:hold,listing_id:String(listing.id),renter_id:guest,host_id:listing.host_id,connected_account_id:'acct_synthetic',hours:String(q.hours),subtotal_cents:String(q.subtotalCents),service_fee_cents:String(q.serviceFeeCents),total_cents:String(q.totalCents),spot_label:'A',cancellation_policy_version:'scheduled-full-refund-1h-v1'};
   await db.query('update public.booking_holds set stripe_checkout_session_id=$2,expected_total_cents=$3,expected_connected_account_id=$4,checkout_metadata=$5::jsonb where id=$1',[hold,session,q.totalCents,'acct_synthetic',JSON.stringify(metadata)]);
   const booking={listing_id:listing.id,renter_id:guest,hours:q.hours,total:q.totalCents/100,subtotal:q.subtotalCents/100,service_fee:q.serviceFeeCents/100,stripe_checkout_session_id:session,stripe_payment_intent_id:'pi_synthetic',stripe_charge_id:'ch_synthetic',stripe_connected_account_id:'acct_synthetic',spot_label:'A',paid_at:q.startsAt,property_time_zone:zone,pricing_quote:q};
   const settle=async()=>(await db.query('select public.settle_initial_booking_checkout($1,$2::jsonb,false) data',[hold,JSON.stringify(booking)])).rows[0].data;
   const settled=await settle();assert.equal(settled.applied,true);assert.equal(settled.booking.total,6.9);assert.deepEqual(settled.booking.accepted_pricing_quote,q);assert.equal((await settle()).applied,false);
   assert.equal((await db.query('select public.guest_resolve_participant($1) data',[guest])).rows[0].data.bookingId,settled.booking.id);
   assert.deepEqual((await db.query('select (select count(*) from auth.users where id=$1)::int auth,(select count(*) from public.profiles where id=$1)::int profiles',[guest])).rows[0],{auth:0,profiles:0});
  }finally{await db.exec('rollback');}
 });
 await check('synthetic settlement leaves all existing reservations, identities and queues unchanged',unchanged);
}
