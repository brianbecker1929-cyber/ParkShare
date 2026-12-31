import test from 'node:test';
import assert from 'node:assert/strict';
import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {createParkingTariff,quoteParking,quoteParkingExtension} from '../src/lib/parkingPricing.js';
import {displayListingRate} from '../src/lib/listingPricing.js';
import {parkingSearchSelection,searchParkingQuote,compareSearchParkingTotals} from '../src/lib/parkingSearchPricing.js';
import {savedPricingReceipt,bookingPricingSummary} from '../src/lib/bookingPricingPresentation.js';
import {confirmationEmailHtml,hostBookingNotificationHtml,extensionConfirmedHtml,hostExtensionConfirmedHtml} from '../api/_email.js';

const zone='America/Toronto';
const listing=rates=>({timeZone:zone,price:999,pricingTariff:createParkingTariff(rates)});
const period={arrival:'2026-12-24T09:00',departure:'2026-12-25T09:00'};
const capListing=listing({hourly:5,daily:15,weekly:75,monthly:250});
const quote=hours=>quoteParking({tariff:capListing.pricingTariff,timeZone:zone,startsAt:'2026-12-24T14:00:00Z',endsAt:new Date(Date.parse('2026-12-24T14:00:00Z')+hours*3600_000)});

test('search compares complete charges for the same selected period instead of hourly/monthly display prices',()=>{
  const cheapHourly=listing({hourly:5}),cheaperDaily=listing({daily:30});
  const a={...cheapHourly,searchQuote:searchParkingQuote(cheapHourly,period).quote};
  const b={...cheaperDaily,searchQuote:searchParkingQuote(cheaperDaily,period).quote};
  assert.equal(a.searchQuote.totalCents,13800);assert.equal(b.searchQuote.totalCents,3450);
  assert.deepEqual([a,b].sort(compareSearchParkingTotals),[b,a]);
  const month=listing({monthly:250});
  assert.equal(searchParkingQuote(month,period).quote,null);
  assert.match(searchParkingQuote(month,period).error,/at least one month/);
  assert.deepEqual([month,a,b].sort(compareSearchParkingTotals),[b,a,month]);
  assert.equal(compareSearchParkingTotals({},{}),0);
  assert.deepEqual(displayListingRate(b),{amount:34.5,unit:'stay',suffix:'total'});
});

