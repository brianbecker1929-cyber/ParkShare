// Disposable integration only: Auth verification, Storage, Stripe onboarding,
// captured payments and email delivery are simulated. Never uses remote DBs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {uuid_ossp} from '@electric-sql/pglite/contrib/uuid_ossp';
import {loadSnapshot,restoreSnapshot,applyProposals,identifier} from '../scripts/qa-schema-rehearsal.mjs';
import {guestReleaseMigrations} from '../scripts/guest-checkout-release-probe.mjs';
import {createHostOnboardingHandlers} from './helpers/new-host-onboarding.js';
import {createHostApplicationsHandler} from '../api/_host-applications.js';
import {createParkingTariff} from '../src/lib/parkingPricing.js';
import {createAvailabilityPreset,isListingAvailableForWindow} from '../src/lib/listingAvailability.js';
import {listingTariff,quoteListing,sameTariff} from '../src/lib/listingPricing.js';
import {getBookableVehicles} from '../src/lib/driverProfile.js';
import {isRentableSpot,isValidBookingDuration,getSessionWindow} from '../api/_booking-rules.js';
import {resolveLocalBookingWindow} from '../api/_booking-local-time.js';
import * as cancellation from '../src/lib/bookingCancellation.js';
import {checkoutRateLimit} from '../api/_checkout-rate-limit.js';
import {CAD_CHECKOUT_API_VERSION,requireCadCheckout} from '../api/_checkout-currency.js';
import {trustedStripeReturnOrigin} from '../api/_trusted-stripe-origin.js';
import {guestCheckoutEnabled,parseGuestDetails,createGuestActor,verifyGuestToken,resolveBookingRecipient} from '../api/_guest-booking.js';
import {settleInitialBooking} from '../api/_initial-booking-payment.js';
import {sendDriverBookingConfirmation} from '../api/_booking-confirmation-delivery.js';
import {guestBookingEmailLinks} from '../api/_guest-email.js';
import {confirmationEmailHtml} from '../api/_email.js';

const ORIGIN='https://new-host.example.invalid',STORAGE='https://new-host-storage.example.invalid',ZONE='America/Toronto';
const HOST='00000000-0000-4000-8000-00000000f301',DRIVER='00000000-0000-4000-8000-00000000f302';
const STAFF='00000000-0000-4000-8000-00000000f303',PHOTO='00000000-0000-4000-8000-00000000f304',REQUEST='00000000-0000-4000-8000-00000000f305';
const ACCOUNT='acct_test_new_host',TARIFF=createParkingTariff({hourly:12,daily:20,weekly:80,monthly:200});
const VEHICLE={vehicleType:'sedan',vehicleMake:'Toyota',vehicleModel:'Corolla',vehicleColour:'Blue',licensePlate:'DRIVER01'};
const CASES=[{unit:'hourly',hours:1,subtotal:1200},{unit:'daily',hours:24,subtotal:2000},{unit:'weekly',hours:168,subtotal:8000},{unit:'monthly',hours:744,subtotal:20000}];
const name=value=>{assert.match(value,/^[a-z_][a-z0-9_]*$/i);return identifier(value);};
const parameter=value=>value!==null&&typeof value==='object'?JSON.stringify(value):value;

