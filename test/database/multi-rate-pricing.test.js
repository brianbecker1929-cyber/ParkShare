import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {uuid_ossp} from '@electric-sql/pglite/contrib/uuid_ossp';
import {loadSnapshot,restoreSnapshot,applyProposals} from '../../scripts/qa-schema-rehearsal.mjs';
import {createParkingTariff,quoteParking,quoteParkingExtension} from '../../src/lib/parkingPricing.js';
import {createAvailabilityPreset} from '../../src/lib/listingAvailability.js';

const HOST='00000000-0000-4000-8000-00000000b101',DRIVER='00000000-0000-4000-8000-00000000b102',OTHER='00000000-0000-4000-8000-00000000b103';
const zone='America/Toronto',tariff=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});
const migration='20261223153658_multi_rate_listing_and_booking_snapshots.sql';
let db,listing;
const sql=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const first=async(query,args=[])=>(await db.query(query,args)).rows[0];
async function denied(fn,code){await db.exec('savepoint denied');try{await assert.rejects(fn,error=>!code||error.code===code);}finally{await db.exec('rollback to savepoint denied;release savepoint denied');}}
function quote(startsAt,hours,rates=tariff){return quoteParking({tariff:rates,startsAt,endsAt:new Date(new Date(startsAt).getTime()+hours*3600_000),timeZone:zone});}
async function setTariff(rates=tariff){await db.query('update public.listings set pricing_tariff=$1::jsonb where id=$2',[JSON.stringify(rates),listing]);}
async function hold(q,driver=DRIVER,spot='A'){
 return (await first("select public.reserve_priced_booking_hold($1,$2,$3,$4,$5,now()+interval '30 minutes',$6::jsonb) id",[listing,driver,spot,q.startsAt,q.endsAt,JSON.stringify(q)])).id;
}
async function registered(q,session='cs_test_multi'){
 const id=await hold(q);
 const metadata={hold_id:id,listing_id:String(listing),renter_id:DRIVER,host_id:HOST,connected_account_id:'acct_synthetic',hours:String(q.hours),
  subtotal_cents:String(q.subtotalCents),service_fee_cents:String(q.serviceFeeCents),total_cents:String(q.totalCents),spot_label:'A'};
 await db.query('update public.booking_holds set stripe_checkout_session_id=$2,expected_total_cents=$3,expected_connected_account_id=$4,checkout_metadata=$5::jsonb where id=$1',
  [id,session,q.totalCents,'acct_synthetic',JSON.stringify(metadata)]);
 const row={listing_id:listing,renter_id:DRIVER,hours:q.hours,total:q.totalCents/100,subtotal:q.subtotalCents/100,service_fee:q.serviceFeeCents/100,
  stripe_checkout_session_id:session,stripe_payment_intent_id:'pi_synthetic',stripe_charge_id:'ch_synthetic',stripe_connected_account_id:'acct_synthetic',spot_label:'A',
  paid_at:new Date().toISOString(),booking_date:q.startsAt.slice(0,10),start_hour:9,scheduled_starts_at:q.startsAt,property_time_zone:zone,pricing_quote:q};
 return {id,row};
}
async function settle(r){return (await first('select public.settle_initial_booking_checkout($1,$2::jsonb,false) result',[r.id,JSON.stringify(r.row)])).result;}
async function active(hours=8){
 const start=(await first("select date_trunc('minute',now())-interval '1 hour' start")).start;
 const q=quote(start,hours),r=await registered(q);return {q,booking:(await settle(r)).booking};
}
before(async()=>{
 db=await PGlite.create({extensions:{btree_gist,uuid_ossp}});
 await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
 for(const name of ['20261020205407_extension_settlement_005116_005260.sql','20261021210715_initial_booking_refund_history.sql','20261101195507_qa_listing_pause_005445.sql'])await db.exec(await sql(name));
 for(const [id,role] of [[HOST,'host'],[DRIVER,'driver'],[OTHER,'driver']])await db.query("insert into auth.users(id,email,raw_user_meta_data)values($1,$2,jsonb_build_object('name','Synthetic pricing test','role',$3::text))",[id,id+'@example.invalid',role]);
 listing=(await first("insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone,availability,spots)values($1,'Synthetic pricing driveway','123 Synthetic Street, Toronto ON M5V 2T6',3,2,43.65,-79.38,$2,$3::jsonb,'[{\"forRent\":true},{\"forRent\":true}]') returning id",[HOST,zone,JSON.stringify(createAvailabilityPreset('anytime',zone))])).id;
 await db.exec('begin;'+await sql('20261122163447_host_listing_applications_staff_approval.sql')+'commit;');
 await db.exec('begin;'+await sql('20261122164153_host_application_service_identity_access.sql')+'commit;');
 await db.exec(await sql(migration));
});
beforeEach(async()=>{await db.exec('begin');await setTariff();});
afterEach(async()=>{await db.exec('rollback');});
after(async()=>{await db?.close();});

