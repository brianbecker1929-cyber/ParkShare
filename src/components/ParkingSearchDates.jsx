import React, {useId, useState} from 'react';
import {parkingSearchSelection} from '../lib/parkingSearchPricing.js';

export default function ParkingSearchDates({period, onChange}) {
  const id = useId();
  const [arrival,setArrival] = useState(period?.arrival || '');
  const [departure,setDeparture] = useState(period?.departure || '');
  const [error,setError] = useState('');
  const submit = event => {
    event.preventDefault();
    try {
      const next = {arrival,departure};
      parkingSearchSelection(next);
      setError('');onChange(next);
    } catch (problem) {setError(problem.message);}
  };
  return <details className="ps-search-dates" open={period ? true : undefined}>
    <summary>{period ? 'Parking dates · totals include service fee' : 'Choose dates to compare total prices'}</summary>
    <form onSubmit={submit}>
      <div className="ps-search-date-fields">
        <label>Arrival<input type="datetime-local" step="900" required value={arrival} onChange={event=>setArrival(event.target.value)} aria-describedby={`${id}-help`} /></label>
        <label>Departure<input type="datetime-local" step="900" required value={departure} onChange={event=>setDeparture(event.target.value)} aria-describedby={`${id}-help`} /></label>
        <button type="submit">Compare totals</button>
        {period && <button type="button" onClick={()=>{setArrival('');setDeparture('');setError('');onChange(null);}}>Clear dates</button>}
      </div>
      <p id={`${id}-help`}>Times use each driveway’s local time. Totals include the 15% service fee. Choose a space to check availability.</p>
      {error && <p role="alert">{error}</p>}
    </form>
  </details>;
}
