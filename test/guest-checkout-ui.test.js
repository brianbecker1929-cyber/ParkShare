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
function detailHarness({count=4,flags,fetcher,bookability='ready',clock,searchPeriod,guestEnabled=true,guestProbe,signedIn=false,initialSpotPickerOpen=false}={}){
 const slots=[],effects=[],requests=[],scrolls=[],intervals=new Map();let cursor=0,dirty=false,tree,timerId=0;
 const props={onRequestSignIn:()=>{},initialSpotPickerOpen,listing:{id:'db-7',spaces:flags?flags.filter(Boolean).length:count,spots:flags?.map(forRent=>({forRent}))||[],title:'Synthetic layout',price:12,features:[],searchPeriod,timeZone:'America/Toronto'},user:signedIn?{id:'driver',vehicleMake:'Honda',vehicleModel:'Accord',vehicleColour:'Blue',licensePlate:'QA 250'}:null};
 const values={emptyGuestCheckout,validateGuestCheckout,guestVehiclePreview,parkingSearchSelection,listingRateSummary,quoteListing,pricingLineLabel,parkingCalendarMonthEnd,departureCalendarDate,endHourForDate,endHourForInstant,React,C,useListingBookability:()=>({status:bookability,retry:()=>{}}),bookingReadinessMessage,getListingSpotLayout,canChooseListingSpot,availabilityRequestKey,listingAvailabilityMessage,formatBookNowTimes:(zone,hours)=>formatBookNowTimes(zone,hours,clock===undefined?Date.now():clock),getBookableVehicles,futureBookingDate,localCalendarDate,calculateBookingAmounts,validateBookingDuration,validateScheduledBooking,invalidScheduledHours,MAX_BOOKING_HOURS,
  getEventParkingSuggestion:()=>null,isListingImageUrl:()=>false,formatVehicleVisualSummary:()=>'Saved primary vehicle',formatAvailabilitySummary:()=>'Open',formatHour:value=>String(value),money:value=>`$${value.toFixed(2)}`,bookingCheckoutKey:({chosenSpot,date})=>`${chosenSpot}:${date}`,HOUR_OPTIONS:Array.from({length:96},(_,i)=>i/4),END_HOUR_OPTIONS:Array.from({length:191},(_,i)=>(i+1)/4),
  window:{scrollTo:options=>scrolls.push(options),setInterval:fn=>{intervals.set(++timerId,fn);return timerId;},clearInterval:id=>intervals.delete(id),addEventListener(){},removeEventListener(){}},document:{visibilityState:'visible',addEventListener(){},removeEventListener(){}},
  fetch:async(url,options)=>{requests.push({url,options});if(url==='/api/guest-session')return guestProbe?guestProbe(url,options):{ok:true,json:async()=>({enabled:guestEnabled})};if(fetcher)return fetcher(url,options);return {ok:true,json:async()=>open(count)};},
  useState:initial=>{const n=cursor++;if(!(n in slots))slots[n]={value:typeof initial==='function'?initial():initial};return [slots[n].value,update=>{const value=typeof update==='function'?update(slots[n].value):update;if(value!==slots[n].value){slots[n].value=value;dirty=true;}}];},
  useRef:initial=>{const n=cursor++;return slots[n]||(slots[n]={current:initial});},
  useMemo:(fn,deps)=>{const n=cursor++,old=slots[n];if(!old||deps.some((value,i)=>value!==old.deps[i]))slots[n]={deps,value:fn()};return slots[n].value;},
  useEffect:(fn,deps)=>{const n=cursor++,old=slots[n];if(!old||deps.some((value,i)=>value!==old.deps[i])){slots[n]={deps,cleanup:old?.cleanup};effects.push(()=>{slots[n].cleanup?.();slots[n].cleanup=fn();});}}};
 for(const name of ['ListingThumb','ListingPhotoGallery','ListingRatesOverview','ListingParkingLayoutOverview','PriceTag','WalkingTimeLabel','Badge','Btn','EventDestinationSummary','SpotMapBoundary','ListingSatelliteView','RidesharePickupCard','Modal','MiniCalendar','SpotPicker','VehicleBadge','ReviewsSection','PaymentModal','BookingVehicleForm','GuestCheckoutFields'])values[name]=function Component(){return null;};
 const Detail=new Function(...Object.keys(values),compiledDetail.code+';return ListingDetail;')(...Object.values(values));
 function render(changes={}){Object.assign(props,changes);let guard=0;do{dirty=false;cursor=0;tree=Detail(props);for(const fn of effects.splice(0))fn();assert.ok(++guard<15,'Effects settle');}while(dirty);return tree;}
 const find=predicate=>{const hit=walk(render()).find(predicate);assert.ok(hit,'Expected live control');return hit;};render();
 return {render,find,requests,scrolls,values,props,setBookability:value=>{bookability=value;render();},flush:async()=>{await tick();render();},stop:()=>{for(const slot of slots)slot?.cleanup?.();},later:()=>find(node=>node.props?.className==='ps-spot-schedule-later').props.onClick(),choose:index=>find(node=>node.type===values.SpotPicker).props.onChoose(index),pay:()=>find(node=>node.type===values.Btn&&node.props.children==='Reserve & pay →')};
}
const guestDetails=()=>({email:'Guest@Example.Invalid',acceptTerms:true,vehicle:{vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:' guest 12 '}});
const button=(h,text)=>h.find(node=>node.type==='button'&&node.props.children===text);
const guestFields=h=>h.find(node=>node.type===h.values.GuestCheckoutFields);
const enterGuest=async h=>{await h.flush();button(h,'Continue as guest').props.onClick();h.render();};
const completeGuest=(h,value=guestDetails())=>{guestFields(h).props.onChange(value);h.render();button(h,'Continue to parking time').props.onClick();h.render();};
const chooseGuest=async h=>{await enterGuest(h);completeGuest(h);button(h,'Choose spot').props.onClick();h.render();await h.flush();h.choose(1);h.render();};
const guestForms=h=>walk(h.render()).filter(node=>node.type===h.values.GuestCheckoutFields);
const hasModal=h=>walk(h.render()).some(node=>node.type===h.values.Modal);
const refFor=node=>Number(React.version.split('.')[0])>=19?node.props.ref:node.ref;
const nodeText=node=>React.Children.toArray(node?.props?.children).map(child=>typeof child==='object'?nodeText(child):String(child)).join('');
const stepHeadings=h=>walk(h.render()).filter(node=>node.type==='h3'&&node.props.className==='ps-booking-step-heading').map(nodeText);
const inlineLayout=h=>h.find(node=>node.type===h.values.ListingParkingLayoutOverview);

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

