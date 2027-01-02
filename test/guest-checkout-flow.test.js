import {isPublicListingExcluded} from '../api/_public-inventory.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {parseGuestDetails,GuestBookingError} from '../api/_guest-booking.js';
import * as bookingCancellation from '../src/lib/bookingCancellation.js';
import {listingTariff,quoteListing,sameTariff} from '../src/lib/listingPricing.js';
import {createParkingTariff} from '../src/lib/parkingPricing.js';
import {getBookableVehicles} from '../src/lib/driverProfile.js';
import {isRentableSpot,isValidBookingDuration,getSessionWindow} from '../api/_booking-rules.js';
import {isListingAvailableForWindow} from '../src/lib/listingAvailability.js';
import {resolveLocalBookingWindow} from '../api/_booking-local-time.js';
import {checkoutRateLimit} from '../api/_checkout-rate-limit.js';
import {CAD_CHECKOUT_API_VERSION,requireCadCheckout} from '../api/_checkout-currency.js';
import * as legalAcceptanceHelpers from '../api/_legal-acceptance.js';
import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';

const GUEST='00000000-0000-4000-8000-00000000b201';
const DRIVER='00000000-0000-4000-8000-00000000b202';
const HOST='00000000-0000-4000-8000-00000000b203';
const ORIGIN='https://guest-checkout.invalid';
const vehicle={vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'GUEST 12'};
const details=()=>({email:'Guest@Example.Invalid',vehicle:{...vehicle},acceptTerms:true});
const source=(await readFile(new URL('../api/create-checkout-session.js',import.meta.url),'utf8'))
  .replace(/^import .*\n/gm,'').replace('export default async function handler','return async function handler');

