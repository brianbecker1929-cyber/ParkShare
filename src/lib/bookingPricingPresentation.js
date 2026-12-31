import {readParkingTariff, PARKING_PRICING_VERSION} from './parkingPricing.js';
import {pricingLineLabel} from './listingPricing.js';

const cents = value => Number.isSafeInteger(value) && value >= 0;
export const formatParkingCents = value => `$${(value / 100).toFixed(2)} CAD`;

// Read a saved receipt, never today's Host prices. Invalid/missing historic
// snapshots simply retain the existing recorded-charge display.
export function savedPricingReceipt(quote, expectedTotalCents) {
  try {
    if (!quote || quote.pricingVersion !== PARKING_PRICING_VERSION || quote.currency !== 'cad'
        || ![quote.subtotalCents,quote.serviceFeeCents,quote.totalCents].every(cents)
        || quote.totalCents !== quote.subtotalCents + quote.serviceFeeCents
        || expectedTotalCents !== undefined && quote.totalCents !== expectedTotalCents
        || quote.serviceFeeCents !== Number((BigInt(quote.subtotalCents)*1500n+5000n)/10000n)
        || !Array.isArray(quote.breakdown) || !quote.breakdown.length || quote.breakdown.length > 4) return null;
    const tariff = readParkingTariff(quote.tariff), units = new Set();
    const rows = quote.breakdown.map(line => {
      if (units.has(line.unit) || !Number.isSafeInteger(line.rateCents) || line.rateCents < 100 || tariff.rates[line.unit] !== line.rateCents || !cents(line.amountCents)
          || !Number.isFinite(line.quantity) || line.quantity <= 0
          || !Number.isSafeInteger(line.quantity * (line.unit === 'hourly' ? 4 : 1))) throw new Error('Invalid pricing line');
      const numerator = BigInt(line.rateCents) * BigInt(line.quantity * (line.unit === 'hourly' ? 4 : 1));
      if (BigInt(line.amountCents) !== (line.unit === 'hourly' ? (numerator + 2n)/4n : numerator)) throw new Error('Invalid pricing amount');
      units.add(line.unit);
      return {label:pricingLineLabel(line),amountCents:line.amountCents};
    });
    if (rows.reduce((sum,line)=>sum+line.amountCents,0) !== quote.subtotalCents) return null;
    return {rows,subtotalCents:quote.subtotalCents,serviceFeeCents:quote.serviceFeeCents,totalCents:quote.totalCents};
  } catch {return null;}
}

export function bookingPricingSummary(booking) {
  const charged = booking.charged_total ?? booking.total;
  if (charged == null || booking.total == null) return null;
  const totalCents = Math.round(Number(charged)*100), originalPaymentCents = Math.round(Number(booking.total)*100);
  const current = savedPricingReceipt(booking.pricing_quote,totalCents);
  if (!current || !cents(originalPaymentCents) || originalPaymentCents > totalCents) return null;
  return {current,original:savedPricingReceipt(booking.accepted_pricing_quote,originalPaymentCents),
    extended:booking.pricing_quote.hours !== booking.accepted_pricing_quote?.hours,
    originalPaymentCents,addedPaymentCents:totalCents-originalPaymentCents};
}
