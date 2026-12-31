import React, { useEffect, useMemo, useRef, useState } from 'react';
import ParkingRateFields from './ParkingRateFields.jsx';
import {
  initialPreviewWindow, minimumPreviewEnd, minimumStayLabel, previewDate, previewDurationChoices,
  previewMoney, previewQuote, previewStayLabel, pricingLineLabel, sampleRateOptions,
  validatePreviewRates, withPreviewDeparture,
} from '../lib/parkingPricingPreview.js';

function PriceBreakdown({ quote, review = false }) {
  return <div className={review ? 'ps-pricing-breakdown is-review' : 'ps-pricing-breakdown'}>
    {quote.breakdown.map(line => <div className="ps-pricing-price-row" key={line.unit}>
      <span>{pricingLineLabel(line)}</span><span>{previewMoney(line.amountCents)}</span>
    </div>)}
    <div className="ps-pricing-price-row ps-pricing-subtotal"><span>Parking subtotal</span><span>{previewMoney(quote.subtotalCents)}</span></div>
    <div className="ps-pricing-price-row"><span>Service fee (15%)</span><span>{previewMoney(quote.serviceFeeCents)}</span></div>
    <div className="ps-pricing-total">
      <div><span>Total for your stay</span><small>CAD · one parking spot</small></div>
      <strong>{previewMoney(quote.totalCents)}</strong>
    </div>
  </div>;
}

