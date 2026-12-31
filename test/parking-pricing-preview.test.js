import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import { computeAccessibleName } from 'dom-accessibility-api';
import { build } from 'esbuild';
import {
  initialPreviewWindow, minimumPreviewEnd, previewDurationEnd, previewQuote,
  sampleRateOptions, validatePreviewRates, withPreviewDeparture,
} from '../src/lib/parkingPricingPreview.js';

const NOW = new Date('2026-12-23T14:00:00Z');
const compiled = await build({
  entryPoints: [new URL('../src/components/ParkingPricingPreview.jsx', import.meta.url).pathname],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const Preview = module.exports.default;

test('sample dates use the driveway calendar even before midnight in Toronto', () => {
  assert.deepEqual(initialPreviewWindow(NOW), { arrivalDate: '2026-12-24', arrivalTime: '09:00', departureDate: '2026-12-24', departureTime: '17:00' });
  assert.equal(initialPreviewWindow(new Date('2026-12-23T03:00:00Z')).arrivalDate, '2026-12-23');
});

test('disabled prices are preserved while invalid enabled prices block stale quotes', () => {
  const options = sampleRateOptions();
  options.daily.price = '1.001';
  assert.match(validatePreviewRates(options).errors.daily, /two decimal places/);
  options.daily.enabled = false;
  assert.equal(validatePreviewRates(options).tariff.rates.daily, null);
  assert.equal(options.daily.price, '1.001');
  for (const option of Object.values(options)) option.enabled = false;
  const result = validatePreviewRates(options);
  assert.equal(result.tariff, null);
  assert.match(result.message, /at least one/);
});

test('quick monthly dates honor month ends and the autumn extra hour', () => {
  const january = { arrivalDate: '2027-01-31', arrivalTime: '09:00', departureDate: '2027-01-31', departureTime: '17:00' };
  const end = previewDurationEnd(january, 'month');
  assert.equal(end.toISOString(), '2027-02-28T14:00:00.000Z');
  assert.equal(withPreviewDeparture(january, end).departureDate, '2027-02-28');
  const october = { ...january, arrivalDate: '2027-10-15' };
  const tariff = validatePreviewRates(sampleRateOptions()).tariff;
  const result = previewQuote(tariff, withPreviewDeparture(october, previewDurationEnd(october, 'month')));
  assert.equal(result.quote.hours, 745);
  assert.equal(result.quote.totalCents, 28750);
});

test('date errors are actionable and never leave an earlier price displayed', () => {
  const tariff = validatePreviewRates(sampleRateOptions()).tariff;
  for (const fields of [
    { ...initialPreviewWindow(NOW), arrivalDate: '' },
    { ...initialPreviewWindow(NOW), departureTime: '' },
    { ...initialPreviewWindow(NOW), departureTime: '08:00' },
    { ...initialPreviewWindow(NOW), arrivalTime: '09:01' },
    { arrivalDate: '2027-03-14', arrivalTime: '02:30', departureDate: '2027-03-14', departureTime: '05:00' },
    { arrivalDate: '2027-11-07', arrivalTime: '01:30', departureDate: '2027-11-07', departureTime: '05:00' },
  ]) {
    const result = previewQuote(tariff, fields);
    assert.equal(result.quote, null);
    assert.ok(result.error.length > 0);
  }
  const tooLong = previewQuote(tariff, { ...initialPreviewWindow(NOW), departureDate: '2027-02-24' });
  assert.equal(tooLong.code, 'maximum_stay');
  assert.match(tooLong.error, /on or before/);
});

async function withPreview(fn) {
  const dom = new JSDOM('<!doctype html><html><body><div id="test-root"></div></body></html>', {
    url: 'https://preview.example.invalid/pricing-preview.html', pretendToBeVisual: true,
  });
  const saved = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT', 'fetch']
    .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const writes = [];
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document,
    navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (...args) => { writes.push(args); throw new Error('The pricing preview must not call a backend.'); } })) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', ''); this.querySelector('button')?.focus();
  };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const root = createRoot(document.getElementById('test-root'));
  try {
    await act(async () => root.render(React.createElement(Preview, { now: NOW })));
    await fn({ dom, writes });
    assert.equal(writes.length, 0, 'Sample interactions must not contact listing, booking or payment APIs.');
    assert.equal(dom.window.localStorage.length, 0, 'Preview values must not become persistent listing settings.');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}
const input = name => [...document.querySelectorAll('input')].find(element => computeAccessibleName(element) === name);
const button = name => [...document.querySelectorAll('button')].find(element => computeAccessibleName(element) === name);
const change = async (element, value) => act(async () => Simulate.change(element, { target: { value } }));
const toggle = async (unit, checked) => act(async () => Simulate.change(input(`Offer ${unit} parking`), { target: { checked } }));
const click = async element => act(async () => Simulate.click(element));
const total = () => document.querySelector('.ps-pricing-driver .ps-pricing-total strong')?.textContent;