// Actual captured service_role privileges apply to every app query/RPC.
function applicationDb(db){
  async function run(query,args=[]){
    await db.exec('begin;set local role service_role');
    try{const result=await db.query(query,args.map(parameter));await db.exec('commit');return result;}
    catch(error){await db.exec('rollback');throw error;}
  }
  const sqlError=error=>({code:error.code,message:error.message,details:error.detail});
  return {
    from(table){
      assert.ok(['profiles','listings','booking_holds','bookings'].includes(table));
      let columns='*',operation='select',changes;const predicates=[];
      const chain={select(fields='*'){columns=fields;return chain;},eq(key,value){predicates.push({key,value});return chain;},
        is(key,value){assert.equal(value,null);predicates.push({key,isNull:true});return chain;},update(value){operation='update';changes=value;return chain;},
        delete(){operation='delete';return chain;},single:()=>execute(true,false),maybeSingle:()=>execute(true,true),then:(resolve,reject)=>execute(false,false).then(resolve,reject)};
      async function execute(one,optional){
        try{
          const projection=columns==='*'?'*':columns.split(',').map(field=>name(field.trim())).join(','),args=[],bind=value=>{args.push(value);return '$'+args.length;};
          let query=operation==='select'?`select ${projection} from public.${name(table)}`:operation==='delete'?`delete from public.${name(table)}`
            :`update public.${name(table)} set `+Object.entries(changes).map(([key,value])=>name(key)+'='+bind(value)).join(',');
          if(predicates.length)query+=' where '+predicates.map(p=>name(p.key)+(p.isNull?' is null':'='+bind(p.value))).join(' and ');
          if(operation!=='select')query+=' returning '+projection;
          const {rows}=await run(query,args);
          if(one&&rows.length!==1&&!(optional&&rows.length===0))return {data:null,error:{code:'PGRST116'}};
          return {data:one?rows[0]||null:rows,error:null};
        }catch(error){return {data:null,error:sqlError(error)};}
      }
      return chain;
    },
    async rpc(rpc,args={}){
      assert.ok(['host_listing_application','claim_host_application_notifications','finish_host_application_notification','guest_create_participant',
        'guest_resolve_participant','reserve_priced_booking_hold','scheduled_cancellation_policy_version','settle_initial_booking_checkout','public_parking_page'].includes(rpc));
      try{
        const entries=Object.entries(args),call=`public.${name(rpc)}(`+entries.map(([key],i)=>name(key)+' => $'+(i+1)).join(',')+')';
        const query=rpc==='public_parking_page'?'select to_jsonb(result) as data from '+call+' as result':'select '+call+' as data';
        const {rows}=await run(query,entries.map(([,value])=>value));
        return {data:['claim_host_application_notifications','public_parking_page'].includes(rpc)?rows.map(row=>row.data):rows[0]?.data,error:null};
      }catch(error){return {data:null,error:sqlError(error)};}
    },
  };
}
function response(){return {code:200,headers:{},headersSent:false,setHeader(key,value){this.headers[key]=value;},getHeader(key){return this.headers[key];},
  status(code){this.code=code;return this;},json(body){this.body=body;this.headersSent=true;return this;}};}