test('date search and checkout share property-local instants, calendar month boundaries and DST rejection',()=>{
  const original=process.env.TZ;
  try {
    for (const deviceZone of ['UTC','America/Vancouver','Europe/Bucharest']) {
      process.env.TZ=deviceZone;
      const result=searchParkingQuote(capListing,period).quote;
      assert.equal(result.startsAt,'2026-12-24T14:00:00.000Z');assert.equal(result.totalCents,1725);
      const west=searchParkingQuote({...capListing,timeZone:'America/Vancouver'},period).quote;
      assert.equal(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Vancouver',hour:'numeric',hourCycle:'h23'}).format(new Date(west.startsAt)),'09');
      assert.notEqual(west.startsAt,result.startsAt);
      assert.match(searchParkingQuote(capListing,{arrival:'2027-03-14T02:30',departure:'2027-03-14T04:30'}).error,/does not exist/);
      assert.match(searchParkingQuote(capListing,{arrival:'2027-11-07T01:30',departure:'2027-11-07T03:30'}).error,/ambiguous/);
    }
    const month=searchParkingQuote(listing({monthly:250}),{arrival:'2027-01-31T09:00',departure:'2027-02-28T09:00'}).quote;
    assert.equal(month.hours,672);assert.equal(month.totalCents,28750);assert.equal(month.breakdown[0].unit,'monthly');
    assert.ok(searchParkingQuote({...capListing,timeZone:null},period).error);
  } finally {if(original===undefined)delete process.env.TZ;else process.env.TZ=original;}
});

test('search rejects incomplete dates, calendar overflow, non-quarter times and backwards/oversized windows',()=>{
  for (const p of [{},{...period,arrival:'2026-02-30T09:00'},{...period,departure:'2026-12-24T08:00'},
    {...period,arrival:'2026-12-24T09:01'},{arrival:'2026-12-24T09:00',departure:'2027-02-24T09:00'}]) {
    assert.throws(()=>parkingSearchSelection(p),RangeError);
  }
  assert.deepEqual(parkingSearchSelection({arrival:'2026-12-24T09:15',departure:'2027-01-24T09:15'}),
    {bookingDate:'2026-12-24',startHour:9.25,endHour:753.25});
});

test('saved receipts keep original payment and cumulative cap pricing separate, including a free extension',()=>{
  const original=quote(2),paid=quoteParkingExtension({previousQuote:original,endsAt:quote(4).endsAt}).quote;
  const free=quoteParkingExtension({previousQuote:paid,endsAt:quote(5).endsAt});
  assert.equal(free.totalCents,0);
  const summary=bookingPricingSummary({pricing_quote:free.quote,accepted_pricing_quote:original,total:11.5,charged_total:17.25});
  assert.equal(summary.original.totalCents,1150);assert.equal(summary.current.totalCents,1725);
  assert.equal(summary.addedPaymentCents,575);assert.equal(summary.extended,true);
  assert.deepEqual(summary.current.rows,[{label:'1 daily price cap',amountCents:1500}]);
  assert.equal(bookingPricingSummary({total:11.5,charged_total:17.25}),null,'legacy money is never reverse engineered into a tariff');
  assert.equal(bookingPricingSummary({pricing_quote:free.quote,total:11.5,charged_total:18}),null,'a mismatched ledger cannot display a fabricated breakdown');
  const zeroOnly=bookingPricingSummary({pricing_quote:free.quote,accepted_pricing_quote:paid,total:17.25,charged_total:17.25});
  assert.equal(zeroOnly.addedPaymentCents,0);assert.equal(zeroOnly.extended,true);
});

test('receipt presentation fails closed on changed totals, disabled units, duplicate lines or malformed rates',()=>{
  const q=quote(5);
  for(const change of [
    {...q,totalCents:1800}, {...q,currency:'usd'}, {...q,serviceFeeCents:226,totalCents:1726},
    {...q,breakdown:[...q.breakdown,...q.breakdown]},
    {...q,breakdown:[{...q.breakdown[0],unit:'<script>'}]},
    {...q,breakdown:[{unit:'hourly',quantity:1,rateCents:null,amountCents:0}]},
    {...q,breakdown:[{...q.breakdown[0],quantity:1.5}]},
  ]) assert.equal(savedPricingReceipt(change),null);
  assert.equal(savedPricingReceipt(q,1800),null);assert.equal(savedPricingReceipt(q,1725).totalCents,1725);
});

test('Driver/Host emails show the accepted caps; extension receipt separates added charge from the reservation total',()=>{
  const fields={bookingId:174,pricingQuote:quote(5),pricingTotalCents:1725,amountCharged:'$17.25 CAD',
    startTimeStr:'9:00 a.m.',entryDateFull:'December 24, 2026',endTimeStr:'2:00 p.m.',exitDateFull:'December 24, 2026'};
  for (const render of [confirmationEmailHtml,hostBookingNotificationHtml]) {
    const html=render(fields);
    assert.match(html,/1 daily price cap/);assert.match(html,/\$15.00 CAD/);assert.match(html,/Service fee \(15%\)/);assert.match(html,/\$2.25 CAD/);
    assert.match(html,/Access ends at the reserved departure/);assert.doesNotMatch(html,/\[[A-Z_]+\]/);
    assert.doesNotMatch(render({...fields,pricingQuote:null}),/Saved booking price/);
  }
  for(const render of [extensionConfirmedHtml,hostExtensionConfirmedHtml]) {
    const html=render({...fields,pricingHeading:'Current reservation price',amountChargedCents:0,amountCharged:'$0.00 CAD'});
    assert.match(html,/no additional payment/i);assert.match(html,/\$0.00 CAD/);assert.match(html,/Reservation total/);assert.match(html,/\$17.25 CAD/);
    assert.doesNotMatch(html,/has paid|extension is paid|\[[A-Z_]+\]/);
  }
});

async function component(name) {
  const output=await build({entryPoints:[new URL(`../src/components/${name}.jsx`,import.meta.url).pathname],bundle:true,write:false,platform:'node',format:'cjs',external:['react']});
  const module={exports:{}};
  new Function('require','module','exports',output.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
  return module.exports.default;
}

test('real booking price component shows frozen original and current caps without implying Host payout',async()=>{
  const Details=await component('BookingPricingDetails');
  const summary=bookingPricingSummary({pricing_quote:quote(5),accepted_pricing_quote:quote(2),total:11.5,charged_total:17.25});
  const html=renderToStaticMarkup(React.createElement(Details,{pricing:summary,host:true}));
  for(const text of ['1 daily price cap','Original payment','$11.50 CAD','Added time charges','$5.75 CAD','Original booking price','2 hours','not your payout']) assert.ok(html.includes(text),text);
  assert.equal(renderToStaticMarkup(React.createElement(Details,{pricing:null})), '');
});

test('search date form applies validated wall-clock values and clears the selected period',async()=>{
  const Dates=await component('ParkingSearchDates');
  const dom=new JSDOM('<div id="root"></div>',{url:'https://qa.example.invalid'});
  const globals={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const calls=[];let root;
  try {
    root=createRoot(document.querySelector('#root'));
    const Harness=()=>{const [value,setValue]=React.useState(null);return React.createElement(Dates,{period:value,onChange:p=>{calls.push(p);setValue(p);}});};
    await act(async()=>root.render(React.createElement(Harness)));
    const fields=document.querySelectorAll('input');
    const change=(input,value)=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));};
    // React's DOM event support is initialized before JSDOM in this Node test;
    // use the actual controlled input handler rather than a synthetic browser shim.
    const reactProps=input=>input[Object.keys(input).find(key=>key.startsWith('__reactProps$'))];
    await act(async()=>{change(fields[0],period.arrival);reactProps(fields[0]).onChange({target:{value:period.arrival}});change(fields[1],period.departure);reactProps(fields[1]).onChange({target:{value:period.departure}});});
    await act(async()=>document.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));
    assert.deepEqual(calls,[period]);assert.match(document.querySelector('summary').textContent,/totals include service fee/);
    await act(async()=>[...document.querySelectorAll('button')].find(button=>button.textContent==='Clear dates').click());
    assert.equal(calls.at(-1),null);assert.equal(fields[0].value,'');assert.equal(fields[1].value,'');
  } finally {if(root)await act(async()=>root.unmount());dom.window.close();Object.assign(globalThis,globals);}
});