test('signed-out Driver sees one guest entry before photos and booking before the longer parking details',async()=>{
 const h=detailHarness();try{await h.flush();
  const page=walk(h.render()),position=predicate=>page.findIndex(predicate);
  const entryIndex=position(node=>node.props?.['aria-label']==='Start your booking');
  const overviewIndex=position(node=>node.props?.['aria-label']==='Parking listing overview');
  const bookingIndex=position(node=>node.props?.['aria-label']==='Book this parking space');
  const detailsIndex=position(node=>node.props?.['aria-label']==='Parking space details');
  assert.ok(entryIndex>=0&&entryIndex<overviewIndex,'Guest entry is available before the full listing information');
  assert.ok(position(node=>node.type==='h2'&&node.props.children===h.props.listing.title)<entryIndex);
  assert.ok(overviewIndex<bookingIndex&&bookingIndex<detailsIndex,'Time and spot controls precede long diagrams and location details');
  const overview=page[overviewIndex],details=page[detailsIndex];
  for(const component of [h.values.ListingPhotoGallery,h.values.ListingRatesOverview]){
   assert.equal(walk(overview).find(node=>node.type===component)?.props.listing,h.props.listing);
  }
  const layout=walk(page[bookingIndex]).find(node=>node.type===h.values.ListingParkingLayoutOverview);
  assert.equal(layout?.props.listing,h.props.listing);assert.equal(layout.props.interactive,true);
  assert.equal(walk(details).some(node=>node.type===h.values.ListingParkingLayoutOverview),false,'The lower details never repeat the interactive driveway grid');
  assert.equal(page.filter(node=>node.type===h.values.ListingParkingLayoutOverview).length,1);
  assert.equal(page.filter(node=>node.props?.['aria-label']==='Checkout options').length,1);
  assert.equal(hasModal(h),false,'No initial modal blocks the guest entry or overview');
  assert.equal(guestForms(h).length,0);
  assert.ok(button(h,'Continue as guest'));
  assert.deepEqual(stepHeadings(h).map(heading=>heading.match(/^\d+/)?.[0]),['1','2','3','4']);
  assert.ok(h.requests.some(request=>request.url==='/api/guest-session'));
  assert.ok(h.requests.some(request=>request.url.startsWith('/api/listing-availability')));
  assert.ok(h.requests.every(request=>!request.options?.headers?.Authorization));
  assert.match(renderToStaticMarkup(h.render()),/Pay and park without an account/);
 }finally{h.stop();}
});

