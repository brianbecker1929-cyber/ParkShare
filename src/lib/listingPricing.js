import { createParkingTariff, readParkingTariff, PARKING_RATE_UNITS, quoteParking, quoteParkingExtension } from './parkingPricing.js';
import { validateHourlyRate, NEW_LISTING_MAX_HOURLY_RATE_CAD } from './listingPrice.js';

// `price` remains a compatibility display amount. The complete, versioned
// tariff is authoritative whenever present; disabled hourly pricing is never
// reconstructed from the display amount.
export function listingTariff(listing) {
  const stored = listing?.pricing_tariff ?? listing?.pricingTariff;
  if (stored != null) {
    return readParkingTariff(stored);
  }
  const rate = validateHourlyRate(listing?.price);
  if (!rate.valid) throw new RangeError(rate.error);
  return createParkingTariff({ hourly: rate.value });
}

export function listingPricingWrite(input, { newListing = false } = {}) {
  const tariff = listingTariff(input);
  if (newListing && tariff.rates.hourly !== null && tariff.rates.hourly > NEW_LISTING_MAX_HOURLY_RATE_CAD * 100) {
    throw new RangeError(`The hourly price must be no more than $${NEW_LISTING_MAX_HOURLY_RATE_CAD}.`);
  }
  return { price: Object.values(tariff.rates).find(value => value !== null) / 100, pricing_tariff: tariff };
}

export function listingRateOptions(listing) {
  const tariff = listing ? listingTariff(listing) : null;
  return Object.fromEntries(PARKING_RATE_UNITS.map(unit => [unit, {
    enabled: tariff ? tariff.rates[unit] !== null : unit === 'hourly',
    price: tariff?.rates[unit] == null ? '' : (tariff.rates[unit] / 100).toFixed(2),
  }]));
}

export function tariffFromOptions(options) {
  return createParkingTariff(Object.fromEntries(PARKING_RATE_UNITS.map(unit => [unit,
    options[unit]?.enabled ? options[unit].price : null])));
}

export function displayListingRate(listing) {
  if (Number.isSafeInteger(listing?.searchQuote?.totalCents) && listing.searchQuote.totalCents >= 0) {
    return {amount:listing.searchQuote.totalCents/100,unit:'stay',suffix:'total'};
  }
  try {
    const tariff = listingTariff(listing);
    const unit = PARKING_RATE_UNITS.find(unit => tariff.rates[unit] !== null);
    return { amount: tariff.rates[unit] / 100, unit, suffix: { hourly:'hr', daily:'day', weekly:'week', monthly:'month' }[unit] };
  } catch { return { amount: Number(listing?.price) || 0, unit: 'hourly', suffix: 'hr' }; }
}

export function pricingLineLabel(line) {
  const noun = { hourly:'hour', daily:'daily price cap', weekly:'weekly price cap', monthly:'calendar month price cap' }[line.unit];
  return `${line.quantity} ${noun}${line.quantity === 1 ? '' : 's'}`;
}

export function listingRateSummary(listing) {
  try {
    const tariff=listingTariff(listing);
    return PARKING_RATE_UNITS.filter(unit=>tariff.rates[unit] !== null).map(unit=>
      `$${(tariff.rates[unit]/100).toFixed(2)}/${{hourly:'hr',daily:'day',weekly:'week',monthly:'month'}[unit]}`).join(' · ');
  } catch {return '';}
}

export function quoteListing(listing, startsAt, endsAt) {
  return quoteParking({ tariff: listingTariff(listing), startsAt, endsAt,
    timeZone: listing.time_zone || listing.timeZone });
}

export function sameTariff(left, right) {
  try {
    const a = listingTariff({pricing_tariff:left}), b = listingTariff({pricing_tariff:right});
    return PARKING_RATE_UNITS.every(unit => a.rates[unit] === b.rates[unit]);
  } catch { return false; }
}

// Never reconstruct a historic tariff from a Host's newly edited prices.
// Legacy reservations retain the established hourly-extension path.
export function quoteBookingExtension(booking, listing, current, endsAt) {
  if (!booking.pricing_quote) return null;
  const previous = booking.pricing_quote;
  if (Math.abs(new Date(previous.endsAt) - current.end) > 1
      || Math.abs(new Date(previous.startsAt) - current.start) > 1
      || previous.hours !== Number(booking.hours)) throw new RangeError('The saved booking price needs support review.');
  return quoteParkingExtension({previousQuote:previous, endsAt});
}

export function quoteLegacyExtension(booking, extensions, addedHours) {
  const appliedHours = extensions.filter(row => row.application_state !== 'rejected')
    .reduce((sum,row) => sum + Number(row.added_hours),0);
  const originalHours = Number(booking.hours) - appliedHours;
  const originalSubtotal = Math.round(Number(booking.subtotal) * 100);
  const hourlyCents = Math.round(originalSubtotal / originalHours);
  if (booking.subtotal == null || originalHours < 1 || !Number.isFinite(originalHours)
      || !Number.isSafeInteger(hourlyCents) || hourlyCents < 100
      || Math.round(hourlyCents * originalHours) !== originalSubtotal) {
    throw new RangeError('This older booking needs support review before adding time.');
  }
  if (Number(booking.hours) + addedHours > 744) throw new RangeError('This extension exceeds the supported booking length.');
  const subtotalCents = Math.round(hourlyCents * addedHours);
  const serviceFeeCents = Math.round(subtotalCents * 0.15);
  return {subtotalCents,serviceFeeCents,totalCents:subtotalCents+serviceFeeCents};
}
