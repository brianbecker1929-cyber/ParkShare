import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBookingAmounts } from '../api/_booking-rules.js';
import {
  createParkingTariff, parkingCalendarMonthEnd, parkingStayLimits,
  quoteParking, quoteParkingExtension,
} from '../src/lib/parkingPricing.js';

const START = '2027-01-15T14:00:00.000Z';
const ZONE = 'America/Toronto';
const RATES = { hourly: '3.00', daily: '15.00', weekly: '75.00', monthly: '250.00' };
const after = (hours, start = START) => new Date(new Date(start).getTime() + hours * 3600_000);
const quote = (hours, rates = RATES, start = START, timeZone = ZONE) => quoteParking({
  tariff: createParkingTariff(rates), startsAt: start, endsAt: after(hours, start), timeZone,
});
const errorCode = code => error => error.code === code;

test('tariffs validate CAD amounts and distinguish disabled rates from free parking', () => {
  const tariff = createParkingTariff({ hourly: '1.01', monthly: '250' });
  assert.deepEqual(tariff.rates, { hourly: 101, daily: null, weekly: null, monthly: 25000 });
  assert.equal(tariff.serviceFeeBasisPoints, 1500);
  for (const value of [0, -1, '0.99', '1.001', '1e2', '+1', '$3', true, {}, NaN, Infinity, '']) {
    assert.throws(() => createParkingTariff({ hourly: value }), errorCode('invalid_rate'));
  }
  for (const input of [null, [], {}, { daily: null }, { weekly: undefined }, { hour: 3 }]) {
    assert.throws(() => createParkingTariff(input), errorCode('invalid_rates'));
  }
  assert.throws(() => createParkingTariff({ hourly: '90071992547409.92' }), errorCode('invalid_rate'));
});

test('an accepted tariff is detached from later Host edits and survives JSON storage', () => {
  const input = { ...RATES };
  const tariff = createParkingTariff(input);
  input.daily = '100';
  assert.equal(tariff.rates.daily, 1500);
  assert.throws(() => { tariff.rates.daily = 10000; }, TypeError);
  const result = quoteParking({ tariff: JSON.parse(JSON.stringify(tariff)), startsAt: START, endsAt: after(8), timeZone: ZONE });
  assert.equal(result.subtotalCents, 1500);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.throws(() => { result.breakdown[0].amountCents = 1; }, TypeError);
});

test('the five agreed pricing examples include the service fee exactly', async t => {
  for (const [hours, subtotalCents, serviceFeeCents, totalCents] of [
    [2, 600, 90, 690], [8, 1500, 225, 1725], [168, 7500, 1125, 8625],
    [216, 10500, 1575, 12075], [744, 25000, 3750, 28750],
  ]) await t.test(`${hours} hours`, () => {
    const result = quote(hours);
    assert.equal(result.subtotalCents, subtotalCents);
    assert.equal(result.serviceFeeCents, serviceFeeCents);
    assert.equal(result.totalCents, totalCents);
    assert.equal(result.endsAt, after(hours).toISOString());
    assert.equal(result.breakdown.reduce((sum, line) => sum + line.amountCents, 0), subtotalCents);
  });
});

test('mixed stays show the rates actually used and never grant additional access', () => {
  const result = quote(216);
  assert.deepEqual(result.breakdown.map(({ unit, quantity, amountCents }) => ({ unit, quantity, amountCents })), [
    { unit: 'weekly', quantity: 1, amountCents: 7500 },
    { unit: 'daily', quantity: 2, amountCents: 3000 },
  ]);
  const capped = quote(8);
  assert.equal(capped.breakdown[0].unit, 'daily');
  assert.equal(capped.hours, 8);
  assert.equal(capped.endsAt, after(8).toISOString());
});

test('compares combinations instead of always choosing the longest rate first', () => {
  assert.equal(quote(168, { hourly: 3, daily: 5, weekly: 75 }).subtotalCents, 3500);
  assert.equal(quote(25, { hourly: 1, daily: 20 }).subtotalCents, 2100);
  assert.equal(quote(5, { hourly: 3, daily: 15, monthly: 10 }).subtotalCents, 1000);
  const tie = quote(2, { hourly: 3, daily: 6 });
  assert.equal(tie.breakdown[0].unit, 'hourly');
});

test('hourly-only quotes preserve existing totals and round fractional hours only once', () => {
  for (const rate of [1, 1.01, 1.07, 3, 12.35, 200]) {
    for (const hours of [1, 1.25, 1.5, 1.75, 2.25, 25, 168, 744]) {
      const expected = calculateBookingAmounts(rate, hours);
      const actual = quote(hours, { hourly: rate });
      for (const key of ['subtotalCents', 'serviceFeeCents', 'totalCents']) assert.equal(actual[key], expected[key]);
    }
  }
  assert.equal(quote(1.25, { hourly: 1.01 }).subtotalCents, 126);
});