function fixture({enabled=true,paused=false,ready=true,authValid=true,actorFailure=null,holdFailure=null,saveFailure=false,missingHost=false,excluded=false,inventoryError=false,hostEmail='host@example.invalid',tariff=null,legalQa=false,legalFinal=false,legalSupplierAddress=null,consumerName='Synthetic Consumer',legalReady=true,legalSaveFailure=false}={}){
  const calls=[],holds=[],sessions=[],saved=[],deleted=[],selections=[];
  const legalOn=legalQa||legalFinal,activeRelease=legalFinal?LEGAL_PUBLISHED_RELEASE:LEGAL_DRAFT_RELEASE;
  const listing={id:7,host_id:HOST,title:'Synthetic driveway',address:'Synthetic location',price:5,spaces:2,
    spots:[{forRent:true},{forRent:true}],availability:null,time_zone:'America/Toronto',is_paused:paused,
    ...(tariff?{pricing_tariff:tariff}:{})};
  const profile={stripe_account_id:missingHost?null:'acct_synthetic',email:hostEmail};
  const user={id:DRIVER,email:'registered@example.invalid',user_metadata:{vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'DRIVER 12'}};
  const actor={id:GUEST,email:'guest@example.invalid',name:'Guest driver',isGuest:true,guest:true,user_metadata:{vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'GUEST 12'}};
  const qaEnv={LEGAL_POLICY_QA_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',STRIPE_SECRET_KEY:'sk_test_synthetic'};
  if(legalFinal)qaEnv.LEGAL_POLICY_RELEASE_ID=activeRelease.id;
  if(legalSupplierAddress)Object.assign(qaEnv,{LEGAL_SUPPLIER_ADDRESS:legalSupplierAddress,VITE_LEGAL_SUPPLIER_ADDRESS:legalSupplierAddress});
  const legalReceipt={id:'00000000-0000-4000-8000-00000000b205',subjectId:DRIVER,subjectKind:'registered',role:'driver',context:'driver_checkout',releaseId:activeRelease.id,bundleSha256:activeRelease.bundleSha256,acceptedAt:'2027-01-01T23:00:00+00:00'};
  if(legalOn)Object.assign(actor,{termsVersion:activeRelease.id,termsAcceptedAt:legalReceipt.acceptedAt,legalAcceptance:{...legalReceipt,subjectId:GUEST,subjectKind:'guest',context:'guest_checkout'}});
  const db={from(table){
    let selected;
    const q={select(fields){selected=fields;selections.push({table,fields});return q;},eq(){return q;},is(){return q;},
      update(value){saved.push({table,value});return q;},delete(){deleted.push(table);return q;},
      single:async()=>({data:table==='listings'?listing:profile,error:null}),
      maybeSingle:async()=>table==='profiles'&&['role','role,name'].includes(selected)?{data:{role:'driver',name:consumerName},error:null}:({data:saveFailure?null:{id:'00000000-0000-4000-8000-00000000b204'},error:saveFailure?{code:'synthetic_failure'}:null}),
      then(resolve){resolve({data:null,error:null});}};
    return q;
  },rpc:async(name,args)=>{
    calls.push(name);
    if(name==='excluded_public_listing_ids')return inventoryError?{error:{code:'synthetic_failure'}}:{data:excluded?[{listing_id:7}]:[],error:null};
    if(name==='scheduled_cancellation_policy_version')return {data:bookingCancellation.LONG_STAY_CANCELLATION_POLICY,error:null};
    if(['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready'].includes(name))return {data:legalReady,error:null};
    if(name==='record_legal_policy_acceptance')return legalSaveFailure?{error:{code:'synthetic_failure'}}:{data:legalReceipt,error:null};
    assert.equal(name,'reserve_priced_booking_hold');holds.push(args);
    return holdFailure?{error:holdFailure}:{data:'00000000-0000-4000-8000-00000000b204',error:null};
  }};
  const values={isPublicListingExcluded,...bookingCancellation,...legalAcceptanceHelpers,
    legalPolicyConfiguration:()=>legalOn?{mode:'qa',release:activeRelease,supplierAddress:legalSupplierAddress}:null,
    acceptRegisteredLegal:args=>legalAcceptanceHelpers.acceptRegisteredLegal({...args,env:qaEnv}),listingTariff,quoteListing,sameTariff,getBookableVehicles,isRentableSpot,isValidBookingDuration,
    getSessionWindow,isListingAvailableForWindow,resolveLocalBookingWindow,checkoutRateLimit,CAD_CHECKOUT_API_VERSION,requireCadCheckout,
    jsonMethod:(req,res)=>{if(req.method==='POST')return true;res.status(405).json({error:'Method not allowed'});return false;},
    getOrigin:()=>ORIGIN,supabaseAdmin:db,guestCheckoutEnabled:()=>enabled,parseGuestDetails:input=>parseGuestDetails(input,{env:legalOn?qaEnv:{}}),
    requireUser:async(req,res)=>{calls.push('authenticate');if(authValid)return user;res.status(401).json({error:'Invalid session'});return null;},
    createGuestActor:async(_req,res,{details:input})=>{calls.push('create-guest');assert.equal(input.email,'guest@example.invalid');assert.equal(input.acceptTerms,true);
      if(actorFailure)throw actorFailure;res.setHeader('Set-Cookie','__Host-synthetic=access; HttpOnly; Secure; SameSite=Lax; Path=/');return actor;},
    stripe:{accounts:{retrieve:async(id)=>{calls.push('verify-host');assert.equal(id,'acct_synthetic');return{details_submitted:ready,charges_enabled:ready,payouts_enabled:ready};}},
      checkout:{sessions:{create:async(params,options)=>{calls.push('stripe-checkout');sessions.push({params,options});
        return{id:'cs_test_synthetic',url:'https://checkout.stripe.com/synthetic',currency:'cad',amount_total:params.line_items.reduce((sum,item)=>sum+item.price_data.unit_amount*item.quantity,0),adaptive_pricing:{enabled:false}};},
        expire:async()=>{calls.push('expire-checkout');return{};}}}},console:{error(){}}};
  const handler=new Function(...Object.keys(values),source)(...Object.values(values));
  async function call({body={},headers={},method='POST'}={}){
    const res={code:200,headers:{},status(code){this.code=code;return this;},setHeader(key,value){this.headers[key]=value;},json(body){this.body=body;this.headersSent=true;return this;}};
    await handler({method,headers:{host:'guest-checkout.invalid',origin:ORIGIN,...headers},socket:{remoteAddress:'127.0.0.1'},
      body:{listingId:7,hours:2,spotLabel:'B',vehicleId:'primary',...body}},res);return res;
  }
  return {call,calls,holds,sessions,saved,deleted,selections,user,actor,listing};
}

test('guest payment uses server-created reservation identity and the existing CAD price/fee/connected account',async()=>{
  const f=fixture(),r=await f.call({body:{guest:{...details(),renter_id:DRIVER,host_id:GUEST},renter_id:DRIVER,total:0.01}});
  assert.equal(r.code,200);assert.equal(r.body.url,'https://checkout.stripe.com/synthetic');
  assert.equal(f.calls.includes('authenticate'),false,'new guest requires no registered session');
  assert.ok(f.calls.indexOf('verify-host')<f.calls.indexOf('create-guest'));
  assert.ok(f.calls.indexOf('create-guest')<f.calls.indexOf('reserve_priced_booking_hold'));
  assert.equal(f.holds[0].p_renter_id,GUEST);assert.equal(f.holds[0].p_spot_label,'B');
  const {params,options}=f.sessions[0];
  assert.equal(params.customer_email,'guest@example.invalid');assert.equal(options.stripeAccount,'acct_synthetic');
  assert.deepEqual(params.line_items.map(item=>item.price_data.unit_amount),[1000,150]);
  assert.equal(params.payment_intent_data.application_fee_amount,150);assert.equal(params.metadata.renter_id,GUEST);
  assert.equal(params.metadata.license_plate,'GUEST 12');assert.equal(params.metadata.total_cents,'1150');
  assert.equal(params.success_url,ORIGIN+'/guest-booking?checkout=returned&guest_checkout=00000000-0000-4000-8000-00000000b204');
  assert.ok(!params.success_url.includes('session_id'),'return URL does not authorize a reservation');
  assert.ok(r.headers['Set-Cookie']);
  assert.equal(JSON.stringify(r.body).includes(GUEST),false,'public checkout response exposes no principal or cookie');
});

for(const {unit,hours,rate,subtotalCents,policy} of [
 {unit:'daily',hours:24,rate:20,subtotalCents:2000,policy:bookingCancellation.SHORT_STAY_CANCELLATION_POLICY},
 {unit:'weekly',hours:168,rate:90,subtotalCents:9000,policy:bookingCancellation.LONG_STAY_CANCELLATION_POLICY},
 {unit:'monthly',hours:744,rate:250,subtotalCents:25000,policy:bookingCancellation.LONG_STAY_CANCELLATION_POLICY},
])test(`scheduled guest ${unit} checkout preserves the accepted tariff, fee, identity and cancellation terms`,async()=>{
 const tariff=createParkingTariff({[unit]:rate}),f=fixture({tariff});
 const bookingDate=`${new Date().getUTCFullYear()+1}-01-15`,startHour=12,endHour=startHour+hours;
 const window=resolveLocalBookingWindow({bookingDate,startHour,endHour,timeZone:'America/Toronto'});
 const expectedQuote=quoteListing(f.listing,window.start,window.end);
 assert.equal(tariff.rates.hourly,null,'Disabled hourly pricing must not be reconstructed from the legacy display rate');
 assert.equal(expectedQuote.subtotalCents,subtotalCents);assert.equal(expectedQuote.breakdown[0].unit,unit);
 const r=await f.call({body:{guest:details(),bookingDate,startHour,endHour,hours,expectedTariff:tariff,
  expectedTotalCents:expectedQuote.totalCents,expectedCancellationPolicyVersion:policy,renter_id:DRIVER,total:0.01}});
 assert.equal(r.code,200);assert.equal(f.calls.includes('authenticate'),false);assert.equal(f.holds.length,1);assert.equal(f.sessions.length,1);
 const hold=f.holds[0],{params,options}=f.sessions[0],saved=f.saved.find(row=>row.table==='booking_holds').value;
 assert.equal(hold.p_renter_id,GUEST);assert.equal(hold.p_spot_label,'B');assert.equal(hold.p_starts_at,window.start.toISOString());assert.equal(hold.p_ends_at,window.end.toISOString());
 assert.deepEqual(hold.p_quote,expectedQuote);assert.deepEqual(saved.pricing_quote,expectedQuote);
 const feeCents=subtotalCents*15/100;
 assert.equal(saved.expected_total_cents,subtotalCents+feeCents);assert.equal(saved.expected_connected_account_id,'acct_synthetic');
 assert.deepEqual(params.line_items.map(item=>item.price_data.unit_amount),[subtotalCents,feeCents]);
 assert.equal(params.payment_intent_data.application_fee_amount,feeCents);assert.equal(options.stripeAccount,'acct_synthetic');
 assert.equal(params.customer_email,'guest@example.invalid');assert.equal(params.metadata.renter_id,GUEST);assert.equal(params.metadata.license_plate,'GUEST 12');
 assert.equal(params.metadata.total_cents,String(expectedQuote.totalCents));assert.equal(params.metadata.cancellation_policy_version,policy);
 assert.equal(params.metadata.scheduled_starts_at,window.start.toISOString());assert.equal(params.metadata.property_time_zone,'America/Toronto');
 assert.deepEqual(saved.checkout_metadata,params.metadata);assert.match(params.custom_text.submit.message,policy===bookingCancellation.LONG_STAY_CANCELLATION_POLICY?/24 hours/:/one hour/);
 assert.equal(f.calls.includes('scheduled_cancellation_policy_version'),policy===bookingCancellation.LONG_STAY_CANCELLATION_POLICY);
 assert.equal(params.success_url,ORIGIN+'/guest-booking?checkout=returned&guest_checkout=00000000-0000-4000-8000-00000000b204');
 assert.equal(params.cancel_url,ORIGIN+'/guest-booking?checkout=cancelled&guest_checkout=00000000-0000-4000-8000-00000000b204&checkout_hold=00000000-0000-4000-8000-00000000b204');
});

test('guest checkout remains disabled by default until deliberately configured',async()=>{
  const f=fixture({enabled:false}),r=await f.call({body:{guest:details()}});
  assert.equal(r.code,503);assert.equal(r.body.code,'guest_disabled');assert.deepEqual(f.calls,[]);
});

test('excluded listings reject registered and guest checkout before identity, holds or Stripe reads',async()=>{
  for (const registered of [false,true]) {
    const f=fixture({excluded:true});
    const r=await f.call(registered?{headers:{authorization:'Bearer valid'}}:{body:{guest:details()}});
    assert.equal(r.code,404);assert.equal(r.body.code,'listing_unavailable');
    assert.ok(!f.calls.includes('verify-host'));assert.ok(!f.calls.includes('create-guest'));
    assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);assert.deepEqual(f.saved,[]);
  }
});

