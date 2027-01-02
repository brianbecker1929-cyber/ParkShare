import * as bookingCancellation from '../src/lib/bookingCancellation.js';
import * as legalAcceptanceHelpers from '../api/_legal-acceptance.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Stripe from 'stripe';
import {CAD_CHECKOUT_API_VERSION,requireCadCheckout} from '../api/_checkout-currency.js';
import {calculateBookingAmounts,getSessionWindow as realSessionWindow} from '../api/_booking-rules.js';
import {resolveLocalBookingWindow} from '../api/_booking-local-time.js';
import {getBookableVehicles} from '../src/lib/driverProfile.js';
import {validateHourlyRate} from '../src/lib/listingPrice.js';
import {validExtensionHours} from '../api/_extension-safety.js';
import {createParkingTariff,quoteParking} from '../src/lib/parkingPricing.js';
import {listingTariff,quoteListing,sameTariff,quoteBookingExtension,quoteLegacyExtension} from '../src/lib/listingPricing.js';

const sources=await Promise.all(['create-checkout-session','create-extend-session'].map(n=>readFile(n==='create-checkout-session' && process.env.QA_BOOKING_FIELDS_CHECKOUT || new URL('../api/'+n+'.js',import.meta.url),'utf8')));
function fixture(kind,{badSession,providerFailure=false,registrationFailure=false,eventTitle,vehicleMetadata={},vehicleId='primary',rates=null,hours=1,expectedTariff=rates,expectedTotalCents,bookingQuote=null,requestId,addedHours=1,scheduled=false,expectedCancellationPolicyVersion,policySchema=bookingCancellation.LONG_STAY_CANCELLATION_POLICY}={}){
  const events=[],listing={id:7,host_id:'host',title:'Driveway at 123 Private Fixture Lane',address:'123 Private Fixture Lane',price:15,pricing_tariff:rates,spaces:1,spots:[{forRent:true}],availability:null,time_zone:'Europe/Bucharest'};
  const booking={id:42,listing_id:7,renter_id:'driver',hours:2,subtotal:30,status:'confirmed',paid_at:new Date(Date.now()-600000).toISOString(),spot_label:'A'};
  if(bookingQuote)Object.assign(booking,{pricing_quote:bookingQuote,hours:bookingQuote.hours,paid_at:bookingQuote.startsAt});
  const user={id:'driver',email:'qa+location_RO@example.invalid',user_metadata:{vehicle_make:'Honda',vehicle_model:'Civic',vehicle_colour:'Blue',license_plate:'TEST 123',...vehicleMetadata}};
  const db={from(table){let action='read';const chain={select(){return chain;},eq(){return chain;},is(){return chain;},update(value){events.push(['write',table,value]);action='write';return chain;},insert(){action='write';return chain;},delete(){events.push(['delete',table]);return chain;},then(resolve){resolve({data:null,error:null});},single:async()=>({data:table==='listings'?listing:table==='bookings'?booking:table==='events'?{id:9,name:eventTitle,source:'MyParkShare',status:'published',lat:43,lng:-79}:{stripe_account_id:'acct_host'}}),maybeSingle:async()=>{if(table==='zero_cost_booking_extensions')return {data:null};if(action==='write')events.push(['register',table]);return registrationFailure&&action==='write'?{error:Error('registration failed')}:{data:{id:'hold'}};}};return chain;},rpc:async name=>{events.push(['hold',name]);if(name==='scheduled_cancellation_policy_version')return {data:policySchema,error:null};if(name==='apply_zero_cost_booking_extension')return {data:{applied:true,hours:booking.hours+addedHours}};return {data:['create_booking_hold','reserve_priced_booking_hold'].includes(name)?'hold':[{hold_id:'hold',starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+3600000).toISOString()}]};}};
  const stripe={accounts:{retrieve:async()=>({charges_enabled:true,payouts_enabled:true,details_submitted:true})},checkout:{sessions:{create:async(params,options)=>{
    events.push(['create',params,options]);if(providerFailure)throw Error('unsupported parameter');
    return {id:'cs_fixture',url:'https://checkout.stripe.com/test',currency:'cad',amount_total:params.line_items.reduce((sum,line)=>sum+line.price_data.unit_amount*line.quantity,0),adaptive_pricing:{enabled:false},...badSession};
  },expire:async(...args)=>events.push(['expire',...args])}}};
  const values={isPublicListingExcluded:async()=>false,...bookingCancellation,...legalAcceptanceHelpers,sendExtensionReceipt:async(...args)=>events.push(["email",...args]),jsonMethod:(req,res)=>{if(req.method==='POST')return true;res.status(405).json({});return false;},requireUser:async()=>user,stripe,supabaseAdmin:db,getOrigin:()=>'https://parkshare-qa.vercel.app',
    getSessionWindow:b=>scheduled?realSessionWindow(b):({start:new Date(b.paid_at||Date.now()),end:new Date(new Date(b.paid_at||Date.now()).getTime()+b.hours*3600000)}),resolveLocalBookingWindow,
    listingTariff,quoteListing,sameTariff,quoteBookingExtension,quoteLegacyExtension,calculateBookingAmounts,isRentableSpot:()=>true,isValidBookingDuration:()=>true,getBookableVehicles,isListingAvailableForWindow:()=>true,validateHourlyRate,
    resolveLocalBookingStart:()=>new Date(Date.now()+86400000),validExtensionHours,checkAvailability:async()=>({available:true}),checkSpotAvailability:async()=>({available:true}),CAD_CHECKOUT_API_VERSION,requireCadCheckout,
    console:{error(){}}};
  const src=sources[kind==='booking'?0:1].replace(/^import .*\n/gm,'').replace('export default async function handler','return async function handler');
  const handler=new Function(...Object.keys(values),src)(...Object.values(values));
  const run=async()=>{const res={status(n){this.code=n;return this;},json(v){this.body=v;return this;}};
    await handler({method:'POST',body:kind==='booking'?{listingId:7,hours,expectedTariff,expectedTotalCents,expectedCancellationPolicyVersion,...(scheduled?{bookingDate:'2030-01-04',startHour:9,endHour:9+hours}:{}),spotLabel:'A',vehicleId,vehicleType:'pickup',eventId:eventTitle?9:undefined,currency:'ron',adaptive_pricing:{enabled:true}}:{bookingId:42,addedHours,requestId,currency:'ron',adaptive_pricing:{enabled:true}}},res);return res;};
  return{run,events};
}
for(const kind of ['booking','extension']){
  test(`${kind} ignores requested RON, disables conversion and pins only Checkout creation API version`,async()=>{
    const f=fixture(kind),res=await f.run();assert.equal(res.code,200);assert.ok(res.body.url);
    const [,params,options]=f.events.find(e=>e[0]==='create');
    assert.deepEqual(params.adaptive_pricing,{enabled:false});assert.equal(options.apiVersion,'2024-11-20.acacia');assert.equal(options.stripeAccount,'acct_host');
    assert.ok(params.line_items.every(l=>l.price_data.currency==='cad'));
    assert.equal(params.line_items.reduce((n,l)=>n+l.price_data.unit_amount*l.quantity,0),1725);
    assert.equal(params.payment_intent_data.application_fee_amount,225);
  });
  for(const badSession of [{currency:'ron'},{amount_total:6058},{adaptive_pricing:{enabled:true}},{adaptive_pricing:null}])test(`${kind} rejects unconfirmed CAD-only configuration and releases its hold`,async()=>{
    const f=fixture(kind,{badSession}),res=await f.run();assert.equal(res.code,500);assert.equal(res.body.url,undefined);
    assert.ok(f.events.some(e=>e[0]==='expire'));assert.ok(f.events.some(e=>e[0]==='delete'&&e[1]==='booking_holds'));
    assert.equal(f.events.some(e=>e[0]==='register'),false);
  });
  test(`${kind} provider failure never returns a URL and registration failure expires checkout`,async()=>{
    for(const opts of [{providerFailure:true},{registrationFailure:true}]){const f=fixture(kind,opts),res=await f.run();assert.equal(res.code,500);assert.equal(res.body.url,undefined);assert.ok(f.events.some(e=>e[0]==='delete'&&e[1]==='booking_holds'));if(opts.registrationFailure)assert.ok(f.events.some(e=>e[0]==='expire'));}
  });
}
test('BUG-005489 initial Checkout uses neutral customer-visible copy even when the title contains the street address',async()=>{
  const f=fixture('booking');assert.equal((await f.run()).code,200);
  const [,params,options]=f.events.find(e=>e[0]==='create');
  assert.equal(params.line_items[0].price_data.product_data.name,'MyParkShare parking booking');
  assert.equal(params.line_items[0].price_data.product_data.description,'1 hour · Spot A');
  assert.doesNotMatch(JSON.stringify(params.line_items),/123 Private Fixture Lane|Driveway at/);
  assert.equal(options.stripeAccount,'acct_host');assert.equal(params.metadata.listing_id,'7');
  assert.equal(params.line_items.reduce((sum,line)=>sum+line.price_data.unit_amount*line.quantity,0),1725);
});
test('BUG-005489 free-text event names are not copied into the pre-payment order summary',async()=>{
  const eventTitle='Private party at 123 Private Fixture Lane',f=fixture('booking',{eventTitle});
  assert.equal((await f.run()).code,200);
  const [,params]=f.events.find(e=>e[0]==='create');
  assert.doesNotMatch(JSON.stringify(params.line_items),/123 Private Fixture Lane|Private party/);
  assert.equal(params.metadata.event_name,eventTitle,'The server-only event snapshot is retained for paid settlement');
});
test('installed Stripe SDK sends version override, connected account and false boolean on the wire',async()=>{
  let wire;
  const stripe=new Stripe('sk_test_synthetic',{maxNetworkRetries:0,httpClient:{getClientName:()=> 'synthetic',async makeRequest(host,port,path,method,headers,body){wire={path,method,headers,body};return{getRawResponse:()=>({}),getStatusCode:()=>200,getHeaders:()=>({'request-id':'req_fixture'}),toJSON:async()=>({id:'cs_fixture',currency:'cad',amount_total:1725,adaptive_pricing:{enabled:false}})};}}});
  const session=await stripe.checkout.sessions.create({mode:'payment',adaptive_pricing:{enabled:false},line_items:[{price_data:{currency:'cad',unit_amount:1725,product_data:{name:'Synthetic'}},quantity:1}],success_url:'https://example.invalid/success'}, {stripeAccount:'acct_host',apiVersion:CAD_CHECKOUT_API_VERSION});
  requireCadCheckout(session,1725);assert.equal(wire.headers['Stripe-Version'],CAD_CHECKOUT_API_VERSION);assert.equal(wire.headers['Stripe-Account'],'acct_host');
  assert.equal(new URLSearchParams(wire.body).get('adaptive_pricing[enabled]'),'false');
});


