// Shared quotation rules for the multi-rate preview and its future server API.
// This module does not reserve parking, authorize payments or read live rates.
import { resolveLocalBookingStart } from '../../api/_booking-local-time.js';

export const PARKING_PRICING_VERSION = 1;
export const PARKING_RATE_UNITS = Object.freeze(['hourly', 'daily', 'weekly', 'monthly']);
const SERVICE_FEE_BASIS_POINTS = 1500;
const QUARTER_MS = 15 * 60 * 1000;
const HOUR_MS = 4 * QUARTER_MS;
const LEGACY_MAX_HOURS = 744;
const MAX_SAFE_CENTS = BigInt(Number.MAX_SAFE_INTEGER);
const formatters = new Map();

export class ParkingPricingError extends RangeError {
  constructor(code, message) {
    super(message);
    this.name = 'ParkingPricingError';
    this.code = code;
  }
}

function fail(code, message) {
  throw new ParkingPricingError(code, message);
}

function moneyCents(value, unit) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    fail('invalid_rate', `Enter a valid ${unit} price in CAD.`);
  }
  const raw = String(value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    fail('invalid_rate', `The ${unit} price must have no more than two decimal places.`);
  }
  const [whole, fraction = ''] = raw.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents < 100n || cents > MAX_SAFE_CENTS) {
    fail('invalid_rate', `The ${unit} price must be at least $1.00 and within the supported amount.`);
  }
  return Number(cents);
}

function freezeTariff(rates) {
  return Object.freeze({
    version: PARKING_PRICING_VERSION,
    currency: 'cad',
    serviceFeeBasisPoints: SERVICE_FEE_BASIS_POINTS,
    rates: Object.freeze(rates),
  });
}

/** CAD inputs are dollars; null/omitted rates are disabled, not zero-priced. */
export function createParkingTariff(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some(key => !PARKING_RATE_UNITS.includes(key))) {
    fail('invalid_rates', 'Choose hourly, daily, weekly or monthly pricing.');
  }
  const rates = Object.fromEntries(PARKING_RATE_UNITS.map(unit => {
    const value = Object.hasOwn(input, unit) ? input[unit] : null;
    return [unit, value == null ? null : moneyCents(value, unit)];
  }));
  if (Object.values(rates).every(value => value === null)) {
    fail('invalid_rates', 'Enable at least one parking price.');
  }
  return freezeTariff(rates);
}

// Persisted snapshots contain integer cents. Never re-read a mutable listing
// when reproducing an accepted quote or calculating its extension.
function readTariff(input) {
  if (!input || input.version !== PARKING_PRICING_VERSION || input.currency !== 'cad'
      || input.serviceFeeBasisPoints !== SERVICE_FEE_BASIS_POINTS
      || !input.rates || typeof input.rates !== 'object' || Array.isArray(input.rates)
      || Object.keys(input.rates).length !== PARKING_RATE_UNITS.length) {
    fail('invalid_tariff', 'A supported parking pricing snapshot is required.');
  }
  const rates = {};
  for (const unit of PARKING_RATE_UNITS) {
    const value = input.rates[unit];
    if (!Object.hasOwn(input.rates, unit)
        || value !== null && (!Number.isSafeInteger(value) || value < 100)) {
      fail('invalid_tariff', 'Parking pricing snapshots must use valid integer cents.');
    }
    rates[unit] = value;
  }
  if (Object.values(rates).every(value => value === null)) {
    fail('invalid_tariff', 'The pricing snapshot has no enabled prices.');
  }
  return freezeTariff(rates);
}

export { readTariff as readParkingTariff };

function instant(value, label) {
  if (value instanceof Date) {
    if (Number.isFinite(value.getTime())) return new Date(value.getTime());
  } else if (typeof value === 'string') {
    // Require an explicit offset. Reject calendar overflow instead of allowing
    // Date to turn February 30 into a different, chargeable reservation.
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
    if (match) {
      const [, y, m, d, h, min, sec = '0'] = match;
      const calendar = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
      const parsed = new Date(value);
      if (Number(y) >= 100 && calendar.getUTCFullYear() === Number(y)
          && calendar.getUTCMonth() + 1 === Number(m) && calendar.getUTCDate() === Number(d)
          && Number(h) < 24 && Number(min) < 60 && Number(sec) < 60
          && Number.isFinite(parsed.getTime())) return parsed;
    }
  }
  fail('invalid_instant', `${label} must be a valid Date or ISO timestamp with an explicit time-zone offset.`);
}