test('inventory lookup outages fail closed without being reported as missing parking',async()=>{
  const f=fixture({inventoryError:true}),r=await f.call({body:{guest:details()}});
  assert.equal(r.code,503);assert.equal(r.body.code,'public_inventory_unavailable');
  assert.ok(!f.calls.includes('verify-host'));assert.ok(!f.calls.includes('create-guest'));
  assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);
});

test('an exclusion committed after checkout validation rejects the initial hold without creating a Stripe session',async()=>{
  const f=fixture({holdFailure:{code:'P0081'}}),r=await f.call({body:{guest:details()}});
  assert.equal(r.code,409);assert.equal(r.body.code,'listing_unavailable');
  assert.equal(f.sessions.length,0);assert.deepEqual(f.saved,[]);
});

test('an unverified guest email neither identifies the Host nor links the guest to that account',async()=>{
  const f=fixture({hostEmail:'guest@example.invalid'}),r=await f.call({body:{guest:details()}});
  assert.equal(r.code,200,'contact email is not proof of account ownership');
  assert.equal(f.holds[0].p_renter_id,GUEST);
  assert.notEqual(f.holds[0].p_renter_id,HOST);
  assert.ok(f.selections.filter(item=>item.table==='profiles').every(item=>item.fields==='stripe_account_id'),
    'the checkout does not read private Host email for identity comparisons');
});