function SampleBookingDialog({ quote, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current, previousFocus = document.activeElement;
    element.showModal();
    return () => { element.close(); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className="ps-pricing-dialog" aria-labelledby="ps-pricing-review-title" onCancel={onClose}>
    <div className="ps-pricing-dialog-header"><span className="ps-pricing-eyebrow">DRIVER PREVIEW</span>
      <button type="button" className="ps-pricing-dialog-close" onClick={onClose} aria-label="Close booking preview">×</button>
    </div>
    <h2 id="ps-pricing-review-title">Your sample booking</h2>
    <p className="ps-pricing-muted">Sample driveway · one parking spot</p>
    <dl className="ps-pricing-review-dates">
      <div><dt>Arrival</dt><dd><time dateTime={quote.startsAt}>{previewDate(quote.startsAt)}</time></dd></div>
      <div><dt>Departure</dt><dd><time dateTime={quote.endsAt}>{previewDate(quote.endsAt)}</time></dd></div>
    </dl>
    <p className="ps-pricing-access-note">Continuous access during your selected stay. Leave and return with the booked vehicle.</p>
    <PriceBreakdown quote={quote} review />
    <p className="ps-pricing-preview-note">This is a preview. No reservation or payment will be made.</p>
    <button type="button" className="ps-pricing-button" onClick={onClose}>Back to pricing preview</button>
  </dialog>;
}

export default function ParkingPricingPreview({ now }) {
  const [initial] = useState(() => initialPreviewWindow(now));
  const [selection, setSelection] = useState(initial);
  const [options, setOptions] = useState(sampleRateOptions);
  const [review, setReview] = useState(null);
  const validation = useMemo(() => validatePreviewRates(options), [options]);
  const result = useMemo(() => previewQuote(validation.tariff, selection), [validation.tariff, selection]);
  const choices = useMemo(() => previewDurationChoices(validation.tariff, selection), [validation.tariff, selection]);
  const minimum = minimumStayLabel(validation.tariff);
  const error = validation.message || result.error;
  const setField = (field, value) => setSelection(current => ({ ...current, [field]: value }));
  const reset = () => { setOptions(sampleRateOptions()); setSelection({ ...initial }); setReview(null); };
  const useMinimum = () => {
    try { setSelection(current => withPreviewDeparture(current, minimumPreviewEnd(validation.tariff, current))); }
    catch { /* The visible date error asks the Driver to correct arrival first. */ }
  };

  return <div className="ps-pricing-page">
    <a href="#pricing-content" className="ps-pricing-skip">Skip to pricing preview</a>
    <header className="ps-pricing-header"><div className="ps-pricing-header-inner">
      <a href="/" aria-label="MyParkShare home" className="ps-pricing-logo"><img src="/brand/myparkshare-logo-hd.webp" width="1919" height="820" alt="MyParkShare" /></a>
      <span className="ps-pricing-preview-badge">Feature preview</span>
      <a href="/" className="ps-pricing-back">Back to website <span aria-hidden="true">↗</span></a>
    </div></header>
    <main id="pricing-content" className="ps-pricing-main">
      <div className="ps-pricing-intro">
        <span className="ps-pricing-eyebrow">YOUR DRIVEWAY. YOUR PRICE. YOUR SCHEDULE.</span>
        <h1>A rate for every stay.</h1>
        <p>Offer parking by the hour, day, week or month.<br className="ps-pricing-desktop-break" /> Try your prices and see what a Driver would pay.</p>
        <div className="ps-pricing-preview-notice"><span aria-hidden="true">◉</span><span>Preview only. Changes here won’t update your listings or create a booking.</span></div>
      </div>
      <div className="ps-pricing-section-nav"><nav aria-label="Pricing preview sections"><a href="#host-pricing">Host pricing</a><a href="#driver-preview">Driver preview</a></nav>
        <button type="button" onClick={reset} className="ps-pricing-reset">Reset example</button>
      </div>
      <div className="ps-pricing-layout">
        <section id="host-pricing" className="ps-pricing-panel" aria-labelledby="ps-pricing-host-title">
          <div className="ps-pricing-panel-header"><span className="ps-pricing-step" aria-hidden="true">1</span><div><span className="ps-pricing-panel-kicker">FOR HOSTS</span><h2 id="ps-pricing-host-title">Set your prices</h2></div></div>
          <div className="ps-pricing-panel-body">
            <p className="ps-pricing-panel-description">Choose the booking options you’d like to offer. You set the price for each one.</p>
            <p className="ps-pricing-currency-note">Sample prices · CAD per parking spot</p>
            <ParkingRateFields value={options} errors={validation.errors}
              onChange={(unit, option) => setOptions(current => ({ ...current, [unit]: option }))} />
            {validation.message ? <p className="ps-pricing-inline-error" role="alert">{validation.message}</p> : null}
            <div className="ps-pricing-host-summary"><span aria-hidden="true">✓</span><div><strong>Best available price, automatically.</strong><p>Drivers receive the lowest total from your enabled rates.</p>
              {minimum ? <p className="ps-pricing-minimum">Minimum stay: <strong>{minimum}</strong>.</p> : null}</div></div>
            <a className="ps-pricing-button ps-pricing-mobile-action" href="#driver-preview">See Driver preview <span aria-hidden="true">↓</span></a>
            <div className="ps-pricing-william">
              <img src="/william-v3/web/480px/ParkShare_William_18_Lightbulb_Moment-480.webp" alt="" width="78" height="96" loading="lazy" />
              <div><strong>A tip from William</strong><p>Longer-stay prices can help you earn from Drivers who need a regular place to park.</p></div>
            </div>
          </div>
        </section>
        <section id="driver-preview" className="ps-pricing-panel ps-pricing-driver" aria-labelledby="ps-pricing-driver-title">
          <div className="ps-pricing-panel-header"><span className="ps-pricing-step" aria-hidden="true">2</span><div><span className="ps-pricing-panel-kicker">FOR DRIVERS</span><h2 id="ps-pricing-driver-title">See the price for your stay</h2></div></div>
          <div className="ps-pricing-panel-body">
            <div className="ps-pricing-sample-space"><span className="ps-pricing-space-icon" aria-hidden="true">P</span><div><h3>Sample driveway</h3><p>One parking spot · continuous access</p></div><span className="ps-pricing-sample-label">Example</span></div>
            <div className="ps-pricing-date-grid">
              {[['arrival', 'Arrival'], ['departure', 'Departure']].map(([key, label]) => <fieldset key={key}>
                <legend>{label}</legend>
                <label className="ps-pricing-sr-only" htmlFor={`ps-preview-${key}-date`}>{label} date</label>
                <input id={`ps-preview-${key}-date`} type="date" value={selection[`${key}Date`]} aria-describedby="ps-pricing-time-zone"
                  onChange={event => setField(`${key}Date`, event.target.value)} />
                <label className="ps-pricing-sr-only" htmlFor={`ps-preview-${key}-time`}>{label} time</label>
                <input id={`ps-preview-${key}-time`} type="time" step="900" value={selection[`${key}Time`]} aria-describedby="ps-pricing-time-zone"
                  onChange={event => setField(`${key}Time`, event.target.value)} />
              </fieldset>)}
            </div>
            <p id="ps-pricing-time-zone" className="ps-pricing-time-zone">All times are local to this driveway (Toronto).</p>
            <div className="ps-pricing-duration-choices" role="group" aria-label="Quick booking lengths">
              {choices.map(choice => <button type="button" key={choice.id} disabled={choice.disabled} aria-pressed={choice.selected}
                onClick={() => setSelection(choice.next)}>{choice.label}</button>)}
            </div>
            {minimum ? <p className="ps-pricing-driver-minimum">Minimum stay: {minimum}</p> : null}
            {error ? <div className="ps-pricing-quote-error" role="alert"><strong>Let’s adjust your selection.</strong><p>{error}</p>
              {result.code === 'minimum_stay' && validation.tariff ? <button type="button" className="ps-pricing-text-button" onClick={useMinimum}>Use minimum stay</button> : null}
            </div> : null}
            <div className="ps-pricing-quote" aria-live="polite" aria-atomic="true">
              {result.quote ? <><div className="ps-pricing-applied"><span>✓ Best available price applied</span><span>{previewStayLabel(result.quote)}</span></div>
                <PriceBreakdown quote={result.quote} />
                <p className="ps-pricing-cap-note">Longer-stay rates cap your price. Your parking ends at the departure date and time you selected.</p>
              </> : <div className="ps-pricing-empty-total"><span>Your total will appear here</span><strong>—</strong><p>Choose valid prices and dates to compare a stay.</p></div>}
            </div>
            <button type="button" className="ps-pricing-button" disabled={!result.quote} onClick={() => setReview(result.quote)}>Review sample booking <span aria-hidden="true">→</span></button>
            <p className="ps-pricing-no-payment">Preview only · no payment is taken</p>
          </div>
        </section>
      </div>
      <aside className="ps-pricing-access-explainer"><span className="ps-pricing-access-symbol" aria-hidden="true">◷</span><div><h2>Clear prices. Clear access.</h2><p>This example reserves the space continuously for the selected stay. Weekday commuter passes and automatic monthly renewal will be offered separately.</p></div></aside>
    </main>
    <footer className="ps-pricing-footer"><span>MyParkShare</span><p>Your driveway. Your price. Your schedule.</p><small>Feature preview · sample rates and dates</small></footer>
    {review ? <SampleBookingDialog quote={review} onClose={() => setReview(null)} /> : null}
  </div>;
}