for(const [id,type] of [['primary','sedan'],['guest-body','suv'],['primary','']])test(`BUG-005157 actual Checkout snapshots saved ${id}/${type || 'unspecified'} independently of a forged requested body class`,async()=>{
  const f=fixture('booking',{vehicleId:id,vehicleMetadata:{vehicle_type:type,guest_vehicles:[{id:'guest-body',vehicleType:'suv',vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Red',licensePlate:'GUEST 157'}]}});
  assert.equal((await f.run()).code,200);const [,params]=f.events.find(e=>e[0]==='create');
  assert.equal(params.metadata.vehicle_id,id);assert.equal(params.metadata.vehicle_type,type);assert.equal(params.payment_intent_data.metadata.vehicle_type,type);
  const hold=f.events.find(e=>e[0]==='write'&&e[1]==='booking_holds')[2];assert.equal(hold.checkout_metadata.vehicle_type,type);assert.equal(hold.checkout_metadata.vehicle_id,id);
});

test('integrated multi-rate Checkout charges the daily cap and freezes the exact authorized quote',async()=>{
 const rates=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});
 const f=fixture('booking',{rates,hours:8,expectedTotalCents:1725});assert.equal((await f.run()).code,200);
 const [,params]=f.events.find(e=>e[0]==='create');assert.equal(params.payment_intent_data.application_fee_amount,225);
 assert.equal(params.line_items[0].price_data.unit_amount,1500);assert.equal(Object.hasOwn(params,'payment_method_types'),false);
 const registration=f.events.find(e=>e[0]==='write'&&e[1]==='booking_holds')[2];
 assert.equal(registration.pricing_quote.totalCents,1725);assert.equal(registration.pricing_quote.hours,8);
 assert.deepEqual(registration.pricing_quote.tariff,rates);
});
test('a stale displayed tariff or total cannot create a hold or any Stripe Session',async()=>{
 const rates=createParkingTariff({hourly:3,daily:15});
 for(const options of [{expectedTariff:createParkingTariff({hourly:4,daily:15})},{expectedTotalCents:1}]){
  const f=fixture('booking',{rates,hours:8,...options}),r=await f.run();
  assert.equal(r.code,409);assert.equal(r.body.code,'stale_parking_quote');assert.equal(f.events.length,0);
 }
});
test('monthly-only pricing prevents a shorter real checkout before holding inventory',async()=>{
 const f=fixture('booking',{rates:createParkingTariff({monthly:250}),hours:24});
 const r=await f.run();assert.equal(r.code,400);assert.equal(r.body.code,'minimum_stay');assert.equal(f.events.length,0);
});
test('a zero-cost extension calls the atomic reservation and never creates Stripe payment resources',async()=>{
 const startsAt=new Date(Date.now()-600_000),q=quoteParking({tariff:createParkingTariff({hourly:3,daily:15}),startsAt,
  endsAt:new Date(startsAt.getTime()+8*3600_000),timeZone:'Europe/Bucharest'});
 const f=fixture('extension',{bookingQuote:q,requestId:'00000000-0000-4000-8000-00000000c101'}),r=await f.run();
 assert.equal(r.code,200);assert.equal(r.body.extended,true);assert.equal(r.body.free,true);
 assert.equal(f.events.filter(e=>e[0]==='create').length,0);assert.ok(f.events.some(e=>e[1]==='apply_zero_cost_booking_extension'));
 assert.deepEqual(f.events.filter(e=>e[0]==='email'),[['email',42,1,0]],'a newly applied free extension sends a zero-charge receipt');
});

test('a positive extension below the CAD payment minimum asks for more time before reserving or charging',async()=>{
 const startsAt=new Date(Date.now()-600_000),q=quoteParking({tariff:createParkingTariff({hourly:1}),startsAt,
  endsAt:new Date(startsAt.getTime()+1.5*3600_000),timeZone:'Europe/Bucharest'});
 const f=fixture('extension',{bookingQuote:q,addedHours:0.25}),r=await f.run();
 assert.equal(r.code,400);assert.match(r.body.error,/at least \$0.50 CAD/);assert.equal(f.events.length,0);
});

test('scheduled long-stay Checkout requires acceptance of the exact 24-hour terms before any hold or payment',async()=>{
 for(const expectedCancellationPolicyVersion of [undefined,bookingCancellation.SHORT_STAY_CANCELLATION_POLICY,'forged']){
  const f=fixture('booking',{scheduled:true,hours:168,expectedCancellationPolicyVersion});
  const r=await f.run();assert.equal(r.code,409);assert.equal(r.body.code,'stale_cancellation_policy');assert.equal(f.events.length,0);
 }
});
test('new long-stay Checkout refuses payment while its settlement schema is unavailable',async()=>{
 for(const policySchema of [null,true,bookingCancellation.SHORT_STAY_CANCELLATION_POLICY]){
  const f=fixture('booking',{scheduled:true,hours:168,expectedCancellationPolicyVersion:bookingCancellation.LONG_STAY_CANCELLATION_POLICY,policySchema});
  const r=await f.run();assert.equal(r.code,503);assert.equal(r.body.code,'cancellation_policy_unavailable');
  assert.deepEqual(f.events,[['hold','scheduled_cancellation_policy_version']]);
 }
});
test('new long-stay Checkout registers immutable 24-hour terms and shows them on Stripe',async()=>{
 const f=fixture('booking',{scheduled:true,hours:168,expectedCancellationPolicyVersion:bookingCancellation.LONG_STAY_CANCELLATION_POLICY});
 assert.equal((await f.run()).code,200);
 const [,params]=f.events.find(e=>e[0]==='create'),registration=f.events.find(e=>e[0]==='write'&&e[1]==='booking_holds')[2];
 assert.equal(params.metadata.cancellation_policy_version,bookingCancellation.LONG_STAY_CANCELLATION_POLICY);
 assert.equal(registration.checkout_metadata.cancellation_policy_version,params.metadata.cancellation_policy_version);
 assert.match(params.custom_text.submit.message,/24 hours/);assert.match(params.custom_text.submit.message,/including the service fee/);
});
test('short scheduled checkouts keep one-hour terms and Book Now stays on support review',async()=>{
 for(const scheduled of [false,true]){
  const f=fixture('booking',{scheduled,hours:scheduled?167.75:168});assert.equal((await f.run()).code,200);
  const [,params]=f.events.find(e=>e[0]==='create');
  assert.equal(params.metadata.cancellation_policy_version,bookingCancellation.SHORT_STAY_CANCELLATION_POLICY);
  assert.match(params.custom_text.submit.message,scheduled?/one hour/:/Book Now starts immediately/);
  assert.equal(f.events.some(e=>e[1]==='scheduled_cancellation_policy_version'),false);
 }
});
