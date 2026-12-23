import test from 'node:test';
import assert from 'node:assert/strict';
import {createParkingTariff,quoteParking,quoteParkingExtension} from '../src/lib/parkingPricing.js';
import {listingTariff,listingPricingWrite,listingRateOptions,tariffFromOptions,displayListingRate,sameTariff,quoteBookingExtension,quoteLegacyExtension} from '../src/lib/listingPricing.js';
import {departureCalendarDate,endHourForDate,endHourForInstant} from '../src/lib/parkingBookingSelection.js';
import {createAvailabilityPreset,isListingAvailableForWindow} from '../src/lib/listingAvailability.js';

const tariff=createParkingTariff({hourly:3,daily:15,weekly:75,monthly:250});
test('legacy listings retain hourly prices and invalid stored tariffs never fall back to an hourly offer',()=>{
 assert.equal(listingTariff({price:'3.00'}).rates.hourly,300);
 assert.throws(()=>listingTariff({price:3,pricing_tariff:{...tariff,version:2}}));
 assert.throws(()=>listingTariff({price:3,pricing_tariff:{...tariff,rates:{...tariff.rates,daily:-1}}}));
});
test('monthly-only options round-trip storage without inventing an hourly price',()=>{
 const monthly=createParkingTariff({monthly:250});
 const saved=listingPricingWrite({pricing_tariff:monthly},{newListing:true});
 assert.equal(saved.price,250);assert.equal(saved.pricing_tariff.rates.hourly,null);
 assert.deepEqual(tariffFromOptions(listingRateOptions(saved)),monthly);
 assert.deepEqual(displayListingRate(saved),{amount:250,unit:'monthly',suffix:'month'});
 assert.equal(sameTariff(monthly,tariff),false);
 assert.throws(()=>listingPricingWrite({price:201},{newListing:true}));
});
test('extensions use the accepted snapshot even after every Host price changes',()=>{
 const start=new Date('2027-01-04T14:00Z'),end=new Date('2027-01-04T16:00Z');
 const previous=quoteParking({tariff,startsAt:start,endsAt:end,timeZone:'America/Toronto'});
 const booking={hours:2,pricing_quote:previous};
 const result=quoteBookingExtension(booking,{price:900},{start,end},new Date('2027-01-04T22:00Z'));
 assert.equal(result.totalCents,1035);assert.equal(result.quote.totalCents,1725);
 assert.throws(()=>quoteBookingExtension({...booking,hours:3},{price:3},{start,end},new Date('2027-01-04T22:00Z')));
 const free=quoteParkingExtension({previousQuote:result.quote,endsAt:new Date('2027-01-04T23:00Z')});assert.equal(free.totalCents,0);
});
test('legacy extensions use original recorded money and exclude previous extension hours',()=>{
 const result=quoteLegacyExtension({hours:3,subtotal:6},[{added_hours:1,application_state:'applied'}],1);
 assert.deepEqual(result,{subtotalCents:300,serviceFeeCents:45,totalCents:345});
 assert.throws(()=>quoteLegacyExtension({hours:3,subtotal:null},[],1));
 assert.throws(()=>quoteLegacyExtension({hours:744,subtotal:2232},[],1));
});
test('explicit departure dates preserve local calendar fields across the autumn clock change',()=>{
 assert.equal(departureCalendarDate('2027-10-15',753),'2027-11-15');
 assert.equal(endHourForDate('2027-10-15','2027-11-15',9),753);
 assert.equal(endHourForInstant('2027-10-15','2027-11-15T14:00Z','America/Toronto'),753);
});
test('continuous availability catches a one-minute closure and checks a whole month efficiently',()=>{
 const open=createAvailabilityPreset('anytime','America/Toronto');
 const start=performance.now();
 assert.equal(isListingAvailableForWindow(open,'2027-01-04T14:00Z','2027-02-04T14:00Z','America/Toronto'),true);
 assert.ok(performance.now()-start<5000,'A month should not rebuild thousands of Intl formatters');
 open.weekly.mon.windows=[{start:'09:00',end:'09:01'},{start:'09:02',end:'17:00'}];
 assert.equal(isListingAvailableForWindow(open,'2027-01-04T14:00:30Z','2027-01-04T15:00:30Z','America/Toronto'),false);
});