test('missing terms, malformed email and incomplete vehicle cannot create a participant or payment hold',async()=>{
  for(const guest of [null,[],{...details(),acceptTerms:false},{...details(),email:'not-an-email'},
    {...details(),vehicle:{...vehicle,licensePlate:''}}]){
    const f=fixture(),r=await f.call({body:{guest}});
    assert.equal(r.code,400);assert.deepEqual(f.calls,[]);assert.deepEqual(f.holds,[]);assert.deepEqual(f.sessions,[]);
  }
});

test('an invalid registered Bearer never falls back to guest identity even when guest data is supplied',async()=>{
  for(const authorization of ['Bearer expired','']){
    const f=fixture({authValid:false}),r=await f.call({body:{guest:details()},headers:{authorization}});
    assert.equal(r.code,401);assert.deepEqual(f.calls,['authenticate']);assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);
  }
});

test('paused listings and incomplete Host Stripe setup are denied before creating guest identity',async()=>{
  for(const options of [{paused:true},{ready:false},{missingHost:true}]){
    const f=fixture(options),r=await f.call({body:{guest:details()}});
    assert.equal(r.code,409);assert.ok(!f.calls.includes('create-guest'));assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);
  }
});

test('invalid duration, unavailable spot and stale quote cannot mint guest identities',async()=>{
  for(const body of [{hours:0},{spotLabel:'Z'},{expectedTotalCents:1}]){
    const f=fixture(),r=await f.call({body:{guest:details(),...body}});
    assert.ok([400,409].includes(r.code));assert.ok(!f.calls.includes('create-guest'));assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);
  }
});