test('migration preserves legacy amounts and backfills only an hourly tariff',async()=>{
 const row=await first('select price,pricing_tariff from public.listings where id=$1',[listing]);
 assert.equal(Number(row.price),3);assert.deepEqual(row.pricing_tariff,tariff);
 assert.equal((await first("select count(*)::int n from public.bookings where pricing_quote is not null")).n,0);
});
test('monthly-only storage keeps hourly disabled and rejects malformed rate snapshots',async()=>{
 const monthly=createParkingTariff({monthly:250});await setTariff(monthly);
 const row=await first('select price,pricing_tariff from public.listings where id=$1',[listing]);assert.equal(Number(row.price),250);assert.equal(row.pricing_tariff.rates.hourly,null);
 await denied(()=>setTariff({...monthly,version:2}),'22023');await denied(()=>setTariff({...monthly,version:undefined}),'22023');
});
test('a month-long payment settles once and keeps its accepted rates after Host edits',async()=>{
 const q=quote('2027-01-04T14:00:00Z',744),r=await registered(q);
 const result=await settle(r);assert.equal(result.applied,true);assert.equal(result.booking.total,287.5);
 assert.deepEqual(result.booking.accepted_pricing_quote,q);assert.deepEqual(result.booking.pricing_quote,q);
 await setTariff(createParkingTariff({hourly:99}));
 assert.deepEqual((await first('select accepted_pricing_quote from public.bookings where id=$1',[result.booking.id])).accepted_pricing_quote,q);
 assert.equal((await settle(r)).applied,false);
});
test('a full 745-hour autumn month is accepted while a stale Host tariff cannot acquire a hold',async()=>{
 const q=quote('2027-10-15T13:00:00Z',745);const r=await registered(q);assert.equal((await settle(r)).booking.hours,745);
 await setTariff(createParkingTariff({hourly:4}));await denied(()=>hold(quote('2027-01-05T14:00Z',2)),'P0077');
});
test('schedule enforcement rejects an overnight closure and even a one-minute gap',async()=>{
 const availability=createAvailabilityPreset('business',zone);
 await db.query('update public.listings set availability=$1::jsonb where id=$2',[JSON.stringify(availability),listing]);
 await denied(()=>hold(quote('2027-01-04T14:00Z',24)),'P0078');
 availability.weekly.mon.windows=[{start:'09:00',end:'09:01'},{start:'09:02',end:'17:00'}];
 await db.query('update public.listings set availability=$1::jsonb where id=$2',[JSON.stringify(availability),listing]);
 await denied(()=>hold(quote('2027-01-04T14:00:30Z',1)),'P0078');
});
test('zero-cost additional time is atomic, replay-safe, and keeps original money and tariff',async()=>{
 const {q,booking}=await active();
 const next=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+3600_000)}).quote;
 const args=[booking.id,DRIVER,'00000000-0000-4000-8000-00000000c101',JSON.stringify(q),JSON.stringify(next)];
 const apply=()=>first('select public.apply_zero_cost_booking_extension($1,$2,$3,$4::jsonb,$5::jsonb) result',args);
 assert.equal((await apply()).result.applied,true);assert.equal((await apply()).result.applied,false);
 const saved=await first('select * from public.bookings where id=$1',[booking.id]);assert.equal(Number(saved.hours),9);assert.equal(Number(saved.total),17.25);
 assert.deepEqual(saved.accepted_pricing_quote,q);assert.deepEqual(saved.pricing_quote,next);
 assert.equal((await first('select count(*)::int n from public.booking_extensions')).n,1);
 assert.equal((await first('select count(*)::int n from public.booking_holds')).n,0);
});
test('another Driver and a paid transition cannot use the free-extension operation',async()=>{
 const {q,booking}=await active();
 const next=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+3600_000)}).quote;
 await denied(()=>first('select public.apply_zero_cost_booking_extension($1,$2,$3,$4::jsonb,$5::jsonb)',[booking.id,OTHER,'00000000-0000-4000-8000-00000000c102',JSON.stringify(q),JSON.stringify(next)]),'P0001');
 const paid=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+24*3600_000)}).quote;
 await denied(()=>first('select public.apply_zero_cost_booking_extension($1,$2,$3,$4::jsonb,$5::jsonb)',[booking.id,DRIVER,'00000000-0000-4000-8000-00000000c103',JSON.stringify(q),JSON.stringify(paid)]),'22023');
 assert.equal(Number((await first('select hours from public.bookings where id=$1',[booking.id])).hours),8);
});
test('browser roles cannot grant parking time or access the free-extension audit',async()=>{
 for(const role of ['anon','authenticated']){
  const p=await first(`select has_function_privilege('${role}','public.apply_zero_cost_booking_extension(bigint,uuid,uuid,jsonb,jsonb)','EXECUTE') free,
   has_function_privilege('${role}','public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb)','EXECUTE') hold,
   has_table_privilege('${role}','public.zero_cost_booking_extensions','SELECT') audit`);
  assert.deepEqual(p,{free:false,hold:false,audit:false});
 }
 assert.equal((await first("select prosecdef from pg_proc where oid='public.host_listing_application(text,uuid,uuid,jsonb)'::regprocedure")).prosecdef,true);
});

