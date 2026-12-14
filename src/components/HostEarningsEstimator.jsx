import React, {useId, useState} from "react";

// Match the existing Host calculator's illustrative 4.33-week month.
// This is parking revenue, not a forecast of demand or a net payout.
export function estimateHostIncome(price, days, hours) {
  const monthly = Math.round(price * days * hours * 4.33);
  return {monthly, annual: monthly * 12};
}

const dollars = value => new Intl.NumberFormat("en-CA", {
  style: "currency", currency: "CAD", maximumFractionDigits: 0,
}).format(value);

export default function HostEarningsEstimator({onGetStarted}) {
  const id = useId();
  const [price, setPrice] = useState(12);
  const [days, setDays] = useState(5);
  const [hours, setHours] = useState(3);
  const {monthly, annual} = estimateHostIncome(price, days, hours);
  const fields = [
    {key: "price", label: "Your hourly price", value: price, min: 5, max: 30, set: setPrice, display: `${dollars(price)}/hr`},
    {key: "days", label: "Days available per week", value: days, min: 1, max: 7, set: setDays, display: `${days} ${days === 1 ? "day" : "days"}`},
    {key: "hours", label: "Expected booked hours per day", value: hours, min: 0, max: 10, set: setHours, display: `${hours} ${hours === 1 ? "hour" : "hours"}`},
  ];

  return (
    <section className="ps-income-estimator" aria-label="Host earnings calculator">
      <div className="ps-income-result" aria-live="polite" aria-atomic="true">
        <h2>Estimated monthly income</h2>
        <p className="ps-income-monthly">{dollars(monthly)}<span> CAD</span></p>
        <p className="ps-income-annual">That's <strong>{dollars(annual)}</strong> per year</p>
        <p className="ps-income-basis">Before fees and taxes · One parking space</p>
      </div>

      <div className="ps-income-fields">
        {fields.map(field => (
          <div className="ps-income-field" key={field.key}>
            <div className="ps-income-label">
              <label htmlFor={`${id}-${field.key}`}>{field.label}</label>
              <output htmlFor={`${id}-${field.key}`}>{field.display}</output>
            </div>
            <input id={`${id}-${field.key}`} type="range" min={field.min} max={field.max} step={1}
              value={field.value} aria-valuetext={field.display}
              aria-describedby={field.key === "hours" ? `${id}-bookings-note` : undefined}
              onChange={event => field.set(Number(event.target.value))}
              style={{"--income-progress": `${(field.value - field.min) / (field.max - field.min) * 100}%`}} />
          </div>
        ))}
        <p className="ps-income-help" id={`${id}-bookings-note`}>Booked hours are your estimate of time Drivers will pay for, rather than all the hours your space is available.</p>
      </div>

      {onGetStarted && <div className="ps-income-action">
        <button type="button" onClick={onGetStarted}>Become a Host</button>
        <p>Your driveway. Your price. Your schedule.</p>
      </div>}

      <details className="ps-income-assumptions">
        <summary>How this estimate works</summary>
        <p>Hourly price × expected booked hours per day × available days per week × 4.33 weeks. The monthly estimate is rounded to the nearest dollar; the annual estimate is 12 times that amount.</p>
        <p>This example assumes one parking space and the same booking pattern throughout the year. Fees, payment processing charges and taxes are not deducted.</p>
      </details>
      <p className="ps-income-disclaimer">Illustrative estimate only. Actual bookings and earnings depend on location, pricing, availability and demand. MyParkShare does not guarantee bookings or earnings.</p>
    </section>
  );
}