const origin=req=>trustedStripeReturnOrigin({nodeEnv:'production',appUrl:ORIGIN,requestHost:req.headers.host});
function method(req,res,expected='POST'){if(req.method===expected)return true;res.status(405).json({error:'Method not allowed'});return false;}
async function invoke(handler,{actor,body,method:verb='POST',query={}}={}){
  const res=response();await handler({method:verb,body,query,headers:{host:new URL(ORIGIN).host,origin:ORIGIN,
    ...(actor?{authorization:'Bearer isolated-'+actor}:{})},socket:{remoteAddress:'127.0.0.1'}},res);return res;
}
function providerAdapter(){
  let account,ready=false;const creations=[],links=[],sessions=[],intents=new Map(),charges=new Map(),reads=[];
  const stripe={accounts:{
    async create(input){assert.equal(account,undefined);creations.push(input);account={id:ACCOUNT};return {...account};},
    async retrieve(id){assert.equal(id,ACCOUNT);assert.ok(account);return {id,livemode:false,details_submitted:ready,charges_enabled:ready,payouts_enabled:ready,
      requirements:{currently_due:ready?[]:['individual.verification.document'],past_due:[]}};},
  },accountLinks:{async create(input){assert.equal(input.account,ACCOUNT);links.push(input);return {url:'https://connect.example.invalid/simulated-onboarding'};}},
  checkout:{sessions:{async create(input,options){
    assert.equal(options.stripeAccount,ACCOUNT);assert.equal(options.apiVersion,CAD_CHECKOUT_API_VERSION);
    const n=sessions.length+1,total=input.line_items.reduce((sum,item)=>sum+item.price_data.unit_amount*item.quantity,0);
    const session={id:'cs_test_fresh_host_'+n,url:'https://checkout.example.invalid/simulated-'+n,currency:'cad',livemode:false,
      amount_total:total,adaptive_pricing:{enabled:false},payment_status:'unpaid',metadata:input.metadata};
    sessions.push({session,input,options});return {...session};
  },async expire(){assert.fail('Successful checkout must not require expiration');}}},
  paymentIntents:{async retrieve(id,_params,options){assert.equal(options.stripeAccount,ACCOUNT);reads.push('intent');assert.ok(intents.has(id));return intents.get(id);}},
  charges:{async retrieve(id,_params,options){assert.equal(options.stripeAccount,ACCOUNT);reads.push('charge');assert.ok(charges.has(id));return charges.get(id);}},
  refunds:{async list(input,options){assert.equal(options.stripeAccount,ACCOUNT);assert.ok(charges.has(input.charge));reads.push('refund-history');return {data:[],has_more:false};}}};
  function capture(record){
    const n=sessions.indexOf(record)+1,pi='pi_test_fresh_host_'+n,ch='ch_test_fresh_host_'+n,session={...record.session,payment_status:'paid',payment_intent:pi};
    intents.set(pi,{id:pi,livemode:false,status:'succeeded',currency:'cad',amount_received:session.amount_total,latest_charge:ch,
      application_fee_amount:record.input.payment_intent_data.application_fee_amount});
    charges.set(ch,{id:ch,payment_intent:pi,livemode:false,currency:'cad',amount:session.amount_total,amount_captured:session.amount_total,
      amount_refunded:0,paid:true,captured:true,status:'succeeded',refunded:false,disputed:false});
    return {pi,ch,event:{id:'evt_test_fresh_host_'+n,type:'checkout.session.completed',account:ACCOUNT,livemode:false,data:{object:session}}};
  }
  return {stripe,creations,links,sessions,reads,capture,complete(){ready=true;}};
}
async function checkoutHandler(db,stripe,requireUser){
  const source=(await readFile(new URL('../api/create-checkout-session.js',import.meta.url),'utf8')).replace(/^import .*\n/gm,'')
    .replace('export default async function handler','return async function handler');
  const values={...cancellation,CAD_CHECKOUT_API_VERSION,requireCadCheckout,checkoutRateLimit,getOrigin:origin,jsonMethod:method,stripe,supabaseAdmin:db,
    getSessionWindow,requireUser,guestCheckoutEnabled,parseGuestDetails,createGuestActor,isRentableSpot,isValidBookingDuration,getBookableVehicles,
    isListingAvailableForWindow,resolveLocalBookingWindow,listingTariff,quoteListing,sameTariff,console:{error(){}}};
  return new Function(...Object.keys(values),source)(...Object.values(values));
}

