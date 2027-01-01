import React from 'react';
import {listingTariff} from '../lib/listingPricing.js';
import {getListingSpotLayout} from '../lib/listingSpotLayout.js';

const RATES = [
  ['hourly', 'Hourly', 'hour'],
  ['daily', 'Daily', 'day'],
  ['weekly', 'Weekly', 'week'],
  ['monthly', 'Monthly', 'month'],
];
const cad = value => new Intl.NumberFormat('en-CA', {
  style: 'currency', currency: 'CAD', minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2,
}).format(value);

// Prices are the Host's configured tariff, not a reconstructed quote. The
// existing booking panel remains authoritative for the selected time and fee.
export function ListingRatesOverview({listing}) {
  let tariff;
  try { tariff = listingTariff(listing); } catch { tariff = null; }
  const enabled = tariff ? RATES.filter(([unit]) => tariff.rates[unit] !== null) : [];
  return <section className="ps-listing-overview-rates" aria-label="Host booking prices">
    <h3>Host prices · CAD</h3>
    {enabled.length ? <>
      <dl>{enabled.map(([unit, label, suffix]) => <div key={unit}>
        <dt>{label}</dt><dd>{cad(tariff.rates[unit] / 100)}<span>/{suffix}</span></dd>
      </div>)}</dl>
      <p>Host rates before the service fee. See the booking total for the full price.</p>
    </> : <p>Host prices are unavailable right now.</p>}
  </section>;
}

// This is a read-only presentation of public Host flags and permanent spot
// indexes. It never implies current availability or supplies checkout choices.
export function ListingParkingLayoutOverview({listing}) {
  const layout = getListingSpotLayout(listing);
  const columns = layout.length === 1 ? 1 : 2;
  const rows = Math.max(1, Math.ceil(layout.length / columns));
  const left = 270, top = 268, pavedWidth = 524, pavedHeight = 870, gap = 20;
  const bayWidth = (pavedWidth - gap * (columns - 1)) / columns;
  const bayHeight = (pavedHeight - gap * (rows - 1)) / rows;
  const summary = layout.map(spot => `Spot ${spot.label}: ${spot.forRent ? 'offered for rent' : 'private'}`).join('; ');
  return <section className="ps-listing-overview-layout" aria-label="Host parking layout">
    <h3>Parking layout</h3>
    {layout.length ? <>
      <svg className="ps-listing-layout-art" viewBox="0 0 1065 1477" role="img"
        aria-label={`Illustrated parking layout. ${summary}`} preserveAspectRatio="xMidYMid meet">
        <title>Illustrated Host parking layout</title>
        <image href="/driveway-template.png" x="0" y="0" width="1065" height="1477"/>
        {layout.map((spot, index) => {
          const x = left + index % columns * (bayWidth + gap);
          const y = top + Math.floor(index / columns) * (bayHeight + gap);
          const middle = x + bayWidth / 2;
          return <g key={spot.label} className={`ps-listing-layout-bay${spot.forRent ? ' is-offered' : ' is-private'}`}>
            <rect x={x} y={y} width={bayWidth} height={bayHeight} rx="8" fill={spot.forRent ? '#FFC107' : '#BBC1C4'} fillOpacity={spot.forRent ? '.64' : '.88'} stroke="#0E1B2E" strokeWidth="5"/>
            <text x={middle} y={y + Math.min(54, bayHeight * .24)} textAnchor="middle" fill="#0E1B2E" fontWeight="800" fontSize={rows > 2 ? 38 : 46}>Spot {spot.label}</text>
            <text x={middle} y={y + bayHeight - Math.min(26, bayHeight * .14)} textAnchor="middle" fill="#0E1B2E" fontWeight="700" fontSize={rows > 2 ? 26 : 29}>{spot.forRent ? 'FOR RENT' : 'PRIVATE'}</text>
          </g>;
        })}
      </svg>
      <ul className="ps-listing-layout-key">{layout.map(spot => <li key={spot.label} className={spot.forRent ? 'is-offered' : 'is-private'}>
        <strong>Spot {spot.label}</strong><span>{spot.forRent ? 'Offered for rent' : 'Private'}</span>
      </li>)}</ul>
      <p>Illustrated positions based on the Host’s configured spots. Use the booking controls to check availability for your time.</p>
    </> : <p>No parking spots are configured for this listing.</p>}
  </section>;
}