test('the shortest enabled option controls minimum stay, independently of discounts', () => {
  assert.throws(() => quote(0.75), errorCode('minimum_stay'));
  assert.throws(() => quote(23.75, { daily: 15, monthly: 250 }), errorCode('minimum_stay'));
  assert.equal(quote(24, { daily: 15 }).subtotalCents, 1500);
  assert.throws(() => quote(167.75, { weekly: 75 }), errorCode('minimum_stay'));
  assert.equal(quote(168, { weekly: 75 }).subtotalCents, 7500);
  assert.throws(() => quote(743.75, { monthly: 250 }), errorCode('minimum_stay'));
  assert.equal(quote(744, { monthly: 250 }).subtotalCents, 25000);
  const limits = parkingStayLimits({ tariff: createParkingTariff({ monthly: 250 }), startsAt: START, timeZone: ZONE });
  assert.equal(limits.minimumEndsAt, '2027-02-15T14:00:00.000Z');
});

test('quotes reject malformed intervals, implicit time zones and unsupported snapshots', () => {
  for (const [endsAt, code] of [[after(-1), 'invalid_window'], [START, 'invalid_window'],
    [after(1.1), 'invalid_increment'], ['2027-02-30T14:00:00Z', 'invalid_instant'],
    ['2027-01-15T15:00:00', 'invalid_instant'], [0, 'invalid_instant'], [new Date(NaN), 'invalid_instant']]) {
    assert.throws(() => quoteParking({ tariff: createParkingTariff(RATES), startsAt: START, endsAt, timeZone: ZONE }), errorCode(code));
  }
  for (const timeZone of ['', undefined, 'Bad/Timezone']) {
    assert.throws(() => quoteParking({ tariff: createParkingTariff(RATES), startsAt: START,
      endsAt: after(2), timeZone }), errorCode('invalid_time_zone'));
  }
  const base = createParkingTariff(RATES);
  for (const tariff of [{ ...base, version: 2 }, { ...base, currency: 'usd' },
    { ...base, serviceFeeBasisPoints: 0 }, { ...base, rates: { ...base.rates, hourly: 100.1 } },
    { ...base, rates: { ...base.rates, hourly: undefined } },
    { ...base, rates: { hourly: null, daily: null, weekly: null, monthly: null } }]) {
    assert.throws(() => quoteParking({ tariff, startsAt: START, endsAt: after(2), timeZone: ZONE }), errorCode('invalid_tariff'));
  }
});

test('calendar months clamp month-end dates and retain property-local time across clock changes', () => {
  const cases = [
    ['2027-01-31T14:00:00Z', ZONE, '2027-02-28T14:00:00.000Z'],
    ['2028-01-31T14:00:00Z', ZONE, '2028-02-29T14:00:00.000Z'],
    ['2027-12-31T14:00:00Z', ZONE, '2028-01-31T14:00:00.000Z'],
    ['2027-02-15T14:00:00Z', ZONE, '2027-03-15T13:00:00.000Z'],
    ['2027-10-15T13:00:00Z', ZONE, '2027-11-15T14:00:00.000Z'],
    ['2027-10-15T11:30:00Z', 'America/St_Johns', '2027-11-15T12:30:00.000Z'],
    ['2027-09-14T22:30:00Z', 'Australia/Lord_Howe', '2027-10-14T22:00:00.000Z'],
    ['2027-01-15T14:17:42.123Z', ZONE, '2027-02-15T14:17:42.123Z'],
    ['2027-01-15T09:00:00-05:00', ZONE, '2027-02-15T14:00:00.000Z'],
  ];
  for (const [start, timeZone, expected] of cases) {
    assert.equal(parkingCalendarMonthEnd(start, timeZone).toISOString(), expected);
    const result = quoteParking({ tariff: createParkingTariff({ monthly: 250 }), startsAt: start, endsAt: expected, timeZone });
    assert.equal(result.subtotalCents, 25000);
  }
});

test('nonexistent and ambiguous monthly end times require an explicit different choice', () => {
  for (const start of ['2027-02-14T07:30:00Z', '2027-10-07T05:30:00Z']) {
    assert.throws(() => parkingCalendarMonthEnd(start, ZONE), errorCode('unresolvable_month'));
    assert.throws(() => parkingStayLimits({ tariff: createParkingTariff({ monthly: 250 }), startsAt: start, timeZone: ZONE }), errorCode('unresolvable_month'));
    assert.equal(quote(1, { hourly: 3, monthly: 250 }, start).subtotalCents, 300);
  }
});

test('a 745-hour autumn calendar month is valid without opening unlimited long stays', () => {
  const start = '2027-10-15T13:00:00Z';
  assert.equal(quote(745, { monthly: 250 }, start).subtotalCents, 25000);
  assert.throws(() => quote(745.25, RATES, start), errorCode('maximum_stay'));
  assert.throws(() => quote(744.25, { hourly: 3 }, start), errorCode('maximum_stay'));
  assert.throws(() => quote(24 * 62, RATES), errorCode('maximum_stay'));
});