test('a paid extension collects only the difference and advances its frozen quote exactly once',async()=>{
 const {q,booking}=await active(2);
 const delta=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+6*3600_000)});
 const held=await first("select * from public.reserve_extension_checkout_hold($1,$2,6,now()+interval '30 minutes')",[booking.id,DRIVER]);
 await db.query("update public.booking_holds set stripe_checkout_session_id='cs_test_delta',expected_connected_account_id='acct_synthetic',expected_total_cents=$2 where id=$1",[held.hold_id,delta.totalCents]);
 await db.query(`insert into public.pending_booking_extensions(booking_id,renter_id,added_hours,expected_total_cents,expected_service_fee_cents,
  expected_connected_account_id,stripe_checkout_session_id,hold_id,pricing_quote,previous_pricing_quote)
  values($1,$2,6,$3,$4,'acct_synthetic','cs_test_delta',$5,$6::jsonb,$7::jsonb)`,[booking.id,DRIVER,delta.totalCents,delta.serviceFeeCents,held.hold_id,JSON.stringify(delta.quote),JSON.stringify(q)]);
 await setTariff(createParkingTariff({hourly:99}));
 const apply=()=>first("select * from public.apply_paid_booking_extension('cs_test_delta',$1,$2,6,$3,'pi_delta','ch_delta','acct_synthetic',now())",[booking.id,DRIVER,delta.totalCents]);
 assert.equal((await apply()).applied,true);assert.equal((await apply()).applied,false);
 const saved=await first('select * from public.bookings where id=$1',[booking.id]);assert.equal(Number(saved.hours),8);assert.equal(Number(saved.total),6.9);
 assert.deepEqual(saved.pricing_quote,delta.quote);assert.deepEqual(saved.accepted_pricing_quote,q);
 assert.equal(Number((await first("select added_amount from public.booking_extensions where stripe_checkout_session_id='cs_test_delta'")).added_amount),10.35);
});
test('a conflicting spot blocks a free extension and rolls back every audit and money change',async()=>{
 const {q,booking}=await active();
 const next=quoteParkingExtension({previousQuote:q,endsAt:new Date(new Date(q.endsAt).getTime()+3600_000)}).quote;
 await hold(quote(q.endsAt,1),OTHER,'A');
 await denied(()=>first('select public.apply_zero_cost_booking_extension($1,$2,$3,$4::jsonb,$5::jsonb)',
  [booking.id,DRIVER,'00000000-0000-4000-8000-00000000c104',JSON.stringify(q),JSON.stringify(next)]),'P0001');
 assert.equal(Number((await first('select hours from public.bookings where id=$1',[booking.id])).hours),8);
 assert.equal((await first('select count(*)::int n from public.booking_extensions')).n,0);
 assert.equal((await first('select count(*)::int n from public.zero_cost_booking_extensions')).n,0);
});
test('accepted price and cancellation snapshots cannot be rewritten even by a privileged accidental update',async()=>{
 const {booking}=await active();
 await denied(()=>db.query('update public.bookings set accepted_pricing_quote=null where id=$1',[booking.id]),'42501');
 await denied(()=>db.query("update public.bookings set cancellation_policy_version='different' where id=$1",[booking.id]),'42501');
 await denied(()=>db.query('update public.bookings set pricing_quote=null where id=$1',[booking.id]),'42501');
});

