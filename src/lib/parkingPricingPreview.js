import { resolveLocalBookingStart } from '../../api/_booking-local-time.js';
import { createParkingTariff, parkingCalendarMonthEnd, parkingStayLimits, quoteParking } from './parkingPricing.js';

export const PREVIEW_TIME_ZONE = 'America/Toronto';
export const RATE_OPTIONS = Object.freeze([
  { unit: 'hourly', label: 'Hourly', suffix: 'hour', description: 'For quick stops and shorter stays.' },
  { unit: 'daily', label: 'Daily', suffix: 'day', description: 'A price cap for up to 24 hours.' },
  { unit: 'weekly', label: 'Weekly', suffix: 'week', description: 'A price cap for up to 7 days.' },
  { unit: 'monthly', label: 'Monthly', suffix: 'month', description: 'One calendar month, with exact dates.' },
]);
export const PREVIEW_DURATIONS = Object.freeze([
  { id: 'hours', label: '2 hours', hours: 2 },
  { id: 'day', label: '1 day', hours: 24 },
  { id: 'week', label: '1 week', hours: 168 },
  { id: 'month', label: '1 month' },
]);
const moneyFormatter = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: PREVIEW_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: PREVIEW_TIME_ZONE, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

export const previewMoney = cents => moneyFormatter.format(cents / 100);
export const previewDate = instant => dateFormatter.format(new Date(instant));

export function sampleRateOptions() {
  return Object.fromEntries(['3.00', '15.00', '75.00', '250.00']
    .map((price, index) => [RATE_OPTIONS[index].unit, { enabled: true, price }]));
}

function dateFields(instant) {
  const p = Object.fromEntries(partsFormatter.formatToParts(instant)
    .filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export function initialPreviewWindow(now = new Date()) {
  const today = dateFields(now).date;
  const tomorrow = new Date(`${today}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const date = tomorrow.toISOString().slice(0, 10);
  return { arrivalDate: date, arrivalTime: '09:00', departureDate: date, departureTime: '17:00' };
}

export function validatePreviewRates(options) {
  const errors = {}, values = {};
  for (const { unit } of RATE_OPTIONS) {
    values[unit] = options[unit].enabled ? options[unit].price : null;
    if (!options[unit].enabled) continue;
    if (typeof values[unit] === 'string' && !values[unit].trim()) {
      errors[unit] = `Enter a ${unit} price in CAD.`;
      continue;
    }
    try { createParkingTariff({ [unit]: values[unit] }); }
    catch (error) { errors[unit] = error.message; }
  }
  if (Object.keys(errors).length) return { tariff: null, errors, message: 'Enter a valid price for each enabled option.' };
  try { return { tariff: createParkingTariff(values), errors, message: '' }; }
  catch { return { tariff: null, errors, message: 'Turn on at least one booking option and set its price.' }; }
}

export function previewArrival(fields) {
  if (!fields.arrivalDate || !fields.arrivalTime) throw new RangeError('Choose an arrival date and time.');
  return resolveSelection(fields.arrivalDate, fields.arrivalTime);
}

function resolveSelection(date, time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) || Number(time.slice(3)) % 15 !== 0) {
    throw new RangeError('Choose a time in 15-minute increments.');
  }
  return resolveLocalBookingStart({
    bookingDate: date, startHour: Number(time.slice(0, 2)) + Number(time.slice(3)) / 60,
    timeZone: PREVIEW_TIME_ZONE,
  });
}

export function previewDurationEnd(fields, durationId) {
  const start = previewArrival(fields);
  const duration = PREVIEW_DURATIONS.find(item => item.id === durationId);
  if (!duration) throw new RangeError('Choose a supported booking length.');
  return duration.id === 'month' ? parkingCalendarMonthEnd(start, PREVIEW_TIME_ZONE)
    : new Date(start.getTime() + duration.hours * 3600_000);
}

export function withPreviewDeparture(fields, end) {
  const next = dateFields(end);
  return { ...fields, departureDate: next.date, departureTime: next.time };
}

export function previewQuote(tariff, fields) {
  if (!tariff) return { quote: null, error: '', code: '' };
  try {
    const startsAt = previewArrival(fields);
    if (!fields.departureDate || !fields.departureTime) throw new RangeError('Choose a departure date and time.');
    const endsAt = resolveSelection(fields.departureDate, fields.departureTime);
    return { quote: quoteParking({ tariff, startsAt, endsAt, timeZone: PREVIEW_TIME_ZONE }), error: '', code: '' };
  } catch (error) {
    let message = error.message;
    if (error.code === 'minimum_stay') message = `This Host offers a minimum stay of ${minimumStayLabel(tariff)}. Choose a longer stay.`;
    if (error.code === 'maximum_stay') {
      const limits = parkingStayLimits({ tariff, startsAt: previewArrival(fields), timeZone: PREVIEW_TIME_ZONE });
      message = `Choose a departure on or before ${previewDate(limits.maximumEndsAt)}.`;
    }
    return { quote: null, error: message, code: error.code || 'invalid_selection' };
  }
}

export function minimumStayLabel(tariff) {
  if (!tariff) return '';
  return tariff.rates.hourly !== null ? '1 hour' : tariff.rates.daily !== null ? '24 hours'
    : tariff.rates.weekly !== null ? '7 days' : '1 calendar month';
}

export function minimumPreviewEnd(tariff, fields) {
  return new Date(parkingStayLimits({ tariff, startsAt: previewArrival(fields), timeZone: PREVIEW_TIME_ZONE }).minimumEndsAt);
}

export function previewDurationChoices(tariff, fields) {
  return PREVIEW_DURATIONS.map(duration => {
    try {
      const end = previewDurationEnd(fields, duration.id);
      const next = withPreviewDeparture(fields, end);
      return { ...duration, next, selected: next.departureDate === fields.departureDate && next.departureTime === fields.departureTime,
        disabled: !tariff || !previewQuote(tariff, next).quote };
    } catch { return { ...duration, disabled: true, selected: false }; }
  });
}

export function pricingLineLabel(line) {
  if (line.unit === 'hourly') return `${line.quantity} ${line.quantity === 1 ? 'hour' : 'hours'} at ${previewMoney(line.rateCents)}/hour`;
  const label = RATE_OPTIONS.find(option => option.unit === line.unit).label;
  return `${label} rate${line.quantity === 1 ? '' : ` × ${line.quantity}`}`;
}

export function previewStayLabel(quote) {
  const days = Math.floor(quote.hours / 24), hours = quote.hours % 24;
  const pieces = [];
  if (days) pieces.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  if (hours) pieces.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  return pieces.join(', ');
}