test('guest throttling and Origin refusal stop before hold or Stripe creation',async()=>{
  for(const [status,code] of [[429,'guest_checkout_limited'],[403,'guest_origin_invalid']]){
    const f=fixture({actorFailure:new GuestBookingError('Synthetic refusal',status,code)}),r=await f.call({body:{guest:details()}});
    assert.equal(r.code,status);assert.equal(r.body.code,code);assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);
  }
});

test('an occupied spot never creates a Stripe session, and failed hold registration expires the existing session',async()=>{
  const held=fixture({holdFailure:{code:'P0001'}}),refused=await held.call({body:{guest:details()}});
  assert.equal(refused.code,409);assert.equal(held.sessions.length,0);
  const save=fixture({saveFailure:true}),failed=await save.call({body:{guest:details()}});
  assert.equal(failed.code,500);assert.equal(save.sessions.length,1);assert.ok(save.calls.includes('expire-checkout'));assert.ok(save.deleted.includes('booking_holds'));
});

test('registered checkout preserves its authenticated owner, saved vehicle and return route',async()=>{
  const f=fixture(),r=await f.call({headers:{authorization:'Bearer valid'}});
  assert.equal(r.code,200);assert.equal(f.calls.filter(x=>x==='authenticate').length,1);assert.ok(!f.calls.includes('create-guest'));
  assert.equal(f.holds[0].p_renter_id,DRIVER);assert.equal(f.sessions[0].params.customer_email,'registered@example.invalid');
  assert.equal(f.sessions[0].params.metadata.license_plate,'DRIVER 12');
  assert.equal(f.sessions[0].params.success_url,ORIGIN+'/?booking_success=1&session_id={CHECKOUT_SESSION_ID}');
});

test('QA registered checkout saves the exact legal audit before reserving inventory or creating payment',async()=>{
 const f=fixture({legalQa:true}),r=await f.call({headers:{authorization:'Bearer valid'},body:{legalAcceptance:{acceptTerms:true,releaseId:LEGAL_DRAFT_RELEASE.id}}});
 assert.equal(r.code,200);assert.ok(f.calls.indexOf('record_legal_policy_acceptance')<f.calls.indexOf('reserve_priced_booking_hold'));
 assert.ok(f.calls.indexOf('record_legal_policy_acceptance')<f.calls.indexOf('stripe-checkout'));
 const metadata=f.sessions[0].params.metadata,saved=f.saved.find(x=>x.table==='booking_holds').value;
 assert.equal(metadata.legal_release_id,LEGAL_DRAFT_RELEASE.id);assert.equal(metadata.legal_bundle_sha256,LEGAL_DRAFT_RELEASE.bundleSha256);
 assert.equal(metadata.legal_acceptance_id,'00000000-0000-4000-8000-00000000b205');assert.deepEqual(saved.checkout_metadata,metadata);
 assert.deepEqual(f.sessions[0].params.line_items.map(x=>x.price_data.unit_amount),[1000,150]);
});