test('calendar months combine with daily prices without assuming every month is 30 days', () => {
  assert.equal(quote(744, RATES, '2027-01-31T14:00:00Z').subtotalCents, 29500);
  assert.equal(quote(744, RATES, '2027-01-30T14:00:00Z').subtotalCents, 28000);
  const february = quote(672, { monthly: 250 }, '2027-01-31T14:00:00Z');
  assert.equal(february.hours, 672);
  assert.equal(february.subtotalCents, 25000);
});

test('property time rather than the process time zone controls monthly quotations', () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Tokyo';
    const first = quote(744);
    process.env.TZ = 'Pacific/Honolulu';
    assert.deepEqual(quote(744), first);
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('unrepresentable payment totals fail without floating-point money overflow', () => {
  assert.throws(() => quote(1, { hourly: '90071992547409.91' }), errorCode('unsupported_amount'));
  assert.equal(quote(8, { hourly: 3, daily: '90071992547409.91' }).subtotalCents, 2400);
});

test('additional time inside an accepted cap costs zero and still has its own exact end', () => {
  const previousQuote = quote(8);
  const extension = quoteParkingExtension({ previousQuote, endsAt: after(10) });
  assert.equal(extension.totalCents, 0);
  assert.equal(extension.requiresPayment, false);
  assert.equal(extension.quote.endsAt, after(10).toISOString());
  assert.equal(previousQuote.endsAt, after(8).toISOString());
});

test('paid extensions use the original tariff and only collect the difference', () => {
  const originalRates = { ...RATES };
  const previousQuote = quote(8, originalRates);
  originalRates.daily = 100;
  const extension = quoteParkingExtension({ previousQuote, endsAt: after(26) });
  assert.equal(extension.subtotalCents, 600);
  assert.equal(extension.serviceFeeCents, 90);
  assert.equal(extension.totalCents, 690);
  assert.equal(extension.requiresPayment, true);
  assert.equal(extension.quote.totalCents, previousQuote.totalCents + extension.totalCents);
});

test('extension fee rounding preserves the cumulative quoted total', () => {
  const previousQuote = quote(1.5, { hourly: 1 });
  const extension = quoteParkingExtension({ previousQuote, endsAt: after(1.75) });
  assert.equal(extension.subtotalCents, 25);
  assert.equal(extension.serviceFeeCents, 3);
  assert.equal(extension.totalCents, 28);
  assert.equal(previousQuote.totalCents + extension.totalCents, extension.quote.totalCents);
});

test('extensions reject altered money, unsupported previous quotes and nonextensions', () => {
  const previousQuote = quote(8);
  for (const bad of [null, { ...previousQuote, subtotalCents: 1 }, { ...previousQuote, totalCents: 1 },
    { ...previousQuote, pricingVersion: 2 }, { ...previousQuote, tariff: { ...previousQuote.tariff, serviceFeeBasisPoints: 0 } }]) {
    assert.throws(() => quoteParkingExtension({ previousQuote: bad, endsAt: after(10) }), errorCode('invalid_previous_quote'));
  }
  for (const hours of [7, 8]) {
    assert.throws(() => quoteParkingExtension({ previousQuote, endsAt: after(hours) }), errorCode('invalid_extension'));
  }
});

// Independent oracle: enumerate counts of fixed-length packages and charge
// the remaining time hourly. This does not use the implementation's graph.
function exhaustiveSubtotal(hours, rates) {
  let lowest = Infinity;
  for (let weeks = 0; weeks <= (rates.weekly == null ? 0 : Math.ceil(hours / 168)); weeks++) {
    for (let days = 0; days <= (rates.daily == null ? 0 : Math.ceil(hours / 24)); days++) {
      const remaining = Math.max(0, hours - weeks * 168 - days * 24);
      const cents = weeks * (rates.weekly || 0) * 100 + days * (rates.daily || 0) * 100
        + Math.round(Math.round(rates.hourly * 100) * remaining);
      lowest = Math.min(lowest, cents);
    }
  }
  return lowest;
}

test('cheapest totals agree with independent exhaustive package combinations', () => {
  let seed = 123456;
  const next = max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % max; };
  for (let index = 0; index < 80; index++) {
    const hours = (4 + next(2973)) / 4;
    const rates = { hourly: (100 + next(1901)) / 100,
      daily: index % 3 ? 1 + next(100) : null, weekly: index % 4 ? 1 + next(500) : null };
    const result = quote(hours, rates);
    assert.equal(result.subtotalCents, exhaustiveSubtotal(hours, rates), JSON.stringify({ hours, rates }));
    assert.equal(result.breakdown.reduce((sum, line) => sum + line.amountCents, 0), result.subtotalCents);
  }
});

test('longer stays never become cheaper at a cap or month boundary', () => {
  for (const start of [START, '2027-01-31T14:00:00Z', '2027-02-15T14:00:00Z']) {
    let previous = 0;
    for (const hours of [1, 4.75, 5, 5.25, 24, 24.25, 167.75, 168, 168.25, 671, 672, 672.25, 720, 744]) {
      const result = quote(hours, RATES, start);
      assert.ok(result.subtotalCents >= previous, `${start}: ${hours} hours`);
      previous = result.subtotalCents;
    }
  }
});
