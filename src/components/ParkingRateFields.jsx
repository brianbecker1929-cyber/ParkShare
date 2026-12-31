import React, { useId } from 'react';
import { RATE_OPTIONS } from '../lib/parkingPricingPreview.js';

export default function ParkingRateFields({ value, errors, onChange }) {
  const prefix = useId();
  return <div className="ps-pricing-rates">
    {RATE_OPTIONS.map(({ unit, label, suffix, description }) => {
      const option = value[unit], inputId = `${prefix}-${unit}`, errorId = `${inputId}-error`;
      return <section className={`ps-pricing-rate ${option.enabled ? 'is-enabled' : ''}`} key={unit} aria-label={`${label} pricing`}>
        <label className="ps-pricing-rate-toggle">
          <span>{label}</span>
          <input type="checkbox" role="switch" checked={option.enabled} aria-label={`Offer ${unit} parking`}
            onChange={event => onChange(unit, { ...option, enabled: event.target.checked })} />
          <span className="ps-pricing-switch" aria-hidden="true" />
        </label>
        <p className="ps-pricing-rate-description">{description}</p>
        <label htmlFor={inputId} className="ps-pricing-field-label">{label} price (CAD)</label>
        <div className="ps-pricing-money-input">
          <span aria-hidden="true">$</span>
          <input id={inputId} type="text" inputMode="decimal" autoComplete="off" maxLength={18}
            value={option.price} disabled={!option.enabled} aria-invalid={Boolean(errors[unit])}
            aria-describedby={errors[unit] ? errorId : undefined}
            onChange={event => onChange(unit, { ...option, price: event.target.value })} />
          <span className="ps-pricing-rate-unit" aria-hidden="true">/{suffix}</span>
        </div>
        {errors[unit] ? <p className="ps-pricing-field-error" id={errorId}>{errors[unit]}</p> : null}
        {!option.enabled ? <span className="ps-pricing-off-label">Not offered</span> : null}
      </section>;
    })}
  </div>;
}