test('staff approval publishes the submitted monthly-only tariff without adding an hourly offer',async()=>{
 await db.query('update public.profiles set stripe_onboarding_complete=true,stripe_charges_enabled=true,stripe_payouts_enabled=true,stripe_account_id=$2 where id=$1',[HOST,'acct_synthetic']);
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[HOST]);
 await db.query("update auth.users set raw_app_meta_data='{\"parkshare_host_approver\":true}'::jsonb where id=$1",[OTHER]);
 const call=async(action,id,data={})=>(await first('select public.host_listing_application($1,$2::uuid,$3::uuid,$4::jsonb) result',
  [action,action==='review'?OTHER:HOST,id,JSON.stringify(data)])).result;
 const key='a'.repeat(64),application=await call('start',null,{propertyKey:key,address:'123 Synthetic Street, Toronto ON M5V 2T6',documentType:'tax',mime:'application/pdf',size:50});
 await db.query("insert into storage.objects(bucket_id,name,metadata)values('host-ownership-documents',$1,'{\"size\":50,\"mimetype\":\"application/pdf\"}'::jsonb)",[application.document_path]);
 await call('confirm',application.id);
 const path=HOST+'/00000000-0000-4000-8000-00000000d101.jpg';
 await db.query("insert into storage.objects(bucket_id,name,metadata)values('listing-photos',$1,'{}'::jsonb)",[path]);
 const monthly=createParkingTariff({monthly:250}),photo='https://synthetic.invalid/storage/v1/object/public/listing-photos/'+path;
 const payload={host_id:HOST,title:'Synthetic monthly driveway',address:'123 Synthetic Street, Toronto ON M5V 2T6',price:250,pricing_tariff:monthly,
  description:'Synthetic parking',features:[],spaces:1,photos:[photo],img:photo,spots:[{forRent:true}],
  availability:createAvailabilityPreset('anytime',zone),lat:43.65,lng:-79.38,time_zone:zone};
 await call('submit',application.id,{requestId:'00000000-0000-4000-8000-00000000c105',hash:'b'.repeat(64),propertyKey:key,listing:payload,
  notification:{to:['info@myparkshare.ca'],subject:'Synthetic review',html:'Synthetic test only'}});
 const approved=await call('review',application.id,{decision:'approved'});
 const published=await first('select pricing_tariff,price from public.listings where id=$1',[approved.listing_id]);
 assert.deepEqual(published.pricing_tariff,monthly);assert.equal(Number(published.price),250);assert.equal(published.pricing_tariff.rates.hourly,null);
});
