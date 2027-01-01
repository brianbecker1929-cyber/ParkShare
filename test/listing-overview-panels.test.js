import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {createParkingTariff} from '../src/lib/parkingPricing.js';

const built = await build({
  entryPoints: [new URL('../src/components/ListingOverviewPanels.jsx', import.meta.url).pathname],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false, metafile: true,
});
const module = {exports: {}};
new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const {ListingRatesOverview: Rates, ListingParkingLayoutOverview: Layout} = module.exports;
const render = (Component, listing) => new JSDOM(renderToStaticMarkup(React.createElement(Component, {listing})));

test('overview prices show only Host-enabled tariff units and keep fee context separate', () => {
  const tariff = createParkingTariff({hourly: 4, daily: 22, weekly: 100, monthly: 325});
  const dom = render(Rates, {price: 999, pricingTariff: tariff});
  const doc = dom.window.document;
  assert.deepEqual([...doc.querySelectorAll('dt')].map(el => el.textContent), ['Hourly', 'Daily', 'Weekly', 'Monthly']);
  assert.deepEqual([...doc.querySelectorAll('dd')].map(el => el.textContent), ['$4/hour', '$22/day', '$100/week', '$325/month']);
  assert.match(doc.body.textContent, /Host rates before the service fee/);
  assert.doesNotMatch(doc.body.textContent, /999/);
  assert.equal(doc.querySelector('button, input, select, form, a'), null);
  dom.window.close();
});

test('disabled hourly and other disabled prices are never reconstructed from legacy display price', () => {
  const dom = render(Rates, {price: 8, pricingTariff: createParkingTariff({daily: 24, monthly: 320})});
  const doc = dom.window.document;
  assert.deepEqual([...doc.querySelectorAll('dt')].map(el => el.textContent), ['Daily', 'Monthly']);
  assert.doesNotMatch(doc.body.textContent, /Hourly|Weekly|\$8\//);
  dom.window.close();
  const legacy = render(Rates, {price: 7.5});
  assert.deepEqual([...legacy.window.document.querySelectorAll('dt')].map(el => el.textContent), ['Hourly']);
  assert.match(legacy.window.document.body.textContent, /\$7\.50\/hour/);
  legacy.window.close();
});

test('an invalid stored tariff does not fall back to a plausible price', () => {
  for (const listing of [{price: 12, pricingTariff: {version: 999}}, {price: null}, undefined]) {
    const dom = render(Rates, listing);
    assert.match(dom.window.document.body.textContent, /Host prices are unavailable right now/);
    assert.equal(dom.window.document.querySelector('dl'), null);
    dom.window.close();
  }
});

test('real layout represents exactly the configured physical bays and preserves private labels', () => {
  for (const count of [1, 2, 3, 4, 6, 8]) {
    const flags = Array.from({length: count}, (_, index) => index % 2 === 1);
    const listing = {spaces: 999, spots: flags.map(forRent => ({forRent}))};
    const dom = render(Layout, listing), doc = dom.window.document;
    const bays = [...doc.querySelectorAll('.ps-listing-layout-bay')];
    assert.equal(bays.length, count);
    assert.equal(doc.querySelectorAll('.ps-listing-layout-key li').length, count);
    for (let i = 0; i < count; i++) {
      assert.match(bays[i].textContent, new RegExp(`Spot ${String.fromCharCode(65 + i)}`));
      assert.equal(bays[i].classList.contains('is-offered'), flags[i]);
      const rect = bays[i].querySelector('rect');
      assert.ok(Number(rect.getAttribute('x')) >= 250);
      assert.ok(Number(rect.getAttribute('y')) >= 242);
      assert.ok(Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) <= 814);
      assert.ok(Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) <= 1164);
    }
    assert.match(doc.querySelector('svg').getAttribute('aria-label'), /Illustrated parking layout/);
    assert.doesNotMatch(doc.body.textContent, /available now|RESERVED|Book now|Confirm spot/i);
    assert.equal(doc.querySelector('button, input, select, form, a'), null);
    dom.window.close();
  }
});