test('Continue as guest immediately shows one inline form, then Continue focuses parking time after collapse',async()=>{
 const h=detailHarness();try{await h.flush();
  const guestHeading=h.find(node=>node.type==='h3'&&nodeText(node)==='1. Choose how to book');
  const timeHeading=h.find(node=>node.type==='h3'&&nodeText(node)==='2. Parking time');
  const focused=[];
  h.values.window.scrollY=200;
  h.values.document.querySelector=()=>({getBoundingClientRect:()=>({bottom:84})});
  refFor(guestHeading).current={getBoundingClientRect:()=>({top:140}),focus:options=>focused.push({target:'guest',options})};
  refFor(timeHeading).current={getBoundingClientRect:()=>({top:360}),focus:options=>focused.push({target:'time',options})};
  button(h,'Continue as guest').props.onClick();
  assert.equal(focused.length,0,'Focus waits for the updated form to render');h.render();
  assert.deepEqual(focused,[{target:'guest',options:{preventScroll:true}}]);
  assert.equal(guestForms(h).length,1);assert.equal(hasModal(h),false);
  const entry=h.find(node=>node.props?.['aria-label']==='Start your booking');
  assert.equal(walk(entry).filter(node=>node.type===h.values.GuestCheckoutFields).length,1);
  assert.equal(button(h,'Continue to parking time').props.disabled,true);
  guestFields(h).props.onChange(guestDetails());h.render();
  const next=button(h,'Continue to parking time');assert.equal(next.props.disabled,false);next.props.onClick();
  assert.equal(focused.length,1,'Time navigation waits for the form to collapse');h.render();
  assert.deepEqual(focused.at(-1),{target:'time',options:{preventScroll:true}});
  assert.equal(guestForms(h).length,0);assert.equal(hasModal(h),false);
  assert.match(renderToStaticMarkup(h.render()),/Receipt and booking link: guest@example.invalid/);
  assert.match(renderToStaticMarkup(h.render()),/GUEST 12/);
  assert.deepEqual(h.scrolls.slice(-2),[{top:240,behavior:'smooth'},{top:460,behavior:'smooth'}]);
  assert.equal(h.pay().props.disabled,true,'Completing identity alone cannot reserve an unselected bay');
 }finally{h.stop();}
});

test('valid inline guest details enable the original selected spot and price review without signup or duplicate forms',async()=>{
 const h=detailHarness();try{
  await chooseGuest(h);
  assert.equal(h.pay().props.disabled,false);
  const picker=h.find(node=>node.type===h.values.Modal&&node.props.title.startsWith('Choose your spot'));
  assert.equal(walk(picker).some(node=>node.type===h.values.GuestCheckoutFields),false,'The spot picker never repeats the contact form');
  assert.equal(guestForms(h).length,0);
  assert.equal(walk(h.render()).filter(node=>node.props?.['aria-label']==='Checkout options').length,1);
  h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  assert.equal(hasModal(h),false);
  h.pay().props.onClick();h.render();
  const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.user,null);assert.equal(payment.chosenSpot,1);assert.equal(payment.selectedVehicleId,'guest-checkout');
  assert.equal(payment.guest.email,'guest@example.invalid');assert.equal(payment.guest.acceptTerms,true);
  assert.equal(payment.guest.vehicle.licensePlate,'GUEST 12');assert.equal(payment.pricingQuote.totalCents,1380);
  assert.equal(payment.hours,1);assert.equal(payment.date,undefined);
  assert.equal(h.requests.some(request=>/auth|profile/.test(request.url)),false);
 }finally{h.stop();}
});

