import React from 'react';
import ParkingRateFields from './ParkingRateFields.jsx';
import {validatePreviewRates,minimumStayLabel} from '../lib/parkingPricingPreview.js';

export default function HostPricingPanel({value,onChange,disabled=false,newListing=false}) {
  const result=validatePreviewRates(value);
  const maximumError=newListing && result.tariff?.rates.hourly>20000 ? 'The hourly price must be no more than $200.' : '';
  return <fieldset className="ps-host-pricing-fields" disabled={disabled}>
    <legend>Pricing &amp; booking options</legend>
    <p>Choose the prices you offer, in CAD per parking spot. Drivers receive the lowest total from your enabled rates.</p>
    <ParkingRateFields value={value} errors={result.errors} onChange={(unit,option)=>onChange({...value,[unit]:option})} />
    {result.message || maximumError ? <p role="alert" className="ps-pricing-field-error">{result.message || maximumError}</p>
      : <p>Minimum stay: <strong>{minimumStayLabel(result.tariff)}</strong>. Each booking reserves the exact arrival and departure shown.</p>}
    <p>Long stays need continuous availability, including overnight. A month ends at the same local time on the corresponding calendar date. No automatic renewal.</p>
  </fieldset>;
}