test('capacity fallback is bounded and a missing configuration never invents four spots', () => {
  for (const count of [1, 2, 3, 7]) {
    const dom = render(Layout, {spaces: count});
    assert.equal(dom.window.document.querySelectorAll('.ps-listing-layout-bay').length, count);
    dom.window.close();
  }
  for (const spaces of [null, undefined, 0, -1, 1.5, 'invalid']) {
    const dom = render(Layout, {spaces});
    assert.equal(dom.window.document.querySelector('svg'), null);
    assert.match(dom.window.document.body.textContent, /No parking spots are configured/);
    dom.window.close();
  }
  const bounded = render(Layout, {spaces: 99999});
  assert.equal(bounded.window.document.querySelectorAll('.ps-listing-layout-bay').length, 8);
  bounded.window.close();
});

test('public flag layout remains read-only, illustrative and isolated from booking services', () => {
  const dom = render(Layout, {spaces: 2, spots: [{forRent: true}, {forRent: false}, {forRent: 'true'}]});
  const doc = dom.window.document;
  assert.deepEqual([...doc.querySelectorAll('.ps-listing-layout-key span')].map(el => el.textContent), ['Offered for rent', 'Private', 'Private']);
  assert.equal(doc.querySelector('image').getAttribute('href'), '/driveway-template.png');
  assert.match(doc.body.textContent, /Illustrated positions based on the Host/);
  assert.match(doc.body.textContent, /booking controls to check availability for your time/);
  assert.equal(doc.querySelector('button, input, select, form, a, script, foreignObject'), null);
  const inputs = Object.keys(built.metafile.inputs).join('\n');
  assert.doesNotMatch(inputs, /src\/App\.jsx|supabase|stripe|google-maps|GuestBooking|DrivewayPlanner|hostDemoListings|api\/_lib\.js/i);
  assert.deepEqual(Object.keys(built.metafile.inputs).filter(path => path.startsWith('api/')), ['api/_booking-local-time.js'], 'Only the existing pure date/time helper may enter through the tariff library.');
  assert.deepEqual([...new Set(Object.values(built.metafile.outputs).flatMap(output => output.imports).filter(item => item.external).map(item => item.path))], ['react']);
  dom.window.close();
});

const verified = count => ({available:true,hostScheduleOpen:true,spotStatus:Object.fromEntries(Array.from({length:count},(_,i)=>[String.fromCharCode(65+i),true]))});
const renderChoice = props => new JSDOM(renderToStaticMarkup(React.createElement(Layout,{interactive:true,isRealListing:true,selectionEnabled:true,onChoose:()=>{},...props})));
const walk = node => !node || typeof node !== 'object' ? [] : [node,...React.Children.toArray(node.props?.children).flatMap(walk)];

test('selectable artwork has native keyboard buttons outside its decorative image for one through eight physical bays',()=>{
 for(let count=1;count<=8;count++){
  const dom=renderChoice({listing:{spaces:count},availableData:verified(count)}),doc=dom.window.document;
  assert.equal(doc.querySelector('section').getAttribute('aria-label'),'Choose your parking spot');assert.equal(doc.querySelector('h3'),null);
  assert.equal(doc.querySelector('svg').getAttribute('aria-hidden'),'true');assert.equal(doc.querySelector('svg button,svg [role="button"]'),null);
  const bays=[...doc.querySelectorAll('.ps-listing-layout-spot')];assert.equal(bays.length,count);assert.equal(doc.querySelectorAll('.ps-listing-layout-option').length,count);
  bays.forEach((button,i)=>{
   assert.equal(button.tagName,'BUTTON');assert.equal(button.type,'button');assert.equal(button.disabled,false);assert.equal(button.tabIndex,0);assert.equal(button.getAttribute('aria-pressed'),'false');
   assert.equal(button.getAttribute('aria-label'),`Spot ${String.fromCharCode(65+i)} — Available`);
   const l=parseFloat(button.style.left),t=parseFloat(button.style.top),w=parseFloat(button.style.width),h=parseFloat(button.style.height);
   assert.ok(l>=270/1065*100-.001&&t>=268/1477*100-.001);assert.ok(l+w<=794/1065*100+.001&&t+h<=1138/1477*100+.001);
  });dom.window.close();
 }
});

