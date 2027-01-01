import {parkingSearchSelection} from '../src/lib/parkingSearchPricing.js';
import {quoteListing,pricingLineLabel,listingRateSummary} from '../src/lib/listingPricing.js';
import {parkingCalendarMonthEnd} from '../src/lib/parkingPricing.js';
import {departureCalendarDate,endHourForDate,endHourForInstant} from '../src/lib/parkingBookingSelection.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transform} from 'esbuild';
import {bookingReadinessMessage} from '../src/lib/bookingReadiness.js';
import {getListingSpotLayout} from '../src/lib/listingSpotLayout.js';
import {canChooseListingSpot,availabilityRequestKey,listingSpotStatusText,listingAvailabilityMessage} from '../src/lib/spotAvailability.js';
import {formatBookNowTimes} from '../src/lib/bookNowTimes.js';
import {getBookableVehicles} from '../src/lib/driverProfile.js';
import {futureBookingDate,localCalendarDate} from '../src/lib/bookingCalendarDate.js';
import {calculateBookingAmounts} from '../api/_booking-rules.js';
import {validateBookingDuration,MAX_BOOKING_HOURS} from '../src/lib/bookingDuration.js';
import {validateScheduledBooking,invalidScheduledHours} from '../src/lib/scheduledBooking.js';
import {emptyGuestCheckout,validateGuestCheckout,guestVehiclePreview} from '../src/lib/guestCheckout.js';
import {VEHICLE_MAKES,VEHICLE_MODELS,VEHICLE_COLOURS} from '../src/lib/vehicleOptions.js';
import {VEHICLE_TYPES} from '../src/lib/vehicleTypes.js';
import {validId} from '../src/lib/privateListingAccess.js';
import * as bookingCancellation from '../src/lib/bookingCancellation.js';
const source=await readFile(new URL('../src/App.jsx',import.meta.url),'utf8');
const compiledDetail=await transform(source.slice(source.indexOf('function ListingDetail('),source.indexOf('// The email opens the actual booked listing')).replaceAll('import.meta.env.VITE_GOOGLE_MAPS_API_KEY','false'),{loader:'jsx'});
const C={navy:'#0E1B2E',moss:'#42865b',muted:'#666',hazard:'#e2571c',concrete:'#eee'};
function walk(node,out=[]){if(!node||typeof node!=='object')return out;out.push(node);for(const child of React.Children.toArray(node.props?.children))walk(child,out);return out;}
const open=count=>({available:true,hostScheduleOpen:true,spacesTotal:count,spacesFree:count,spotStatus:Object.fromEntries(Array.from({length:count},(_,i)=>[String.fromCharCode(65+i),true]))});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function detailHarness({count=4,flags,fetcher,bookability='ready',clock,searchPeriod,guestEnabled=true,signedIn=false}={}){
 const slots=[],effects=[],requests=[],intervals=new Map();let cursor=0,dirty=false,tree,timerId=0;
 const props={onRequestSignIn:()=>{},initialSpotPickerOpen:false,listing:{id:'db-7',spaces:flags?flags.filter(Boolean).length:count,spots:flags?.map(forRent=>({forRent}))||[],title:'Synthetic layout',price:12,features:[],searchPeriod,timeZone:'America/Toronto'},user:signedIn?{id:'driver',vehicleMake:'Honda',vehicleModel:'Accord',vehicleColour:'Blue',licensePlate:'QA 250'}:null};
 const values={emptyGuestCheckout,validateGuestCheckout,guestVehiclePreview,parkingSearchSelection,listingRateSummary,quoteListing,pricingLineLabel,parkingCalendarMonthEnd,departureCalendarDate,endHourForDate,endHourForInstant,React,C,useListingBookability:()=>({status:bookability,retry:()=>{}}),bookingReadinessMessage,getListingSpotLayout,canChooseListingSpot,availabilityRequestKey,listingAvailabilityMessage,formatBookNowTimes:(zone,hours)=>formatBookNowTimes(zone,hours,clock===undefined?Date.now():clock),getBookableVehicles,futureBookingDate,localCalendarDate,calculateBookingAmounts,validateBookingDuration,validateScheduledBooking,invalidScheduledHours,MAX_BOOKING_HOURS,
  getEventParkingSuggestion:()=>null,isListingImageUrl:()=>false,formatVehicleVisualSummary:()=>'Saved primary vehicle',formatAvailabilitySummary:()=>'Open',formatHour:value=>String(value),money:value=>`$${value.toFixed(2)}`,bookingCheckoutKey:({chosenSpot,date})=>`${chosenSpot}:${date}`,HOUR_OPTIONS:Array.from({length:96},(_,i)=>i/4),END_HOUR_OPTIONS:Array.from({length:191},(_,i)=>(i+1)/4),
  window:{setInterval:fn=>{intervals.set(++timerId,fn);return timerId;},clearInterval:id=>intervals.delete(id),addEventListener(){},removeEventListener(){}},document:{visibilityState:'visible',addEventListener(){},removeEventListener(){}},
  fetch:async(url,options)=>{requests.push({url,options});if(url==='/api/guest-session')return {ok:true,json:async()=>({enabled:guestEnabled})};if(fetcher)return fetcher(url,options);return {ok:true,json:async()=>open(count)};},
  useState:initial=>{const n=cursor++;if(!(n in slots))slots[n]={value:typeof initial==='function'?initial():initial};return [slots[n].value,update=>{const value=typeof update==='function'?update(slots[n].value):update;if(value!==slots[n].value){slots[n].value=value;dirty=true;}}];},
  useRef:initial=>{const n=cursor++;return slots[n]||(slots[n]={current:initial});},
  useMemo:(fn,deps)=>{const n=cursor++,old=slots[n];if(!old||deps.some((value,i)=>value!==old.deps[i]))slots[n]={deps,value:fn()};return slots[n].value;},
  useEffect:(fn,deps)=>{const n=cursor++,old=slots[n];if(!old||deps.some((value,i)=>value!==old.deps[i])){slots[n]={deps,cleanup:old?.cleanup};effects.push(()=>{slots[n].cleanup?.();slots[n].cleanup=fn();});}}};
 for(const name of ['ListingThumb','ListingPhotoGallery','ListingRatesOverview','ListingParkingLayoutOverview','PriceTag','WalkingTimeLabel','Badge','Btn','EventDestinationSummary','SpotMapBoundary','ListingSatelliteView','RidesharePickupCard','Modal','MiniCalendar','SpotPicker','VehicleBadge','ReviewsSection','PaymentModal','BookingVehicleForm','GuestCheckoutFields'])values[name]=function Component(){return null;};
 const Detail=new Function(...Object.keys(values),compiledDetail.code+';return ListingDetail;')(...Object.values(values));
 function render(changes={}){Object.assign(props,changes);let guard=0;do{dirty=false;cursor=0;tree=Detail(props);for(const fn of effects.splice(0))fn();assert.ok(++guard<15,'Effects settle');}while(dirty);return tree;}
 const find=predicate=>{const hit=walk(render()).find(predicate);assert.ok(hit,'Expected live control');return hit;};render();
 return {render,find,requests,values,props,setBookability:value=>{bookability=value;render();},flush:async()=>{await tick();render();},stop:()=>{for(const slot of slots)slot?.cleanup?.();},later:()=>find(node=>node.props?.className==='ps-spot-schedule-later').props.onClick(),choose:index=>find(node=>node.type===values.SpotPicker).props.onChoose(index),pay:()=>find(node=>node.type===values.Btn&&node.props.children==='Reserve & pay →')};
}
const guestDetails=()=>({email:'Guest@Example.Invalid',acceptTerms:true,vehicle:{vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:' guest 12 '}});
const button=(h,text)=>h.find(node=>node.type==='button'&&node.props.children===text);
const guestFields=h=>h.find(node=>node.type===h.values.GuestCheckoutFields);
const chooseGuest=async h=>{await h.flush();button(h,'Continue as guest').props.onClick();h.render();button(h,'Choose spot').props.onClick();h.render();await h.flush();h.choose(1);h.render();};