test('empty, invalid and unconsented guest details cannot open spot selection or payment',async()=>{
 const h=detailHarness();try{
  await h.flush();
  const choose=button(h,'Choose spot');assert.equal(choose.props.disabled,true);choose.props.onClick();assert.equal(hasModal(h),false);
  await enterGuest(h);
  for(const value of [emptyGuestCheckout(),{...guestDetails(),acceptTerms:false},{...guestDetails(),email:'bad'},
   {...guestDetails(),vehicle:{...guestDetails().vehicle,licensePlate:''}},
   {...guestDetails(),vehicle:{...guestDetails().vehicle,vehicleMake:'Toyota',vehicleModel:'Civic'}}]){
   guestFields(h).props.onChange(value);h.render();
   const next=button(h,'Continue to parking time');assert.equal(next.props.disabled,true);next.props.onClick();h.render();
   assert.equal(guestForms(h).length,1);
   const choose=button(h,'Choose spot');assert.equal(choose.props.disabled,true);choose.props.onClick();h.render();
   assert.equal(h.pay().props.disabled,true);h.pay().props.onClick();h.render();
   assert.equal(hasModal(h),false);assert.equal(walk(h.render()).some(node=>node.type===h.values.PaymentModal),false);
  }
 }finally{h.stop();}
});

test('Edit guest details reopens the same inline form and preserves the selected spot for the updated receipt',async()=>{
 const h=detailHarness();try{
  await chooseGuest(h);h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  button(h,'Edit guest details').props.onClick();h.render();
  assert.equal(guestForms(h).length,1);assert.equal(hasModal(h),false);
  assert.deepEqual(guestFields(h).props.value,guestDetails());
  const changed={...guestDetails(),email:'Updated@Example.Invalid'};
  completeGuest(h,changed);
  assert.equal(guestForms(h).length,0);assert.equal(h.pay().props.disabled,false);
  assert.match(renderToStaticMarkup(h.render()),/updated@example.invalid/);
  assert.doesNotMatch(renderToStaticMarkup(h.render()),/guest@example.invalid/);
  h.pay().props.onClick();
  const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.chosenSpot,1);assert.equal(payment.guest.email,'updated@example.invalid');
  assert.equal(payment.guest.vehicle.licensePlate,'GUEST 12');assert.equal(payment.hours,1);
 }finally{h.stop();}
});

test('invalidating completed guest details blocks the retained bay picker and payment until details are corrected',async()=>{
 const h=detailHarness();try{
  await chooseGuest(h);h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  button(h,'Edit guest details').props.onClick();h.render();
  guestFields(h).props.onChange({...guestDetails(),acceptTerms:false});h.render();
  const change=button(h,'Change');assert.equal(change.props.disabled,true);change.props.onClick();h.render();
  const retained=inlineLayout(h).props.chosen;assert.equal(inlineLayout(h).props.selectionEnabled,false);
  inlineLayout(h).props.onChoose(3);h.render();assert.equal(inlineLayout(h).props.chosen,retained,'Invalidated guest identity cannot change the retained spot through the inline callback');
  assert.equal(hasModal(h),false);assert.equal(h.pay().props.disabled,true);
  h.pay().props.onClick();assert.equal(walk(h.render()).some(node=>node.type===h.values.PaymentModal),false);
  completeGuest(h);assert.equal(h.pay().props.disabled,false);h.pay().props.onClick();
  const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.chosenSpot,1);assert.equal(payment.guest.acceptTerms,true);
 }finally{h.stop();}
});

test('guest duration changes retain the vehicle but require availability for the new interval',async()=>{
 let release;const h=detailHarness({fetcher:async url=>{
  if(new URL(url,'https://fixture.invalid').searchParams.get('hours')==='2')return await new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>open(4)});});
  return {ok:true,json:async()=>open(4)};
 }});try{
  await chooseGuest(h);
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
  assert.equal(guestForms(disabled).length,0);assert.equal(button(disabled,'Choose spot').props.disabled,true);
  button(disabled,'Choose spot').props.onClick();assert.equal(hasModal(disabled),false);
  assert.equal(disabled.pay().props.disabled,true);
 }finally{disabled.stop();}
 const unready=detailHarness({bookability:'not_ready'});try{
  const nodes=walk(unready.render());
  const notice=nodes.findIndex(node=>node.props?.className==='ps-listing-bookability-notice');
  const entry=nodes.findIndex(node=>node.props?.['aria-label']==='Start your booking');
  assert.ok(notice>=0&&notice<entry,'Unbookable Host status is visible before requesting any personal details');
  await enterGuest(unready);completeGuest(unready);
  assert.equal(button(unready,'Choose spot').props.disabled,true);assert.equal(unready.pay().props.disabled,true);
  button(unready,'Choose spot').props.onClick();assert.equal(hasModal(unready),false);
 }finally{unready.stop();}
});

