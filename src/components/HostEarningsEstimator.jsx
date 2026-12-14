import React, {useId, useState} from "react";

// Match the existing Host calculator's illustrative 4.33-week month.
// This is parking revenue, not a forecast of demand or a net payout.
export function estimateHostIncome(price, days, hours, spots = 1) {
  const monthly = Math.round(price * days * hours * 4.33) * spots;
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
  const [spots, setSpots] = useState(1);
  const {monthly, annual} = estimateHostIncome(price, days, hours, spots);
  const fields = [
    {key: "price", label: "Your hourly price per spot", value: price, min: 5, max: 30, set: setPrice, display: `${dollars(price)}/hr`},
    {key: "days", label: "Days available per week", value: days, min: 1, max: 7, set: setDays, display: `${days} ${days === 1 ? "day" : "days"}`},
    {key: "hours", label: "Expected booked hours per day", value: hours, min: 0, max: 10, set: setHours, display: `${hours} ${hours === 1 ? "hour" : "hours"}`},
  ];

  return (
    <section className="ps-income-estimator" aria-label="Host earnings calculator">
      <div className="ps-income-result" aria-live="polite" aria-atomic="true">
        <h2>Estimated monthly income</h2>
        <p className="ps-income-monthly">{dollars(monthly)}<span> CAD</span></p>
        <p className="ps-income-annual">That's <strong>{dollars(annual)}</strong> per year</p>
        <p className="ps-income-basis">Before fees and taxes · {spots} parking {spots === 1 ? "spot" : "spots"}</p>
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
        <p className="ps-income-help" id={`${id}-bookings-note`}>Booked hours are your estimate of time Drivers will pay for each spot, rather than all the hours a spot is available.</p>
        <div className="ps-income-spots">
          <label htmlFor={`${id}-spots`}>Number of parking spots</label>
          <select id={`${id}-spots`} value={spots} onChange={event => setSpots(Number(event.target.value))}
            aria-describedby={`${id}-spots-note`}>
            {Array.from({length: 10}, (_, index) => index + 1).map(count => (
              <option key={count} value={count}>{count} parking {count === 1 ? "spot" : "spots"}</option>
            ))}
          </select>
          <p id={`${id}-spots-note`}>Uses the same hourly price and booking estimates for each spot.</p>
        </div>
      </div>

      {onGetStarted && <div className="ps-income-action">
        <button type="button" onClick={onGetStarted}>Become a Host</button>
        <p>Your driveway. Your price. Your schedule.</p>
      </div>}

      <details className="ps-income-assumptions">
        <summary>How this estimate works</summary>
        <p>Monthly income per spot is hourly price × expected booked hours per day × available days per week × 4.33 weeks, rounded to the nearest dollar. Your total multiplies that amount by the number of parking spots; the annual estimate is 12 times your monthly total.</p>
        <p>This example assumes the same hourly price and booking pattern for every selected spot throughout the year. Fees, payment processing charges and taxes are not deducted.</p>
      </details>
      <p className="ps-income-disclaimer">Illustrative estimate only. Actual bookings and earnings depend on location, pricing, availability and demand. MyParkShare does not guarantee bookings or earnings.</p>
    </section>
  );
}