test('actual guest form renders only contact, vehicle and terms fields with no password or signup profile',async()=>{
 const section=source.slice(source.indexOf('function GuestCheckoutFields('),source.indexOf('async function persistDriverProfile('));
 const compiled=await transform(section,{loader:'jsx'});
 const values={React,useState:React.useState,validateGuestCheckout,VEHICLE_MAKES,VEHICLE_MODELS,VEHICLE_COLOURS,VEHICLE_TYPES};
 const Fields=new Function(...Object.keys(values),compiled.code+';return GuestCheckoutFields;')(...Object.values(values));
 const markup=renderToStaticMarkup(React.createElement(Fields,{value:emptyGuestCheckout(),onChange(){}}));
 assert.match(markup,/No account or password/);assert.match(markup,/type="email"/);assert.match(markup,/type="checkbox"/);
 for(const id of ['guest-checkout-email','guest-checkout-vehicle-make','guest-checkout-vehicle-model','guest-checkout-vehicle-colour','guest-checkout-vehicle-license-plate'])assert.ok(markup.includes('id="'+id+'"'),id);
 assert.doesNotMatch(markup,/type="password"|type="tel"|autoComplete="(?:new-password|current-password)"/);
 assert.match(markup,/href="\/terms"/);assert.match(markup,/href="\/privacy"/);
});