test('private, held, booked, unverified and globally disabled bays also guard their callbacks',()=>{
 const calls=[],listing={spots:[true,false,true,true].map(forRent=>({forRent}))},data={...verified(4),spotStatus:{A:true,B:true,C:false,D:false},spotState:{C:'held',D:'booked'}};
 const props={listing,interactive:true,isRealListing:true,selectionEnabled:true,availableData:data,onChoose:i=>calls.push(i)};
 const dom=renderChoice(props),doc=dom.window.document;
 assert.deepEqual([...doc.querySelectorAll('.ps-listing-layout-spot > span')].map(el=>el.textContent),['Available','Private','Checkout in progress','Already booked']);
 assert.deepEqual([...doc.querySelectorAll('.ps-listing-layout-spot')].map(el=>el.disabled),[false,true,true,true]);dom.window.close();
 walk(Layout(props)).filter(n=>n.type==='button').forEach(n=>n.props.onClick());assert.deepEqual(calls,[0,0]);
 for(const override of [{availableData:null},{availableData:{}},{availableData:{available:true}},{availableData:{...verified(4),hostScheduleOpen:false}},{selectionEnabled:false},{onChoose:null}]){
  const blocked={...props,...override},before=calls.length,markup=renderChoice(blocked);
  assert.ok([...markup.window.document.querySelectorAll('button')].every(b=>b.disabled));walk(Layout(blocked)).filter(n=>n.type==='button').forEach(n=>n.props.onClick());assert.equal(calls.length,before);markup.window.close();
 }
});

test('late physical labels keep their indexes and a stale selected bay loses its highlight',()=>{
 const calls=[],listing={spaces:5,spots:[false,true,false,true,true,false,true,true].map(forRent=>({forRent}))};
 const props={listing,interactive:true,isRealListing:true,selectionEnabled:true,availableData:verified(8),onChoose:i=>calls.push(i)};
 const buttons=walk(Layout(props)).filter(n=>n.type==='button'&&n.props.className.startsWith('ps-listing-layout-spot'));
 buttons[0].props.onClick();buttons[4].props.onClick();buttons[7].props.onClick();assert.deepEqual(calls,[4,7]);
 const selected=renderChoice({...props,chosen:7});assert.equal(selected.window.document.querySelectorAll('button[aria-pressed="true"]').length,2);selected.window.close();
 for(const availableData of [null,{...verified(8),spotStatus:{H:false},spotState:{H:'booked'}}]){
  const stale=renderChoice({...props,chosen:7,availableData});assert.equal(stale.window.document.querySelectorAll('.is-selected,button[aria-pressed="true"]').length,0);assert.equal(stale.window.document.querySelectorAll('.ps-listing-layout-spot')[7].disabled,true);stale.window.close();
 }
});

test('actual React controls select through either surface without changing Host flags or claiming a reservation',async()=>{
 const {createRoot}=await import('react-dom/client'),{act}=React,dom=new JSDOM('<div id="fixture"></div>',{url:'https://fixture.invalid'});
 const prior={window:globalThis.window,document:globalThis.document,act:globalThis.IS_REACT_ACT_ENVIRONMENT};globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const root=createRoot(dom.window.document.getElementById('fixture')),listing={spots:[true,true,false,true].map(forRent=>({forRent}))},before=structuredClone(listing),calls=[];
 const props={listing,interactive:true,isRealListing:true,selectionEnabled:true,availableData:verified(4),onChoose:i=>calls.push(i)};
 const update=async extra=>{await act(async()=>root.render(React.createElement(Layout,{...props,...extra})));};
 try{
  await update();const doc=dom.window.document,bay=doc.querySelectorAll('.ps-listing-layout-spot')[1];bay.focus();assert.equal(doc.activeElement,bay);
  await act(async()=>bay.click());await act(async()=>doc.querySelectorAll('.ps-listing-layout-option')[3].click());await act(async()=>doc.querySelectorAll('.ps-listing-layout-spot')[2].click());assert.deepEqual(calls,[1,3]);
  await update({chosen:3});assert.equal(doc.querySelectorAll('button[aria-pressed="true"]').length,2);
  await update({chosen:3,availableData:null,selectionNotice:'Checking your updated parking time…'});assert.equal(doc.querySelectorAll('button[aria-pressed="true"]').length,0);assert.ok([...doc.querySelectorAll('button')].every(b=>b.disabled));assert.match(doc.querySelector('[role="status"]').textContent,/Checking your updated parking time/);
  assert.deepEqual(listing,before);assert.doesNotMatch(doc.body.textContent,/reserved|booking confirmed|for rent/i);
 }finally{await act(async()=>root.unmount());globalThis.window=prior.window;globalThis.document=prior.document;globalThis.IS_REACT_ACT_ENVIRONMENT=prior.act;dom.window.close();}
});