test('full guest driveway cannot reserve a bay despite complete inline details',async()=>{
 const full={...open(4),available:false,spacesFree:0,spotStatus:{A:false,B:false,C:false,D:false}};
 const h=detailHarness({fetcher:async()=>({ok:true,json:async()=>full})});try{
  await enterGuest(h);completeGuest(h);button(h,'Choose spot').props.onClick();h.render();
  assert.ok(h.find(node=>node.type===h.values.SpotPicker));
  for(const index of [0,1,2,3]){h.choose(index);h.render();assert.equal(h.pay().props.disabled,true);}
  h.pay().props.onClick();assert.equal(walk(h.render()).some(node=>node.type===h.values.PaymentModal),false);
  assert.match(renderToStaticMarkup(h.render()),/All spots are taken/);
 }finally{h.stop();}
});

test('guest entry retains the searched date and two-hour interval through spot selection and price review',async()=>{
 const period={arrival:'2030-10-20T09:15',departure:'2030-10-20T11:15'};
 const h=detailHarness({searchPeriod:period});try{
  await chooseGuest(h);h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  h.pay().props.onClick();const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(localCalendarDate(payment.date),'2030-10-20');
  assert.equal(payment.startHour,9.25);assert.equal(payment.endHour,11.25);assert.equal(payment.hours,2);
  assert.equal(payment.chosenSpot,1);assert.equal(payment.pricingQuote.totalCents,2760);
  assert.equal(payment.guest.vehicle.licensePlate,'GUEST 12');
  assert.ok(h.requests.some(request=>request.url.includes('bookingDate=2030-10-20')&&request.url.includes('startHour=9.25')&&request.url.includes('endHour=11.25')));
 }finally{h.stop();}
});

test('a guest can choose the illustrated driveway bay inline and keep the searched two-hour stay through review',async()=>{
 const period={arrival:'2030-10-20T09:15',departure:'2030-10-20T11:15'};
 const h=detailHarness({searchPeriod:period});try{
  await enterGuest(h);completeGuest(h);
  const layout=inlineLayout(h).props;assert.equal(layout.interactive,true);assert.equal(layout.selectionEnabled,true);assert.equal(layout.isRealListing,true);
  assert.equal(layout.chosen,null);assert.deepEqual(layout.availableData.spotStatus,{A:true,B:true,C:true,D:true});
  layout.onChoose(3);h.render();
  assert.equal(hasModal(h),false,'A complete guest chooses on the driveway without a second spot dialog');
  assert.equal(inlineLayout(h).props.chosen,3);assert.equal(guestForms(h).length,0);assert.equal(h.pay().props.disabled,false);
  h.pay().props.onClick();const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.chosenSpot,3);assert.equal(payment.selectedVehicleId,'guest-checkout');assert.equal(payment.guest.email,'guest@example.invalid');
  assert.equal(payment.hours,2);assert.equal(payment.startHour,9.25);assert.equal(payment.endHour,11.25);assert.equal(localCalendarDate(payment.date),'2030-10-20');
  assert.equal(payment.pricingQuote.totalCents,2760);assert.equal(payment.guest.vehicle.licensePlate,'GUEST 12');
 }finally{h.stop();}
});

test('manual inline callbacks cannot bypass missing or invalid guest details',async()=>{
 const h=detailHarness();try{
  await h.flush();assert.equal(inlineLayout(h).props.selectionEnabled,false);inlineLayout(h).props.onChoose(1);h.render();
  assert.equal(inlineLayout(h).props.chosen,null);assert.equal(hasModal(h),false);
  await enterGuest(h);
  for(const value of [emptyGuestCheckout(),{...guestDetails(),acceptTerms:false},{...guestDetails(),email:'bad'},
   {...guestDetails(),vehicle:{...guestDetails().vehicle,licensePlate:''}}]){
   guestFields(h).props.onChange(value);h.render();const layout=inlineLayout(h).props;
   assert.equal(layout.selectionEnabled,false);layout.onChoose(2);h.render();
   assert.equal(inlineLayout(h).props.chosen,null);assert.equal(hasModal(h),false);assert.equal(guestForms(h).length,1);
   h.pay().props.onClick();assert.equal(walk(h.render()).some(node=>node.type===h.values.PaymentModal),false);
  }
 }finally{h.stop();}
});