test('signed-out Driver can see guest checkout and checked availability without an auth request',async()=>{
 const h=detailHarness();try{await h.flush();
  const overview=h.find(node=>node.props?.['aria-label']==='Parking listing overview');
  for(const component of [h.values.ListingPhotoGallery,h.values.ListingRatesOverview,h.values.ListingParkingLayoutOverview]){
   assert.equal(walk(overview).find(node=>node.type===component)?.props.listing,h.props.listing);
  }
  assert.equal(walk(h.render()).some(node=>node.type===h.values.Modal),false,'Signed-out Drivers can read the overview before choosing a spot');
  assert.ok(button(h,'Continue as guest'));
  assert.ok(h.requests.some(request=>request.url==='/api/guest-session'));
  assert.ok(h.requests.some(request=>request.url.startsWith('/api/listing-availability')));
  assert.ok(h.requests.every(request=>!request.options?.headers?.Authorization));
  assert.match(renderToStaticMarkup(h.render()),/Pay and park without an account/);
 }finally{h.stop();}
});

test('valid guest details enable the original selected spot and price review without signup',async()=>{
 const h=detailHarness();try{
  await chooseGuest(h);assert.equal(h.pay().props.disabled,true);
  guestFields(h).props.onChange(guestDetails());h.render();
  assert.equal(h.pay().props.disabled,false);
  h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  h.pay().props.onClick();h.render();
  const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.user,null);assert.equal(payment.chosenSpot,1);assert.equal(payment.selectedVehicleId,'guest-checkout');
  assert.equal(payment.guest.email,'guest@example.invalid');assert.equal(payment.guest.acceptTerms,true);
  assert.equal(payment.guest.vehicle.licensePlate,'GUEST 12');assert.equal(payment.pricingQuote.totalCents,1380);
  assert.equal(payment.hours,1);assert.equal(payment.date,undefined);
  assert.equal(h.requests.some(request=>/auth|profile/.test(request.url)),false);
 }finally{h.stop();}
});

test('incomplete guest vehicle or missing terms cannot open a payment dialog',async()=>{
 const h=detailHarness();try{
  await chooseGuest(h);
  for(const value of [{...guestDetails(),acceptTerms:false},{...guestDetails(),email:'bad'},
   {...guestDetails(),vehicle:{...guestDetails().vehicle,licensePlate:''}}]){
   guestFields(h).props.onChange(value);h.render();assert.equal(h.pay().props.disabled,true);
   h.pay().props.onClick();h.render();assert.equal(walk(h.render()).some(node=>node.type===h.values.PaymentModal),false);
  }
 }finally{h.stop();}
});

