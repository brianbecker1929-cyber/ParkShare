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