function zoneFormatter(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) {
    fail('invalid_time_zone', 'The verified parking property time zone is required.');
  }
  if (!formatters.has(timeZone)) {
    let formatter;
    try {
      formatter = new Intl.DateTimeFormat('en-US-u-nu-latn', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      });
    } catch {
      fail('invalid_time_zone', 'Choose a valid parking property time zone.');
    }
    if (formatters.size >= 32) formatters.delete(formatters.keys().next().value);
    formatters.set(timeZone, formatter);
  }
  return formatters.get(timeZone);
}

function localParts(date, formatter) {
  return Object.fromEntries(formatter.formatToParts(date)
    .filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
}

function monthEnd(start, timeZone, formatter) {
  const local = localParts(start, formatter);
  const next = new Date(Date.UTC(local.year, local.month, 1));
  const year = next.getUTCFullYear();
  const month = next.getUTCMonth() + 1;
  if (local.year < 100 || year > 9999) fail('unresolvable_month', 'This calendar month is outside the supported range.');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(local.day, lastDay);
  const bookingDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  let anchor;
  try {
    // Reuse the existing gap/fold checks. Sub-quarter minutes, seconds and
    // milliseconds are retained for callers quoting a Book Now instant.
    anchor = resolveLocalBookingStart({
      bookingDate, startHour: local.hour + Math.floor(local.minute / 15) / 4, timeZone,
    });
  } catch (error) {
    fail('unresolvable_month', `Choose another monthly end time: ${error.message}`);
  }
  const end = new Date(anchor.getTime() + local.minute % 15 * 60_000
    + local.second * 1000 + start.getUTCMilliseconds());
  const actual = localParts(end, formatter);
  if (actual.year !== year || actual.month !== month || actual.day !== day
      || actual.hour !== local.hour || actual.minute !== local.minute || actual.second !== local.second
      || end <= start) fail('unresolvable_month', 'The monthly end time cannot be resolved reliably.');
  return end;
}

/** Same local clock time next month, clamped to that month's final day. */
export function parkingCalendarMonthEnd(startsAt, timeZone) {
  return monthEnd(instant(startsAt, 'Arrival'), timeZone, zoneFormatter(timeZone));
}

function context({ tariff, startsAt, timeZone }) {
  const pricing = readTariff(tariff);
  const start = instant(startsAt, 'Arrival');
  const formatter = zoneFormatter(timeZone);
  const monthlyEnds = new Map();
  const getMonthEnd = value => {
    if (!monthlyEnds.has(value)) {
      try {
        monthlyEnds.set(value, monthEnd(new Date(value), timeZone, formatter).getTime());
      } catch (error) {
        if (error.code !== 'unresolvable_month') throw error;
        monthlyEnds.set(value, error);
      }
    }
    return monthlyEnds.get(value);
  };
  const minimumUnit = PARKING_RATE_UNITS.find(unit => pricing.rates[unit] !== null);
  const month = pricing.rates.monthly === null ? null : getMonthEnd(start.getTime());
  if (minimumUnit === 'monthly' && month instanceof Error) throw month;
  const minimumEnd = minimumUnit === 'monthly' ? month
    : start.getTime() + { hourly: 1, daily: 24, weekly: 168 }[minimumUnit] * HOUR_MS;
  const maximumEnd = Math.max(start.getTime() + LEGACY_MAX_HOURS * HOUR_MS,
    typeof month === 'number' ? month : 0);
  return { pricing, start, minimumEnd, maximumEnd, getMonthEnd };
}

export function parkingStayLimits(input) {
  const { start, minimumEnd, maximumEnd } = context(input);
  return Object.freeze({
    startsAt: start.toISOString(),
    minimumEndsAt: new Date(minimumEnd).toISOString(),
    maximumEndsAt: new Date(maximumEnd).toISOString(),
  });
}

function safeCents(value) {
  if (value < 0n || value > MAX_SAFE_CENTS) fail('unsupported_amount', 'The booking amount is outside the supported range.');
  return Number(value);
}

/**
 * Quote one continuous reservation. Rates cap price; they never extend access.
 * Dynamic programming compares every enabled combination, including a partial
 * final cap. Quarter-cent numerators prevent rounding every 15-minute piece.
 */
export function quoteParking({ tariff, startsAt, endsAt, timeZone }) {
  const { pricing, start, minimumEnd, maximumEnd, getMonthEnd } = context({ tariff, startsAt, timeZone });
  const end = instant(endsAt, 'Departure');
  const durationMs = end.getTime() - start.getTime();
  if (durationMs <= 0) fail('invalid_window', 'Departure must be after arrival.');
  if (durationMs % QUARTER_MS !== 0) fail('invalid_increment', 'Choose a stay in 15-minute increments.');
  if (end.getTime() < minimumEnd) fail('minimum_stay', 'The stay is shorter than the shortest enabled booking option.');
  if (end.getTime() > maximumEnd) fail('maximum_stay', 'This stay exceeds the supported single-reservation length.');

  const length = durationMs / QUARTER_MS;
  const best = Array(length + 1).fill(null);
  best[0] = { cost: 0n, unused: 0, pieces: 0 };
  const units = ['monthly', 'weekly', 'daily', 'hourly'];
  for (let from = 0; from < length; from++) {
    if (best[from] === null) continue;
    // Every edge has a positive cost. Once a cap covers the stay, more
    // expensive prefixes cannot improve it or justify another zone lookup.
    if (best[length] !== null && best[from].cost >= best[length].cost) continue;
    for (const unit of units) {
      const rate = pricing.rates[unit];
      if (rate === null) continue;
      const cost = best[from].cost + BigInt(rate) * (unit === 'hourly' ? 1n : 4n);
      if (best[length] !== null && cost > best[length].cost) continue;
      let span = { hourly: 1, daily: 96, weekly: 672 }[unit];
      if (unit === 'monthly') {
        const boundary = getMonthEnd(start.getTime() + from * QUARTER_MS);
        // An ambiguous/nonexistent monthly boundary is not silently shifted.
        // Other explicitly enabled rates remain usable for this reservation.
        if (boundary instanceof Error) continue;
        span = (boundary - start.getTime()) / QUARTER_MS - from;
        if (!Number.isInteger(span) || span <= 0) continue;
      }
      const to = Math.min(length, from + span);
      const unused = Math.max(0, from + span - length);
      const pieces = best[from].pieces + 1;
      const previous = best[to];
      if (previous === null || cost < previous.cost
          || cost === previous.cost && (unused < previous.unused
            || unused === previous.unused && pieces < previous.pieces)) {
        best[to] = { cost, unused, pieces, from, unit };
      }
    }
  }
  if (best[length] === null) fail('unresolvable_month', 'No valid pricing combination covers this stay.');

  const quantities = Object.fromEntries(PARKING_RATE_UNITS.map(unit => [unit, 0]));
  for (let index = length; index > 0; index = best[index].from) quantities[best[index].unit]++;
  const subtotal = (best[length].cost + 2n) / 4n;
  const fee = (subtotal * BigInt(SERVICE_FEE_BASIS_POINTS) + 5000n) / 10000n;
  const breakdown = units.filter(unit => quantities[unit] > 0).map(unit => {
    const quantity = unit === 'hourly' ? quantities[unit] / 4 : quantities[unit];
    const numerator = BigInt(pricing.rates[unit]) * BigInt(quantities[unit]);
    const amount = unit === 'hourly' ? (numerator + 2n) / 4n : numerator;
    return Object.freeze({ unit, quantity, rateCents: pricing.rates[unit], amountCents: safeCents(amount) });
  });
  return Object.freeze({
    pricingVersion: PARKING_PRICING_VERSION,
    currency: 'cad',
    startsAt: start.toISOString(), endsAt: end.toISOString(), timeZone,
    hours: durationMs / HOUR_MS,
    tariff: pricing,
    breakdown: Object.freeze(breakdown),
    subtotalCents: safeCents(subtotal), serviceFeeCents: safeCents(fee), totalCents: safeCents(subtotal + fee),
  });
}

/** Pure quote only: the server must separately verify payment and reserve time. */
export function quoteParkingExtension({ previousQuote, endsAt }) {
  let previous;
  try {
    if (!previousQuote || typeof previousQuote !== 'object') throw new Error('Missing quote.');
    previous = quoteParking(previousQuote);
    for (const key of ['pricingVersion', 'currency', 'subtotalCents', 'serviceFeeCents', 'totalCents']) {
      if (previousQuote[key] !== previous[key]) throw new Error('Inconsistent quote.');
    }
  } catch {
    fail('invalid_previous_quote', 'A valid stored quote is required to price additional time.');
  }
  const end = instant(endsAt, 'New departure');
  if (end <= new Date(previous.endsAt)) fail('invalid_extension', 'The new departure must extend the reservation.');
  const quote = quoteParking({ ...previous, endsAt: end });
  const subtotalCents = quote.subtotalCents - previous.subtotalCents;
  const serviceFeeCents = quote.serviceFeeCents - previous.serviceFeeCents;
  if (subtotalCents < 0 || serviceFeeCents < 0) fail('invalid_extension', 'Additional time cannot reduce the accepted booking amount.');
  const totalCents = subtotalCents + serviceFeeCents;
  return Object.freeze({ quote, subtotalCents, serviceFeeCents, totalCents, requiresPayment: totalCents > 0 });
}