test('fresh local Host connects and publishes a driveway that accepts four tariffs for registered and guest Drivers',async t=>{
  // Node test isolation gives this file its own process. Fixed test settings
  // identify no actual deployment, account, database or provider credential.
  process.env.APP_URL=ORIGIN;process.env.SUPABASE_URL=STORAGE;process.env.VERCEL_PROJECT_ID='prj_isolated_new_host';
  process.env.VERCEL_ENV='preview';process.env.GUEST_CHECKOUT_ENABLED='true';
  process.env.GUEST_BOOKING_SECRET='isolated-new-host-signing-key-at-least-32-bytes';delete process.env.VERCEL;
  const originalFetch=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Network forbidden in fresh Host integration');};
  const db=await PGlite.create({extensions:{btree_gist,uuid_ossp}});
  try{
    await restoreSnapshot(db,await loadSnapshot());await applyProposals(db);
    for(const file of ['20261019182335_multiple_refund_ledger_005188.sql','20261019192851_bounded_public_parking_005220.sql',
      '20261020205407_extension_settlement_005116_005260.sql','20261021210715_initial_booking_refund_history.sql',
      '20261101195507_qa_listing_pause_005445.sql','20261101225651_qa_booking_vehicle_type_005157.sql',
      '20261111033631_cancellation_reason_fee_policy.sql',...guestReleaseMigrations]){
      const sql=await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8');await db.exec(file.startsWith('202611221')?'begin;'+sql+'commit;':sql);
    }
    const first=async(sql,args=[])=>(await db.query(sql,args)).rows[0],admin=applicationDb(db),provider=providerAdapter(),messages=[],files=new Map();
    const send=async(payload,options)=>{messages.push({payload,options});return {id:'simulated_email_'+messages.length};};
    const authenticate=async(req,res)=>{
      const auth=req.headers.authorization,id=typeof auth==='string'&&auth.startsWith('Bearer isolated-')?auth.slice(16):null;
      const user=id&&[HOST,DRIVER,STAFF].includes(id)?await first('select id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data from auth.users where id=$1',[id]):null;
      if(!user){res.status(401).json({error:'Isolated authentication required'});return null;}
      return {...user,app_metadata:user.raw_app_meta_data,user_metadata:user.raw_user_meta_data};
    };
    const connect=createHostOnboardingHandlers({db:admin,stripe:provider.stripe,requireUser:authenticate,getOrigin:origin,appUrl:ORIGIN});
    const checkout=await checkoutHandler(admin,provider.stripe,authenticate);
    admin.storage={from(bucket){return {
      async createSignedUploadUrl(path){return {data:{path,token:'local_upload_adapter_only'},error:null};},
      async download(path){return {data:files.get(bucket+'/'+path)||null,error:null};},
      async createSignedUrl(_path,seconds){assert.ok(seconds===60||seconds===300);return {data:{signedUrl:'https://storage.example.invalid/local-only'},error:null};},
    };}};
    const applications=createHostApplicationsHandler({db:admin,requireUser:authenticate,stripe:provider.stripe,
      buildEmailPayload:input=>({from:'MyParkShare <local@example.invalid>',to:[input.to],subject:input.subject,html:input.html}),
      sendEmailPayload:send,getOrigin:origin,storageUrl:STORAGE});
    let listing,application;
    // Each subsequent stage must use this new Host's actual published row.
    await t.test('Auth INSERT triggers create fresh profiles and same-ID reservation participants before Connect',async()=>{
      for(const [id,email,role,display] of [[HOST,'new-host@example.invalid','host','Fresh Host'],
        [DRIVER,'new-driver@example.invalid','driver','Fresh Driver'],[STAFF,'info@myparkshare.ca','driver','Reviewer']]){
        const metadata={name:display,role,...(id===DRIVER?{vehicle_type:VEHICLE.vehicleType,vehicle_make:VEHICLE.vehicleMake,vehicle_model:VEHICLE.vehicleModel,
          vehicle_colour:VEHICLE.vehicleColour,license_plate:VEHICLE.licensePlate}:{})};
        await db.query('insert into auth.users(id,email,raw_user_meta_data)values($1,$2,$3::jsonb)',[id,email,JSON.stringify(metadata)]);
        const profile=await first('select id,role,stripe_account_id from public.profiles where id=$1',[id]);
        assert.equal(profile.id,id);assert.equal(profile.role,role);assert.equal(profile.stripe_account_id,null);
        assert.deepEqual(await first('select id,kind,registered_profile_id from parkshare_private.booking_participants where id=$1',[id]),
          {id,kind:'registered',registered_profile_id:id});
      }
      // Model the registered Driver's completed email verification locally;
      // Host/reviewer remain unconfirmed for the publication gate assertions.
      await db.query('update auth.users set email_confirmed_at=now() where id=$1',[DRIVER]);
      assert.equal((await first('select count(*)::int n from public.listings')).n,0,'No seeded legacy/approved listing');
      const result=await invoke(connect.onboarding,{actor:HOST});
      assert.equal(result.code,200,JSON.stringify(result.body));assert.equal(provider.creations.length,1);
      assert.equal(provider.creations[0].type,'standard');assert.equal(provider.creations[0].country,'CA');
      assert.equal(provider.creations[0].email,'new-host@example.invalid');assert.equal(provider.creations[0].metadata.parkshare_user_id,HOST);
      assert.equal((await first('select stripe_account_id from public.profiles where id=$1',[HOST])).stripe_account_id,ACCOUNT);
      assert.equal(provider.links[0].return_url,ORIGIN+'/?stripe_onboarding=return');assert.equal(provider.links[0].refresh_url,ORIGIN+'/?stripe_onboarding=refresh');
      const status=await invoke(connect.status,{actor:HOST,method:'GET'});
      assert.equal(status.code,200);assert.equal(status.body.onboardingComplete,false);assert.equal(status.body.chargesEnabled,false);
      assert.equal((await first('select stripe_onboarding_complete from public.profiles where id=$1',[HOST])).stripe_onboarding_complete,false);
    });
    await t.test('private application publishes only after Stripe and Host/reviewer email verification gates pass',async()=>{
      const photoPath=HOST+'/'+PHOTO+'.jpg',photo=STORAGE+'/storage/v1/object/public/listing-photos/'+photoPath;
      const payload={title:'Fresh synthetic Host driveway',address:'123 Synthetic Street, Toronto ON M5V 2T6',price:12,pricing_tariff:TARIFF,
        description:'Local fixture only; not a genuine property or real ownership approval.',features:['Well-lit'],photos:[photo],
        spots:Array.from({length:8},()=>({forRent:true,bounds:null})),availability:createAvailabilityPreset('anytime',ZONE),lat:43.65,lng:-79.38};
      const proof=new Blob(['%PDF-1.4\nSynthetic test only. Not proof of ownership.'],{type:'application/pdf'});
      const start=await invoke(applications,{actor:HOST,body:{action:'start-document',...payload,documentType:'tax',mime:proof.type,size:proof.size}});
      assert.equal(start.code,201,JSON.stringify(start.body));application=start.body.applicationId;
      assert.equal((await first('select count(*)::int n from public.listings')).n,0);
      files.set('host-ownership-documents/'+start.body.path,proof);
      await db.query("insert into storage.objects(bucket_id,name,metadata)values('host-ownership-documents',$1,$2::jsonb)",
        [start.body.path,JSON.stringify({size:proof.size,mimetype:proof.type})]);
      const confirmed=await invoke(applications,{actor:HOST,body:{action:'confirm-document',applicationId:application}});
      assert.equal(confirmed.code,200,JSON.stringify(confirmed.body));assert.equal(confirmed.body.application.document_uploaded,true);
      files.set('listing-photos/'+photoPath,new Blob([new Uint8Array([255,216,255,224])],{type:'image/jpeg'}));
      await db.query("insert into storage.objects(bucket_id,name,metadata)values('listing-photos',$1,'{}'::jsonb)",[photoPath]);
      const submitted=await invoke(applications,{actor:HOST,body:{...payload,action:'submit',applicationId:application,requestId:REQUEST}});
      assert.equal(submitted.code,201,JSON.stringify(submitted.body));assert.equal(submitted.body.application.status,'submitted');
      assert.equal((await first('select count(*)::int n from public.listings')).n,0);
      assert.equal(messages.length,1);assert.deepEqual(messages[0].payload.to,['info@myparkshare.ca']);
      const review={action:'review',id:application,decision:'approved',note:'Synthetic local review; not a real ownership verification.'};
      assert.equal((await invoke(applications,{actor:DRIVER,body:review})).code,403);
      assert.equal((await invoke(applications,{actor:STAFF,body:review})).code,403,'Unconfirmed review inbox must be denied');
      await db.query('update auth.users set email_confirmed_at=now() where id=$1',[STAFF]); // Local simulated email confirmation.
      assert.equal((await invoke(applications,{actor:STAFF,body:review})).code,409,'Incomplete Stripe state must block publication');
      provider.complete();
      const status=await invoke(connect.status,{actor:HOST,method:'GET'});
      assert.equal(status.code,200);assert.equal(status.body.onboardingComplete,true);assert.equal(status.body.chargesEnabled,true);assert.equal(status.body.payoutsEnabled,true);
      assert.equal((await invoke(applications,{actor:STAFF,body:review})).code,409,'Database also requires confirmed Host email');
      assert.equal((await first('select count(*)::int n from public.listings')).n,0);
      await db.query('update auth.users set email_confirmed_at=now() where id=$1',[HOST]); // Local simulated email confirmation.
      const approved=await invoke(applications,{actor:STAFF,body:review});
      assert.equal(approved.code,200,JSON.stringify(approved.body));assert.equal(approved.body.application.status,'approved');
      const repeat=await invoke(applications,{actor:STAFF,body:review});assert.equal(repeat.body.application.listing_id,approved.body.application.listing_id);
      listing=await first('select * from public.listings where id=$1',[approved.body.application.listing_id]);
      assert.equal(listing.host_id,HOST);assert.equal(listing.host_application_id,application);assert.deepEqual(listing.pricing_tariff,TARIFF);
      assert.equal(listing.spaces,8);assert.equal(listing.time_zone,ZONE);assert.equal((await first('select count(*)::int n from public.listings')).n,1);
      const publicPage=await admin.rpc('public_parking_page',{p_before_id:null});
      assert.equal(publicPage.error,null);assert.ok(Array.isArray(publicPage.data)&&publicPage.data.some(row=>Number(row.id)===Number(listing.id)));
    });
    const now=new Date(),year=now.getUTCMonth()===0&&now.getUTCDate()<14?now.getUTCFullYear():now.getUTCFullYear()+1;
    const bookingDate=year+'-01-15',startHour=9;let index=0;
    for(const mode of ['registered','guest'])for(const entry of CASES){
      await t.test(`${mode} ${entry.unit} uses the new driveway and settles one simulated payment`,async()=>{
        assert.ok(listing,'Fresh publication must succeed before any checkout');
        const endHour=startHour+entry.hours,window=resolveLocalBookingWindow({bookingDate,startHour,endHour,timeZone:ZONE});
        const quote=quoteListing(listing,window.start,window.end),policy=cancellation.newScheduledCancellationPolicy(entry.hours);
        assert.equal(quote.subtotalCents,entry.subtotal);assert.equal(quote.breakdown[0].unit,entry.unit);
        if(entry.unit==='monthly'){
          assert.equal(quote.startsAt,year+'-01-15T14:00:00.000Z');assert.equal(quote.endsAt,year+'-02-15T14:00:00.000Z');
          assert.equal(quote.hours,744,'January calendar month must cover31days rather than30');
        }
        const spot=String.fromCharCode(65+index++),guestVehicle={...VEHICLE,licensePlate:'GUEST'+String(index).padStart(2,'0')};
        const body={listingId:Number(listing.id),hours:entry.hours,spotLabel:spot,vehicleId:'primary',bookingDate,startHour,endHour,
          expectedTariff:TARIFF,expectedTotalCents:quote.totalCents,expectedCancellationPolicyVersion:policy,
          ...(mode==='guest'?{guest:{email:'new-host-guest@example.invalid',vehicle:guestVehicle,acceptTerms:true}}:{})};
        const before=provider.sessions.length,result=await invoke(checkout,{actor:mode==='registered'?DRIVER:undefined,body});
        assert.equal(result.code,200,JSON.stringify(result.body));assert.equal(provider.sessions.length,before+1);
        const record=provider.sessions.at(-1),metadata=record.input.metadata;
        const hold=await first('select * from public.booking_holds where stripe_checkout_session_id=$1',[record.session.id]);
        assert.equal(Number(hold.listing_id),Number(listing.id));assert.equal(hold.expected_connected_account_id,ACCOUNT);
        assert.deepEqual(hold.pricing_quote,quote);assert.equal(metadata.host_id,HOST);assert.equal(metadata.connected_account_id,ACCOUNT);
        assert.deepEqual(record.input.line_items.map(item=>item.price_data.unit_amount),[entry.subtotal,entry.subtotal*15/100]);
        assert.equal(record.input.payment_intent_data.application_fee_amount,quote.serviceFeeCents);assert.equal(metadata.cancellation_policy_version,policy);
        const principal=mode==='registered'?DRIVER:verifyGuestToken(String(result.headers['Set-Cookie']).split(';')[0].split('=')[1]).sub;
        assert.equal(hold.renter_id,principal);assert.equal(metadata.renter_id,principal);
        assert.equal(metadata.license_plate,mode==='registered'?VEHICLE.licensePlate:guestVehicle.licensePlate);
        assert.equal(record.input.customer_email,mode==='registered'?'new-driver@example.invalid':'new-host-guest@example.invalid');
        assert.equal(record.input.success_url,mode==='registered'?ORIGIN+'/?booking_success=1&session_id={CHECKOUT_SESSION_ID}':ORIGIN+'/guest-booking?checkout=returned&guest_checkout='+hold.id);
        if(mode==='guest'){
          assert.notEqual(principal,HOST);assert.notEqual(principal,DRIVER);
          assert.equal((await first('select count(*)::int n from auth.users where id=$1',[principal])).n,0);
          assert.equal((await first('select count(*)::int n from public.profiles where id=$1',[principal])).n,0);
          assert.equal(typeof metadata.guest_terms_version,'string');assert.equal(typeof metadata.guest_terms_accepted_at,'string');
          assert.doesNotMatch(JSON.stringify(metadata),/#access=|accessToken|__Host-/);
        }else assert.equal(result.headers['Set-Cookie'],undefined);
        const payment=provider.capture(record),row={listing_id:Number(listing.id),renter_id:principal,hours:entry.hours,total:quote.totalCents/100,
          subtotal:quote.subtotalCents/100,service_fee:quote.serviceFeeCents/100,status:'confirmed',stripe_checkout_session_id:record.session.id,
          stripe_payment_intent_id:payment.pi,stripe_charge_id:payment.ch,stripe_connected_account_id:ACCOUNT,spot_label:spot,booking_date:bookingDate,
          scheduled_starts_at:quote.startsAt,property_time_zone:ZONE,start_hour:startHour,end_hour:endHour,vehicle_profile_id:metadata.vehicle_id,
          vehicle_type:metadata.vehicle_type,vehicle_make:metadata.vehicle_make,vehicle_model:metadata.vehicle_model,vehicle_colour:metadata.vehicle_colour,
          license_plate:metadata.license_plate,pricing_quote:quote,paid_at:new Date().toISOString()};
        // Real settlement orchestrator verifies simulated account-scoped
        // captured money, then invokes the real atomic SQL settlement RPC.
        // This does not exercise the external webhook signature/HTTP layer.
        const settle=()=>settleInitialBooking({event:payment.event,hold,row,stripe:provider.stripe,db:admin,
          reconcile:()=>assert.fail('Unreversed synthetic payment must not start reconciliation')});
        const settled=await settle();assert.equal(settled.applied,true);assert.equal(settled.refund_required,false);
        const saved=settled.booking;assert.equal(saved.status,'confirmed');assert.equal(saved.application_state,'applied');assert.equal(saved.renter_id,principal);
        assert.deepEqual(saved.accepted_pricing_quote,quote);assert.deepEqual(saved.pricing_quote,quote);assert.equal(saved.cancellation_policy_version,policy);
        assert.equal(Number(saved.total),quote.totalCents/100);assert.equal(saved.stripe_connected_account_id,ACCOUNT);assert.equal(saved.license_plate,metadata.license_plate);
        assert.equal((await settle()).applied,false);assert.equal((await first('select count(*)::int n from public.bookings where stripe_checkout_session_id=$1',[record.session.id])).n,1);
        assert.equal((await first('select count(*)::int n from public.booking_holds where id=$1',[hold.id])).n,0);
        const recipient=await resolveBookingRecipient(admin,principal),links=guestBookingEmailLinks(recipient);
        const amount='$'+(quote.totalCents/100).toFixed(2)+' CAD';
        const payload={to:recipient.email,subject:'Local new Host receipt',html:confirmationEmailHtml({...links,bookingId:saved.id,
          amountCharged:amount,pricingQuote:saved.accepted_pricing_quote,pricingTotalCents:quote.totalCents,
          cancellationPolicyVersion:saved.cancellation_policy_version,bookingScheduled:true,spotLabel:spot,
          vehicleSummary:[saved.vehicle_make,saved.vehicle_model,saved.vehicle_colour].join(' · '),vehiclePlate:saved.license_plate})};
        assert.ok(payload.html.includes(amount));assert.ok(payload.html.includes(saved.license_plate));
        assert.equal(await sendDriverBookingConfirmation(admin,saved,payload,{send}),'sent');
        const mailCount=messages.length;
        assert.equal(await sendDriverBookingConfirmation(admin,saved,payload,{send}),'already_sent');assert.equal(messages.length,mailCount);
        assert.equal(messages.at(-1).payload.to,record.input.customer_email);
        if(mode==='guest'){
          assert.equal(Number(recipient.bookingId),Number(saved.id));assert.ok(payload.html.includes('/guest-booking?guest_booking='+saved.id+'#access='));
          const token=new URL(links.manageReservationUrl).hash.slice('#access='.length);
          assert.equal(verifyGuestToken(token,{purpose:'manage'}).sub,principal);
        }else assert.doesNotMatch(payload.html,/#access=/);
      });
    }
    await t.test('later local Host tariff edits cannot reprice the eight accepted reservations',async()=>{
      const columns='id,total,subtotal,service_fee,pricing_quote,accepted_pricing_quote,cancellation_policy_version';
      const before=(await db.query('select '+columns+' from public.bookings order by id')).rows;
      const changed=createParkingTariff({hourly:30,daily:50,weekly:180,monthly:500});
      await db.query('update public.listings set price=30,pricing_tariff=$1::jsonb where id=$2',[JSON.stringify(changed),listing.id]);
      assert.deepEqual((await db.query('select '+columns+' from public.bookings order by id')).rows,before);
      for(const row of before)assert.deepEqual(row.accepted_pricing_quote.tariff,TARIFF);
      const current=await first('select * from public.listings where id=$1',[listing.id]);
      const saved=before[0].accepted_pricing_quote;
      assert.equal(quoteListing(current,saved.startsAt,saved.endsAt).subtotalCents,3000);
    });
    await t.test('final disposable rows preserve one new Host/listing, eight bookings and zero guest Auth accounts',async()=>{
      const counts=await first(`select (select count(*)::int from auth.users) auth,(select count(*)::int from public.profiles) profiles,
        (select count(*)::int from parkshare_private.booking_participants where kind='registered') registered,
        (select count(*)::int from parkshare_private.booking_participants where kind='guest') guests,
        (select count(*)::int from public.listings) listings,(select count(*)::int from public.bookings) bookings,(select count(*)::int from public.booking_holds) holds`);
      assert.deepEqual(counts,{auth:3,profiles:3,registered:3,guests:4,listings:1,bookings:8,holds:0});
      assert.equal(provider.creations.length,1);assert.equal(provider.sessions.length,8);assert.equal(provider.reads.length,48);
      assert.equal((await first('select count(distinct stripe_connected_account_id)::int n from public.bookings')).n,1);
      assert.equal(Number((await first('select sum(total) amount from public.bookings')).amount),717.6);assert.equal(messages.length,9);
    });
  }finally{await db.close();globalThis.fetch=originalFetch;}
});