test('valid guest inline selection still blocks private and held physical bays',async()=>{
 const data={...open(4),spotStatus:{A:true,B:true,C:false,D:true},spotState:{C:'held'}};
 const h=detailHarness({flags:[false,true,true,true],fetcher:async()=>({ok:true,json:async()=>data})});try{
  await enterGuest(h);completeGuest(h);
  for(const index of [0,2]){inlineLayout(h).props.onChoose(index);h.render();assert.equal(inlineLayout(h).props.chosen,null);assert.equal(h.pay().props.disabled,true);}
  inlineLayout(h).props.onChoose(3);h.render();assert.equal(inlineLayout(h).props.chosen,3);assert.equal(hasModal(h),false);
  h.pay().props.onClick();assert.equal(h.find(node=>node.type===h.values.PaymentModal).props.chosenSpot,3);
 }finally{h.stop();}
});

test('signing in clears guest identity while preserving the searched date, two-hour interval and chosen bay',async()=>{
 const period={arrival:'2030-10-20T09:15',departure:'2030-10-20T11:15'};
 const h=detailHarness({searchPeriod:period});try{
  await chooseGuest(h);h.find(node=>node.type===h.values.Btn&&node.props.children==='Confirm Spot B').props.onClick();h.render();
  h.pay().props.onClick();assert.ok(h.find(node=>node.type===h.values.PaymentModal));
  h.render({user:{id:'driver',vehicleMake:'Toyota',vehicleModel:'RAV4',vehicleColour:'Red',licensePlate:'AUTH 12'}});
  assert.equal(guestForms(h).length,0);assert.equal(hasModal(h),false);
  assert.equal(walk(h.render()).some(node=>node.type===h.values.PaymentModal),false,'An account change closes the guest review');
  assert.equal(walk(h.render()).some(node=>node.props?.['aria-label']==='Start your booking'),false);
  assert.deepEqual(stepHeadings(h).map(heading=>heading.match(/^\d+/)?.[0]),['1','2','3']);
  h.pay().props.onClick();const payment=h.find(node=>node.type===h.values.PaymentModal).props;
  assert.equal(payment.guest,null);assert.equal(payment.user.id,'driver');assert.equal(payment.chosenSpot,1);
  assert.equal(payment.selectedVehicleId,'primary');assert.equal(payment.hours,2);
  assert.equal(localCalendarDate(payment.date),'2030-10-20');assert.equal(payment.startHour,9.25);assert.equal(payment.endHour,11.25);
  h.render({user:null});await enterGuest(h);
  assert.deepEqual(guestFields(h).props.value,emptyGuestCheckout(),'A later anonymous booking never inherits the previous guest identity');
 }finally{h.stop();}
});

test('anonymous legacy auto-picker cannot open before the Driver provides a valid checkout identity',async()=>{
 const h=detailHarness({initialSpotPickerOpen:true});try{
  assert.equal(hasModal(h),false);await h.flush();assert.equal(hasModal(h),false);
  await enterGuest(h);assert.equal(guestForms(h).length,1);assert.equal(hasModal(h),false);
 }finally{h.stop();}
});

test('guest availability failure offers a retry without forcing sign-in or treating an outage as disabled',async()=>{
 let attempts=0;
 const h=detailHarness({guestProbe:async()=>{if(++attempts===1)throw new Error('Synthetic guest configuration outage');return {ok:true,json:async()=>({enabled:true})};}});try{
  await h.flush();assert.equal(walk(h.render()).some(node=>node.props?.children==='Continue as guest'),false);
  assert.equal(button(h,'Choose spot').props.disabled,true);assert.equal(h.pay().props.disabled,true);
  button(h,'Try guest checkout again').props.onClick();h.render();await h.flush();
  assert.ok(button(h,'Continue as guest'));assert.equal(attempts,2);
  assert.equal(h.requests.some(request=>/auth|profile/.test(request.url)),false);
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
