import React from 'react';
import {formatParkingCents} from '../lib/bookingPricingPresentation.js';

function ReceiptRows({receipt}) {
  return <dl>{[...receipt.rows,{label:'Service fee (15%)',amountCents:receipt.serviceFeeCents}].map(row=>
    <div key={row.label}><dt>{row.label}</dt><dd>{formatParkingCents(row.amountCents)}</dd></div>)}</dl>;
}
export default function BookingPricingDetails({pricing,host = false}) {
  if (!pricing) return null;
  return <details className="ps-booking-pricing">
    <summary>View saved price breakdown</summary>
    <strong>Current reservation price</strong>
    <ReceiptRows receipt={pricing.current} />
    {pricing.original && pricing.extended && <>
      <dl><div><dt>Original payment</dt><dd>{formatParkingCents(pricing.originalPaymentCents)}</dd></div>
      <div><dt>Added time charges</dt><dd>{formatParkingCents(pricing.addedPaymentCents)}</dd></div></dl>
      <details><summary>Original booking price</summary><ReceiptRows receipt={pricing.original} /></details>
    </>}
    <p>Price caps do not extend access beyond the reserved departure. Charges shown are before any refunds.{host ? ' Driver charges are not your payout.' : ' See Transactions for refunds.'}</p>
  </details>;
}
