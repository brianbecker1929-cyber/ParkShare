import {quoteListing, displayListingRate} from './listingPricing.js';
import {endHourForDate} from './parkingBookingSelection.js';
import {validateScheduledBooking} from './scheduledBooking.js';

// These are wall-clock values, interpreted separately in each property's
// verified zone. Never parse datetime-local with the travelling device's zone.
export function parkingSearchSelection({arrival = '', departure = ''} = {}) {
  const parse = value => {
    const match = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):(00|15|30|45)$/.exec(value);
    if (!match) throw new RangeError('Choose arrival and departure times in 15-minute increments.');
    const date = new Date(`${match[1]}T00:00:00Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== match[1]) throw new RangeError('Choose valid calendar dates.');
    return {date:match[1], hour:Number(match[2]) + Number(match[3])/60};
  };
  const start = parse(arrival), end = parse(departure);
  const endHour = endHourForDate(start.date, end.date, end.hour);
  if (endHour <= start.hour) throw new RangeError('Departure must be after arrival.');
  if (endHour - start.hour > 745) throw new RangeError('Choose a stay of up to one calendar month.');
  return {bookingDate:start.date, startHour:start.hour, endHour};
}

export function searchParkingQuote(listing, period) {
  if (!period) return {quote:null,error:''};
  try {
    const selection = parkingSearchSelection(period);
    const validated = validateScheduledBooking({...selection,timeZone:listing.time_zone || listing.timeZone,maximumHours:745});
    if (validated.error) throw new RangeError(validated.error);
    return {quote:quoteListing(listing,validated.window.start,validated.window.end),error:''};
  } catch (error) {
    return {quote:null,error:error.code === 'minimum_stay'
      ? `Choose at least one ${displayListingRate(listing).suffix} for this driveway.` : error.message};
  }
}

// Unquoted listings remain discoverable but can never look cheaper than a
// verified total. Equal totals retain the existing deterministic list order.
export function compareSearchParkingTotals(left, right) {
  const total = listing => Number.isSafeInteger(listing.searchQuote?.totalCents)
    ? listing.searchQuote.totalCents : Infinity;
  return total(left) === total(right) ? 0 : total(left) < total(right) ? -1 : 1;
}