test('guest duration changes retain the vehicle but require availability for the new interval',async()=>{
 let release;const h=detailHarness({fetcher:async url=>{
  if(new URL(url,'https://fixture.invalid').searchParams.get('hours')==='2')return await new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>open(4)});});
  return {ok:true,json:async()=>open(4)};
 }});try{
  await chooseGuest(h);guestFields(h).props.onChange(guestDetails());h.render();
  h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  button(h,'2 hr').props.onClick();h.render();assert.equal(h.pay().props.disabled,true);
  release();await h.flush();assert.equal(h.pay().props.disabled,false);
  h.pay().props.onClick();const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.hours,2);assert.equal(payment.chosenSpot,1);assert.equal(payment.pricingQuote.totalCents,2760);
  assert.equal(payment.guest.vehicle.licensePlate,'GUEST 12');
 }finally{h.stop();}
});

test('configuration disabled and Host-not-ready states do not offer a payable guest booking',async()=>{
 const disabled=detailHarness({guestEnabled:false});try{await disabled.flush();
  assert.equal(walk(disabled.render()).some(node=>node.props?.children==='Continue as guest'),false);
  assert.equal(disabled.pay().props.disabled,true);
 }finally{disabled.stop();}
 const unready=detailHarness({bookability:'not_ready'});try{
  await unready.flush();button(unready,'Continue as guest').props.onClick();unready.render();
  assert.equal(button(unready,'Choose spot').props.disabled,true);assert.equal(unready.pay().props.disabled,true);
 }finally{unready.stop();}
});

test('signing in while guest details are entered clears guest mode and keeps the selected booking interval',async()=>{
 const h=detailHarness();try{
  await chooseGuest(h);guestFields(h).props.onChange(guestDetails());h.render();
  h.render({user:{id:'driver',vehicleMake:'Toyota',vehicleModel:'RAV4',vehicleColour:'Red',licensePlate:'AUTH 12'}});
  assert.equal(walk(h.render()).some(node=>node.type===h.values.GuestCheckoutFields),false);
  h.pay().props.onClick();const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.guest,null);assert.equal(payment.user.id,'driver');assert.equal(payment.chosenSpot,1);
 }finally{h.stop();}
});

const compiledPayment=await transform(source.slice(source.indexOf('function bookingCheckoutKey('),source.indexOf('// ─── Reviews Section',source.indexOf('function PaymentModal('))),{loader:'jsx'});
const later=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const user=(id='A')=>({id,vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'AUTH 12'});
const session=id=>({data:{session:id?{user:{id},access_token:id+'-synthetic'}:null},error:null});
const response=()=>({ok:true,status:200,json:async()=>({url:'https://checkout.stripe.com/synthetic-only'})});
function nodes(node,predicate,out=[]){if(!node||typeof node!=='object')return out;if(predicate(node))out.push(node);for(const child of React.Children.toArray(node.props?.children))nodes(child,predicate,out);return out;}
function paymentHarness({auth=async()=>session('A'),refresh=async()=>session('A'),post=async()=>response()}={}){
 const slots=[],effects=[],setups=[],writes=[],requests=[],redirects=[],vehicles=[],authReads=[],refreshes=[];let cursor=0,dirty=false,tree,closed=0,successes=0;
 let props={listing:{id:'db-7',title:'Synthetic parking',price:12,spaces:4,address:'Public fixture'},hours:2,chosenSpot:1,date:new Date(2030,9,20),startHour:9,endHour:11,selectedEvent:{id:23},user:user(),selectedVehicleId:'primary'};
 const Modal=()=>null,Btn=()=>null;
 const values={guestVehiclePreview,...bookingCancellation,React,C:{},Modal,Btn,ListingThumb:()=>null,VehicleBadge:()=>null,SpotPicker:()=>null,EventDestinationSummary:()=>null,formatHour:x=>String(x),money:x=>'$'+Number(x).toFixed(2),formatVehicleVisualSummary:()=>'',getBookableVehicles,validId,localCalendarDate,calculateBookingAmounts,console:{error:()=>{}},window:{location:{assign:url=>redirects.push(url)}},supabase:{auth:{getSession:()=>{authReads.push(true);return auth(authReads.length);},refreshSession:()=>{refreshes.push(true);return refresh(refreshes.length);}}},fetch:async(url,options)=>{requests.push({url,options,body:JSON.parse(options.body)});return post(url,options);},useState:initial=>{const n=cursor++;if(!(n in slots))slots[n]={value:typeof initial==='function'?initial():initial};return [slots[n].value,v=>{writes.push(n);const next=typeof v==='function'?v(slots[n].value):v;if(next!==slots[n].value){slots[n].value=next;dirty=true;}}];},useRef:initial=>{const n=cursor++;return slots[n]||(slots[n]={current:initial});},useEffect:(fn,deps)=>{const n=cursor++,old=slots[n];if(!old||deps.some((x,i)=>x!==old.deps[i])){slots[n]={deps,cleanup:old?.cleanup};effects.push(()=>{slots[n].cleanup?.();slots[n].cleanup=fn();setups[n]=fn;});}}};
 values.getListingSpotLayout=getListingSpotLayout;
 const funcs=new Function(...Object.keys(values),compiledPayment.code+';return {PaymentModal,key:typeof bookingCheckoutKey==="function"?bookingCheckoutKey:null};')(...Object.values(values));
 function render(changes={}){props={...props,...changes};let count=0;do{dirty=false;cursor=0;tree=funcs.PaymentModal({...props,onClose:()=>closed++,onSuccess:()=>successes++,onVehicleChange:id=>vehicles.push(id)});for(const fn of effects.splice(0))fn();assert.ok(++count<8);}while(dirty);return tree;}
 const find=predicate=>{const hit=nodes(render(),predicate)[0];assert.ok(hit,'control exists');return hit;};
 const pay=()=>find(n=>n.type===Btn).props.onClick();
 const close=()=>find(n=>n.type===Modal).props.onClose();
 const stop=()=>{for(const slot of slots)slot?.cleanup?.();};
 const replay=()=>{for(const [n,fn] of setups.entries())if(fn){slots[n].cleanup?.();slots[n].cleanup=fn();}render();};
 render();return {render,find,pay,close,stop,replay,requests,redirects,vehicles,writes,authReads,refreshes,key:funcs.key,get props(){return props;},get closed(){return closed;},get successes(){return successes;},get text(){return JSON.stringify(render());}};
}