test('QA missing/stale acknowledgement or unavailable audit storage cannot create a hold or Stripe session',async()=>{
 for(const scenario of [{body:{}},{body:{legalAcceptance:{acceptTerms:true,releaseId:'legacy'}}},
  {options:{legalReady:false},body:{legalAcceptance:{acceptTerms:true,releaseId:LEGAL_DRAFT_RELEASE.id}}},
  {options:{legalSaveFailure:true},body:{legalAcceptance:{acceptTerms:true,releaseId:LEGAL_DRAFT_RELEASE.id}}}]){
  const f=fixture({legalQa:true,...scenario.options}),r=await f.call({headers:{authorization:'Bearer valid'},body:scenario.body});
  assert.ok([400,409,503].includes(r.code));assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);
 }
});

test('QA guest checkout binds its own saved legal audit; legacy checkout keeps its old metadata shape',async()=>{
 const qa=fixture({legalQa:true}),result=await qa.call({body:{guest:{...details(),releaseId:LEGAL_DRAFT_RELEASE.id}}});assert.equal(result.code,200);
 assert.equal(qa.sessions[0].params.metadata.legal_release_id,LEGAL_DRAFT_RELEASE.id);assert.equal(qa.sessions[0].params.metadata.guest_terms_version,LEGAL_DRAFT_RELEASE.id);
 const legacy=fixture();assert.equal((await legacy.call({body:{guest:details()}})).code,200);
 assert.equal(legacy.sessions[0].params.metadata.legal_release_id,undefined);assert.equal(legacy.calls.includes('record_legal_policy_acceptance'),false);
});

test('final checkout takes the archived release and supplier address from trusted deployment configuration',async()=>{
 const address='123 Synthetic Business Road, Toronto ON M5V 2T6';const f=fixture({legalFinal:true,legalSupplierAddress:address});
 const result=await f.call({headers:{authorization:'Bearer valid'},body:{legalAcceptance:{acceptTerms:true,releaseId:LEGAL_PUBLISHED_RELEASE.id},legal_supplier_address:'Forged request address',legal_consumer_name:'Forged request name',name:'Forged request name'}});
 assert.equal(result.code,200);assert.equal(f.sessions[0].params.metadata.legal_supplier_address,address);assert.equal(f.sessions[0].params.metadata.legal_release_id,LEGAL_PUBLISHED_RELEASE.id);
 assert.equal(f.sessions[0].params.metadata.legal_bundle_sha256,LEGAL_PUBLISHED_RELEASE.bundleSha256);assert.deepEqual(f.saved.find(x=>x.table==='booking_holds').value.checkout_metadata,f.sessions[0].params.metadata);
 assert.equal(f.sessions[0].params.metadata.legal_consumer_name,'Synthetic Consumer');
 const noAddress=fixture({legalFinal:true});assert.equal((await noAddress.call({headers:{authorization:'Bearer valid'},body:{legalAcceptance:{acceptTerms:true,releaseId:LEGAL_PUBLISHED_RELEASE.id},legal_supplier_address:'Forged request address'}})).code,200);
 assert.equal(noAddress.sessions[0].params.metadata.legal_supplier_address,undefined);
});

test('final registered checkout rejects an absent stored consumer name before reserving a hold or creating a Stripe session',async()=>{
 const f=fixture({legalFinal:true,consumerName:'  '});const result=await f.call({headers:{authorization:'Bearer valid'},body:{legalAcceptance:{acceptTerms:true,releaseId:LEGAL_PUBLISHED_RELEASE.id},name:'Untrusted request name'}});
 assert.equal(result.code,409);assert.equal(result.body.code,'legal_consumer_name_required');assert.equal(f.holds.length,0);assert.equal(f.sessions.length,0);assert.equal(f.calls.includes('record_legal_policy_acceptance'),false);
});
