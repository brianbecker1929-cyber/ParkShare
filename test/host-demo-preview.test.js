import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {stat} from 'node:fs/promises';
import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {computeAccessibleName} from 'dom-accessibility-api';
import {build} from 'esbuild';
import {HOST_DEMO_LISTINGS, HOST_DEMO_RATE_LABELS} from '../src/lib/hostDemoListings.js';
import {displayListingRate} from '../src/lib/listingPricing.js';

const built = await build({
  entryPoints: [new URL('../src/components/HostDemoPreview.jsx', import.meta.url).pathname],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
  loader: {'.css': 'empty'}, metafile: true,
});
const module = {exports: {}};
new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const Preview = module.exports.default;
const button = name => [...document.querySelectorAll('button')].find(element => computeAccessibleName(element) === name);
const buttons = name => [...document.querySelectorAll('button')].filter(element => computeAccessibleName(element) === name);

async function withDemo(run, {setup} = {}) {
  const dom = new JSDOM('<!doctype html><body><header class="ps-header"></header><div id="test-root"></div></body>', {url: 'https://demo.example.invalid/parking', pretendToBeVisual: true});
  const previous = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const requests = [];
  for (const [key, value] of Object.entries({window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true, fetch: (...args) => {requests.push(args); throw new Error('A display-only demo must not contact a backend.');}})) {
    Object.defineProperty(globalThis, key, {value, writable: true, configurable: true});
  }
  setup?.(dom);
  let mapProps, closed = 0, hosted = 0;
  function MapStub(props) {mapProps = props; return React.createElement('div', {'data-testid': 'demo-map'}, 'Illustrative map');}
  const root = createRoot(document.getElementById('test-root'));
  try {
    await act(async () => root.render(React.createElement(Preview, {MapComponent: MapStub, onClose: () => closed++, onHostClick: () => hosted++})));
    await run({dom, map: () => mapProps, click: async element => {assert.ok(element); await act(async () => element.click());},
      invoke: async fn => {await act(async () => fn());}, closed: () => closed, hosted: () => hosted});
    assert.deepEqual(requests, [], 'Examples must not request account, availability, guest, payment or reservation endpoints.');
    assert.equal(dom.window.localStorage.length, 0, 'Examples must not create local bookings.');
    assert.equal(dom.window.sessionStorage.length, 0, 'Examples must not create guest sessions.');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test('sample inventory has isolated non-database IDs, illustrative locations and approved public assets', async () => {
  assert.equal(HOST_DEMO_LISTINGS.length, 2);
  assert.equal(new Set(HOST_DEMO_LISTINGS.map(example => example.id)).size, HOST_DEMO_LISTINGS.length);
  const approved = ['/parkshare-driveway-photo-example.webp', '/driveway-template.png'];
  for (const listing of HOST_DEMO_LISTINGS) {
    assert.match(listing.id, /^example-driveway-\d+$/);
    assert.ok(Number.isNaN(Number(listing.id)));
    assert.doesNotMatch(listing.id, /^db-/);
    assert.equal(listing.address, 'Illustrative Toronto location');
    assert.ok(listing.lat > 43.6 && listing.lat < 43.8 && listing.lng > -79.5 && listing.lng < -79.2);
    assert.ok(Object.isFrozen(listing) && Object.isFrozen(listing.photos));
    assert.equal('host_id' in listing, false);
    assert.equal('stripe_account_id' in listing, false);
    assert.equal('rating' in listing, false);
    for (const asset of listing.photos) {
      assert.ok(approved.includes(asset));
      assert.equal((await stat(new URL('../public' + asset, import.meta.url))).isFile(), true);
    }
    assert.ok(approved.includes(listing.img));
  }
});

test('every example offers all four illustrative CAD rates compatible with the existing map display', () => {
  assert.deepEqual(HOST_DEMO_RATE_LABELS.map(rate => rate.unit), ['hourly', 'daily', 'weekly', 'monthly']);
  for (const listing of HOST_DEMO_LISTINGS) {
    assert.equal(listing.pricingTariff.currency, 'cad');
    assert.ok(Object.values(listing.pricingTariff.rates).every(value => Number.isSafeInteger(value) && value > 0));
    assert.deepEqual(displayListingRate(listing), {amount: listing.price, unit: 'hourly', suffix: 'hr'});
  }
});

test('the standalone demo graph has no application, authentication or payment provider dependency', () => {
  const inputs = Object.keys(built.metafile.inputs).join('\n');
  assert.doesNotMatch(inputs, /(?:src\/App\.jsx|supabaseClient|GuestBookingPage|DrivewayPlanner|drivewayAerial|_guest-booking|_booking-actor|api\/_lib\.js)/);
  const externals = Object.values(built.metafile.outputs).flatMap(output => output.imports).filter(item => item.external).map(item => item.path);
  assert.deepEqual([...new Set(externals)], ['react']);
});

test('overview labels the map and every sample as examples and shows the four rate choices', () => withDemo(async h => {
  assert.match(document.body.textContent, /Demo—unavailable to book/);
  assert.match(document.body.textContent, /not real parking spaces/);
  assert.equal(document.querySelectorAll('article').length, 2);
  assert.equal(document.querySelectorAll('.ps-host-demo-badge').length, 2);
  const sampleGrid = document.querySelector('article .ps-demo-driveway-grid');
  assert.ok(sampleGrid);
  assert.equal(sampleGrid.getAttribute('role'), 'img');
  assert.match(computeAccessibleName(sampleGrid), /four parking spots.*unavailable to book/);
  assert.deepEqual([...sampleGrid.querySelectorAll('[data-example-spot]')].map(element => element.dataset.exampleSpot), ['A', 'B', 'C', 'D']);
  assert.equal(sampleGrid.querySelectorAll('.is-rentable').length, HOST_DEMO_LISTINGS[1].spaces);
  assert.equal(sampleGrid.querySelectorAll('button, a, input, [tabindex]').length, 0);
  for (const card of document.querySelectorAll('article')) {
    assert.match(card.textContent, /Example listing · unavailable to book/);
    assert.match(card.textContent, /Illustrative Host prices · CAD/);
    assert.deepEqual([...card.querySelectorAll('dt')].map(element => element.textContent), ['Hourly', 'Daily', 'Weekly', 'Monthly']);
  }
  assert.equal(h.map().demoMode, true);
  assert.deepEqual(h.map().listings.map(listing => listing.id), HOST_DEMO_LISTINGS.map(listing => listing.id));
  assert.equal(h.map().selected, null);
  assert.equal(h.map().onPreviewRoute, undefined);
  assert.equal(document.querySelector('form,input,a'), null);
  assert.equal(document.activeElement, document.querySelector('h1'));
}));

test('a sample card opens read-only details and returns keyboard focus to its View example button', () => withDemo(async h => {
  await h.click(buttons('View example')[1]);
  assert.equal(document.querySelector('.ps-host-demo-detail h2').textContent, HOST_DEMO_LISTINGS[1].title);
  assert.equal(document.activeElement, document.querySelector('.ps-host-demo-detail h2'));
  assert.match(document.body.textContent, /This example cannot be reserved or paid for/);
  assert.match(document.body.textContent, /does not identify a real driveway for rent/);
  assert.equal(document.querySelectorAll('.ps-host-demo-gallery > img').length, 1);
  const diagram = document.querySelector('.ps-host-demo-gallery > .ps-demo-driveway-grid');
  assert.ok(diagram);
  assert.equal(diagram.querySelectorAll('[data-example-spot]').length, 4);
  assert.equal(diagram.querySelectorAll('.is-rentable').length, HOST_DEMO_LISTINGS[1].spaces);
  assert.deepEqual([...document.querySelectorAll('dt')].map(element => element.textContent), ['Hourly', 'Daily', 'Weekly', 'Monthly']);
  assert.equal(document.querySelector('form,input,a'), null);
  assert.ok([...document.querySelectorAll('button')].every(element => !/^(?:Book|Pay|Reserve|Sign in|Continue as guest|Preview route|Confirm)/i.test(computeAccessibleName(element))));
  await h.click(button('Back to demo map'));
  assert.equal(document.querySelector('.ps-host-demo-detail'), null);
  assert.equal(document.activeElement, buttons('View example')[1]);
  assert.equal(h.map().selected.id, HOST_DEMO_LISTINGS[1].id);
}));

test('map and card selections stay synchronized and map View example opens the same read-only details', () => withDemo(async h => {
  let shown = 0;
  document.querySelector('.ps-host-demo-map').scrollIntoView = options => {assert.equal(options.block, 'nearest');shown++;};
  await h.click(buttons('Show example on map')[0]);
  assert.equal(shown, 1);
  assert.equal(h.map().selected.id, HOST_DEMO_LISTINGS[0].id);
  await h.invoke(() => h.map().onSelect(HOST_DEMO_LISTINGS[1]));
  assert.equal(document.querySelector('article.is-selected h2').textContent, HOST_DEMO_LISTINGS[1].title);
  await h.invoke(() => h.map().onViewListing(HOST_DEMO_LISTINGS[1]));
  assert.equal(document.querySelector('.ps-host-demo-detail h2').textContent, HOST_DEMO_LISTINGS[1].title);
  await h.click(button('Back to demo map'));
  assert.equal(document.activeElement, buttons('View example')[1]);
  await h.invoke(() => h.map().onSelect(null));
  assert.equal(h.map().selected, null);
}));

test('the house-photo example also shows its four-position grid with two illustrative rentable spaces', () => withDemo(async h => {
  await h.click(buttons('View example')[0]);
  const gallery = document.querySelector('.ps-host-demo-gallery');
  assert.equal(gallery.querySelectorAll(':scope > img').length, 1, 'The real house photograph remains separate.');
  const diagram = gallery.querySelector('.ps-demo-driveway-grid');
  assert.equal(diagram.querySelectorAll('[data-example-spot]').length, 4);
  assert.equal(diagram.querySelectorAll('.is-rentable').length, HOST_DEMO_LISTINGS[0].spaces);
  assert.match(computeAccessibleName(diagram), /Spot A: private.*Spot B: private.*Spot C: for rent in this example.*Spot D: for rent in this example/);
  assert.match(document.body.textContent, /2 example parking spots offered for rent/);
}));

test('unexpected real listing IDs cannot enter the isolated sample detail', () => withDemo(async h => {
  await h.invoke(() => h.map().onViewListing({id: 'db-14', title: 'Private fixture'}));
  await h.invoke(() => h.map().onSelect({id: 'db-14'}));
  assert.equal(document.querySelector('.ps-host-demo-detail'), null);
  assert.equal(h.map().selected, null);
  assert.doesNotMatch(document.body.textContent, /Private fixture/);
}));

test('Back and Host actions call only their supplied navigation callbacks', () => withDemo(async h => {
  assert.equal(h.closed(), 0);assert.equal(h.hosted(), 0);
  await h.click(button('Become a Host'));assert.equal(h.hosted(), 1);
  await h.click(buttons('View example')[0]);
  await h.click(button('List your own space'));assert.equal(h.hosted(), 2);
  await h.click(button('Back to available parking'));assert.equal(h.closed(), 1);
}));

test('the demo fits beneath the actual header and responds to window, header and visual viewport changes', async () => {
  let headerBottom = 180, sectionTop = 200, observed, observerCallback, disconnected = false;
  let visualViewport;
  await withDemo(async h => {
    const section = document.querySelector('.ps-host-demo');
    const height = () => section.style.getPropertyValue('--ps-host-demo-viewport-height');
    assert.equal(height(), '620px');
    assert.equal(section.hasAttribute('data-compact'), false);
    assert.equal(observed, document.querySelector('.ps-header'), 'Only the external header should be observed.');

    await h.invoke(() => {
      Object.defineProperty(window, 'innerHeight', {value: 600, configurable: true});
      headerBottom = 220;sectionTop = 240;
      window.dispatchEvent(new h.dom.window.Event('resize'));
    });
    assert.equal(height(), '360px');
    assert.equal(section.dataset.compact, 'true');

    await h.invoke(() => {headerBottom = 260;sectionTop = 280;observerCallback();});
    assert.equal(height(), '320px');

    await h.invoke(() => {visualViewport.height = 450;visualViewport.dispatchEvent(new h.dom.window.Event('resize'));});
    assert.equal(height(), '170px', 'Mobile browser chrome changes must use the visual viewport.');

    await h.invoke(() => {headerBottom = 400;sectionTop = 470;observerCallback();});
    assert.equal(height(), '1px', 'A minimum component height must never push content beyond the viewport.');
  }, {setup(dom) {
    Object.defineProperty(dom.window, 'innerHeight', {value: 820, configurable: true});
    visualViewport = new dom.window.EventTarget();
    // Start without a numeric visual height to cover the innerHeight fallback.
    visualViewport.offsetTop = 0;
    Object.defineProperty(dom.window, 'visualViewport', {value: visualViewport, configurable: true});
    const originalBounds = dom.window.HTMLElement.prototype.getBoundingClientRect;
    dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.classList.contains('ps-header')) return {top: 0, bottom: headerBottom};
      if (this.classList.contains('ps-host-demo')) return {top: sectionTop, bottom: dom.window.innerHeight};
      return originalBounds.call(this);
    };
    dom.window.ResizeObserver = class {
      constructor(callback) {observerCallback = callback;}
      observe(element) {observed = element;}
      disconnect() {disconnected = true;}
    };
  }});
  assert.equal(disconnected, true, 'Leaving the demo must remove the header observer.');
});