test('Host switches, CAD prices and Driver date controls have accessible names', () => withPreview(async () => {
  assert.deepEqual([...document.querySelectorAll('[role="switch"]')].map(computeAccessibleName), [
    'Offer hourly parking', 'Offer daily parking', 'Offer weekly parking', 'Offer monthly parking',
  ]);
  for (const name of ['Hourly price (CAD)', 'Daily price (CAD)', 'Weekly price (CAD)', 'Monthly price (CAD)',
    'Arrival date', 'Arrival time', 'Departure date', 'Departure time']) assert.ok(input(name), name);
  assert.equal(total(), '$17.25');
  assert.match(document.querySelector('.ps-pricing-preview-notice').textContent, /won’t update your listings/);
}));

test('editing and disabling a Host rate immediately changes the Driver breakdown', () => withPreview(async () => {
  await change(input('Daily price (CAD)'), '12');
  assert.equal(total(), '$13.80');
  await toggle('daily', false);
  assert.equal(input('Daily price (CAD)').disabled, true);
  assert.equal(input('Daily price (CAD)').value, '12');
  assert.equal(total(), '$27.60');
  await toggle('daily', true);
  assert.equal(total(), '$13.80');
}));

test('invalid or absent Host rates clear the total and prevent sample review', () => withPreview(async () => {
  await change(input('Daily price (CAD)'), '');
  const daily = input('Daily price (CAD)');
  assert.equal(daily.getAttribute('aria-invalid'), 'true');
  assert.ok(document.getElementById(daily.getAttribute('aria-describedby')).textContent);
  assert.equal(total(), undefined);
  assert.equal(button('Review sample booking').disabled, true);
  for (const unit of ['hourly', 'daily', 'weekly', 'monthly']) await toggle(unit, false);
  assert.equal(total(), undefined);
  assert.match(document.querySelector('.ps-pricing-quote-error').textContent, /at least one/);
}));

test('monthly-only pricing requires a calendar month and offers an explicit minimum-stay action', () => withPreview(async () => {
  for (const unit of ['hourly', 'daily', 'weekly']) await toggle(unit, false);
  assert.equal(total(), undefined);
  assert.match(document.querySelector('.ps-pricing-quote-error').textContent, /1 calendar month/);
  assert.equal(button('2 hours').disabled, true);
  assert.equal(button('1 day').disabled, true);
  assert.equal(button('1 week').disabled, true);
  await click(button('Use minimum stay'));
  assert.equal(input('Departure date').value, '2027-01-24');
  assert.equal(input('Departure time').value, '09:00');
  assert.equal(total(), '$287.50');
  assert.equal(button('1 month').getAttribute('aria-pressed'), 'true');
}));

test('custom dates and quick choices show the correct mixed price or validation message', () => withPreview(async () => {
  await click(button('1 week'));
  assert.equal(total(), '$86.25');
  await change(input('Departure date'), '2027-01-02');
  assert.equal(total(), '$120.75');
  await change(input('Departure date'), '2026-12-24');
  await change(input('Departure time'), '08:00');
  assert.equal(total(), undefined);
  assert.equal(button('Review sample booking').disabled, true);
  await click(button('2 hours'));
  assert.equal(total(), '$6.90');
}));

test('review uses the displayed quote and exact dates, then restores focus on close', () => withPreview(async () => {
  const trigger = button('Review sample booking');
  trigger.focus();
  await click(trigger);
  const dialog = document.querySelector('dialog');
  assert.ok(dialog.open);
  assert.equal(dialog.querySelector('.ps-pricing-total strong').textContent, '$17.25');
  assert.deepEqual([...dialog.querySelectorAll('time')].map(element => element.dateTime), ['2026-12-24T14:00:00.000Z', '2026-12-24T22:00:00.000Z']);
  assert.match(dialog.textContent, /No reservation or payment will be made/);
  await click(button('Back to pricing preview'));
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.activeElement, trigger);
}));

test('reset restores the example prices and dates after edits', () => withPreview(async () => {
  await change(input('Hourly price (CAD)'), '10');
  await toggle('daily', false);
  await click(button('1 month'));
  await click(button('Reset example'));
  assert.equal(input('Hourly price (CAD)').value, '3.00');
  assert.equal(input('Offer daily parking').checked, true);
  assert.equal(input('Departure date').value, '2026-12-24');
  assert.equal(input('Departure time').value, '17:00');
  assert.equal(total(), '$17.25');
}));

test('minimum calendar date helper matches the date controls for month-end arrivals', () => {
  const options = sampleRateOptions();
  for (const unit of ['hourly', 'daily', 'weekly']) options[unit].enabled = false;
  const tariff = validatePreviewRates(options).tariff;
  const fields = { arrivalDate: '2027-01-31', arrivalTime: '09:00', departureDate: '2027-01-31', departureTime: '17:00' };
  const corrected = withPreviewDeparture(fields, minimumPreviewEnd(tariff, fields));
  assert.equal(corrected.departureDate, '2027-02-28');
  assert.equal(corrected.departureTime, '09:00');
  assert.equal(previewQuote(tariff, corrected).quote.totalCents, 28750);
});