test('actual guest Review & pay sends one guest checkout with no account session or Bearer token',async()=>{
 const h=paymentHarness();try{
  h.render({user:null,guest:validateGuestCheckout(guestDetails()).guest,selectedVehicleId:'guest-checkout'});
  await h.pay();assert.equal(h.requests.length,1);assert.equal(h.redirects.length,1);
  assert.equal(h.authReads.length,0);assert.equal(h.refreshes.length,0);
  const request=h.requests[0];assert.equal(request.url,'/api/create-checkout-session');
  assert.equal(request.options.credentials,'same-origin');assert.equal(Object.hasOwn(request.options.headers,'Authorization'),false);
  assert.equal(request.body.guest.email,'guest@example.invalid');assert.equal(request.body.guest.acceptTerms,true);
  assert.equal(request.body.guest.vehicle.licensePlate,'GUEST 12');assert.equal(request.body.spotLabel,'B');
  assert.equal(h.successes,0,'Stripe navigation is not payment confirmation');
 }finally{h.stop();}
});

test('double-clicking guest Pay cannot create two pending checkout requests',async()=>{
 const pending=later(),h=paymentHarness({post:()=>pending.promise});try{
  h.render({user:null,guest:validateGuestCheckout(guestDetails()).guest,selectedVehicleId:'guest-checkout'});
  const pay=h.find(node=>node.props?.children==='Pay with Stripe →').props.onClick;
  const first=pay(),second=pay();await tick();assert.equal(h.requests.length,1);
  pending.resolve(response());await Promise.all([first,second]);assert.equal(h.redirects.length,1);
 }finally{h.stop();}
});

test('changing guest contact/vehicle invalidates an old in-flight checkout response',async()=>{
 const pending=later(),h=paymentHarness({post:()=>pending.promise});try{
  const first=validateGuestCheckout(guestDetails()).guest;
  h.render({user:null,guest:first,selectedVehicleId:'guest-checkout'});const work=h.pay();await tick();
  h.render({guest:{...first,email:'different@example.invalid'}});pending.resolve(response());await work;
  assert.equal(h.requests.length,1);assert.equal(h.redirects.length,0);
 }finally{h.stop();}
});
