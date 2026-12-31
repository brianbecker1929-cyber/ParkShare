import React,{useEffect,useRef,useState} from 'react';
import {guestAccessFromFragment,guestBookingState,validGuestExtensionHours,validGuestExtensionQuote} from '../lib/guestBooking.js';
import {formatParkingCents,savedPricingReceipt} from '../lib/bookingPricingPresentation.js';
import {scheduledCancellationText} from '../lib/bookingCancellation.js';
import {CANCELLATION_REASONS} from '../lib/cancellationReasons.js';

async function guestRequest(path,body,signal) {
  const response=await fetch(path,{method:body ? 'POST' : 'GET',cache:'no-store',credentials:'same-origin',signal,
    ...(body ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error || 'Your guest booking is unavailable. Open the secure link in your confirmation email or contact support.');
  return data;
}

function timeLabel(value,timeZone) {
  if(!value || !Number.isFinite(Date.parse(value))) return 'Not yet confirmed';
  try{return new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:timeZone || 'UTC'}).format(new Date(value));}
  catch{return 'Time zone unavailable';}
}

export default function GuestBookingPage({onFindParking}) {
  const [access]=useState(()=>guestAccessFromFragment(window.location.hash));
  const [expectedHoldId]=useState(()=>new URLSearchParams(window.location.search).get('guest_checkout'));
  const expectedBookingId=useRef(new URLSearchParams(window.location.search).get('guest_booking'));
  const exchange=useRef(null),lifetime=useRef({active:true}),mutation=useRef(false);
  const actionVersion=useRef(0),renderVersion=actionVersion.current;
  const canAct=()=>lifetime.current.active && renderVersion===actionVersion.current;
  const invalidate=()=>{actionVersion.current+=1;};
  const [result,setResult]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);
  const [hours,setHours]=useState('1'),[quote,setQuote]=useState(null),[requestId,setRequestId]=useState(null),[busy,setBusy]=useState(false);
  const [reason,setReason]=useState(''),[explanation,setExplanation]=useState(''),[confirmCancel,setConfirmCancel]=useState(false);
  const [uncertain,setUncertain]=useState(false);
  const refresh=()=>{
    if(!lifetime.current.active)return;
    // A manual retry may repeat an idempotent link exchange after a mobile
    // connection failure. It never repeats a payment or cancellation request.
    if(error && access)exchange.current=null;
    invalidate();setQuote(null);setRequestId(null);setRevision(value=>value+1);
  };
  useEffect(()=>{
    lifetime.current.active=true;
    return()=>{lifetime.current.active=false;invalidate();};
  },[]);
  useEffect(()=>{
    let active=true,timer,attempts=0; const controller=new AbortController();
    // Remove bearer capabilities before making any request or loading other
    // views. Keep them only in this component's memory for the exchange.
    if(window.location.hash) window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);
    if(!exchange.current) exchange.current=access ? guestRequest('/api/guest-session',{action:'exchange',token:access}) : Promise.resolve();
    const load=async()=>{
      try{
        await exchange.current;
        if(!active)return;
        const scope=new URLSearchParams();
        if(expectedHoldId)scope.set('expectedHoldId',expectedHoldId);
        if(expectedBookingId.current)scope.set('expectedBookingId',String(expectedBookingId.current));
        const data=await guestRequest('/api/guest-booking'+(scope.size ? '?'+scope.toString() : ''),null,controller.signal);
        if(!active)return;
        if(data.booking?.id)expectedBookingId.current=data.booking.id;
        invalidate();setResult(data);setError('');
        // A paid callback may arrive after the browser return. Poll only the
        // read endpoint, with a bounded wait; never retry a checkout POST.
        if((data.pending===true && !data.booking || data.extensionCheckout) && ++attempts<12) timer=window.setTimeout(load,5000);
      }catch(problem){if(active && problem.name!=='AbortError'){invalidate();setError(problem.message);}}
    };
    load();
    return()=>{active=false;controller.abort();window.clearTimeout(timer);};
  },[access,expectedHoldId,revision]);
  const booking=result?.booking, state=guestBookingState(booking);
  const timeZone=booking?.property_time_zone || booking?.listings?.time_zone || 'UTC';
  const start=booking?.sessionStartsAt || booking?.startsAt, end=booking?.sessionEndsAt || booking?.endsAt;
  const activeSession=state==='confirmed' && booking?.status==='confirmed' && Date.parse(start)<=Date.now() && Date.parse(end)>Date.now();
  const price=booking ? savedPricingReceipt(booking.pricing_quote) : null;
  const reviewTime=async()=>{
    if(!canAct() || mutation.current || !validGuestExtensionHours(hours) || !booking)return;
    mutation.current=true;setBusy(true);setQuote(null);setNotice('');
    try{
      const data=await guestRequest('/api/create-extend-session',{bookingId:booking.id,addedHours:Number(hours),preview:true});
      if(!canAct())return;
      if(!validGuestExtensionQuote(data))throw new Error('Additional-time price is unavailable. Refresh the reservation before continuing.');
      invalidate();setQuote({...data,hours:Number(hours),bookingId:booking.id});setRequestId(crypto.randomUUID());
    }catch(problem){if(canAct()){invalidate();setNotice(problem.message);}}
    finally{mutation.current=false;if(lifetime.current.active)setBusy(false);}
  };
  const addTime=async()=>{
    if(!canAct() || mutation.current || uncertain || !quote || !requestId || quote.hours!==Number(hours) || quote.bookingId!==booking?.id)return;
    mutation.current=true;setBusy(true);setNotice('');
    try{
      const data=await guestRequest('/api/create-extend-session',{bookingId:booking.id,addedHours:quote.hours,expectedTotalCents:quote.totalCents,requestId});
      if(!canAct())return;
      if(data.extended===true){invalidate();setNotice('Additional time applied. Refreshing your reservation…');refresh();}
      else if(typeof data.url==='string' && new URL(data.url).protocol==='https:' && new URL(data.url).hostname==='checkout.stripe.com') {invalidate();window.location.assign(data.url);}
      else throw new Error('Checkout status is unavailable. Refresh your reservation before trying again.');
    }catch(problem){if(canAct()){invalidate();setUncertain(true);setNotice(problem.message+' Check the current reservation before submitting another payment request.');}}
    finally{mutation.current=false;if(lifetime.current.active)setBusy(false);}
  };
  const cancel=async()=>{
    if(!canAct() || mutation.current || uncertain || !booking || !reason || !confirmCancel)return;
    mutation.current=true;setBusy(true);setNotice('');
    try{
      const data=await guestRequest('/api/cancel-booking',{bookingId:booking.id,action:'cancel',reasonCode:reason,explanation});
      if(!canAct())return;
      invalidate();
      setNotice(data.message || 'Your request was received. Booking and refund status update after processing.');
      setConfirmCancel(false);refresh();
    }catch(problem){if(canAct()){invalidate();setUncertain(true);setNotice(problem.message);}}
    finally{mutation.current=false;if(lifetime.current.active)setBusy(false);}
  };
  const releaseCheckout=async()=>{
    if(!canAct() || mutation.current || uncertain || !result?.checkout?.holdId)return;
    mutation.current=true;setBusy(true);setNotice('');
    try{
      const data=await guestRequest('/api/cancel-booking-checkout',{holdId:result.checkout.holdId});
      if(!canAct())return;
      invalidate();
      setNotice(data.status==='released' ? 'The unpaid checkout was cancelled and its parking hold released.' : 'Check your latest reservation status before trying another payment.');
      refresh();
    }catch(problem){if(canAct()){invalidate();setUncertain(true);setNotice(problem.message);}}
    finally{mutation.current=false;if(lifetime.current.active)setBusy(false);}
  };
  const releaseExtension=async()=>{
    if(!canAct() || mutation.current || uncertain || !result?.extensionCheckout?.holdId)return;
    mutation.current=true;setBusy(true);setNotice('');
    try{
      const data=await guestRequest('/api/cancel-extension-checkout',{holdId:result.extensionCheckout.holdId});
      if(!canAct())return;
      invalidate();
      setNotice(data.status==='released' ? 'The unpaid additional-time checkout was cancelled. Your existing reservation keeps its confirmed departure.' : 'Check the latest confirmed departure before trying another payment.');
      refresh();
    }catch(problem){if(canAct()){invalidate();setUncertain(true);setNotice(problem.message);}}
    finally{mutation.current=false;if(lifetime.current.active)setBusy(false);}
  };
  return <article className="ps-guest-booking" aria-busy={busy}>
    <h1>Your guest booking</h1>
    <p>Manage this reservation without an account. Keep your confirmation email and its secure link private.</p>
    <button type="button" className="ps-guest-secondary" onClick={onFindParking}>Find parking on the map</button>
    {error && <p role="alert">{error}</p>}
    {!error && !result && <p role="status">Loading your reservation…</p>}
    {!error && result && !booking && <section className="ps-guest-card" role="status">
      <h2>{result.pending ? 'Waiting for payment confirmation' : 'No confirmed reservation yet'}</h2>
      <p>Returning from checkout does not confirm parking. Wait for a confirmed reservation before parking. If you paid, keep your receipt and refresh shortly.</p>
      {result.checkout?.holdId && <button type="button" className="ps-guest-secondary" disabled={busy || uncertain} onClick={releaseCheckout}>Cancel unpaid checkout</button>}
    </section>}
    {!error && booking && <>
      <section className="ps-guest-card" aria-label="Guest reservation">
        <h2>{state==='confirmed' ? 'Booking confirmed' : state==='cancelled' ? 'Reservation cancelled' : 'Booking needs review'}</h2>
        <p><strong>Booking PK-{booking.id}</strong> · {booking.listings?.title || 'Parking reservation'}</p>
        {booking.listings?.address && <p>{booking.listings.address}</p>}
        <dl>
          <div><dt>Parking spot</dt><dd>{booking.spot_label || 'See your confirmation email'}</dd></div>
          <div><dt>Arrival</dt><dd>{timeLabel(start,timeZone)}</dd></div>
          <div><dt>Departure</dt><dd>{timeLabel(end,timeZone)}</dd></div>
          <div><dt>Local time zone</dt><dd>{timeZone}</dd></div>
          <div><dt>Vehicle</dt><dd>{[booking.vehicle_colour,booking.vehicle_make,booking.vehicle_model,booking.license_plate].filter(Boolean).join(' · ')}</dd></div>
          <div><dt>Total charged</dt><dd>{formatParkingCents(Math.round(Number(booking.charged_total ?? booking.total)*100))}</dd></div>
          <div><dt>Refunded</dt><dd>{formatParkingCents(Math.round(Number(booking.refund_total_amount || 0)*100))}</dd></div>
        </dl>
        {Number(booking.refund_pending_amount)>0 && <p role="status">A refund is processing. Check again after Stripe confirms it.</p>}
        {price && <details><summary>View saved price breakdown</summary><dl>
          {price.rows.map(row=><div key={row.label}><dt>{row.label}</dt><dd>{formatParkingCents(row.amountCents)}</dd></div>)}
          <div><dt>Service fee (15%)</dt><dd>{formatParkingCents(price.serviceFeeCents)}</dd></div>
        </dl></details>}
        {booking.booking_date ? <p>{scheduledCancellationText(booking.cancellation_policy_version)}</p>
          : <p>Book Now starts after payment and cannot be cancelled automatically. Contact support for refund review.</p>}
      </section>
      {result.extensionCheckout && <section className="ps-guest-card" aria-label="Additional-time checkout status">
        <h2>Additional-time checkout in progress</h2>
        <p>Your confirmed departure is shown above. A checkout return alone does not grant additional parking time. If you paid, wait for the updated departure and receipt.</p>
        <button type="button" className="ps-guest-secondary" disabled={busy || uncertain} onClick={releaseExtension}>Cancel unpaid additional-time checkout</button>
      </section>}
      {activeSession && !result.extensionCheckout && <section className="ps-guest-card" aria-label="Add parking time">
        <h2>Add time</h2>
        <label htmlFor="guest-added-hours">Additional hours</label>
        <input id="guest-added-hours" type="number" min="0.25" max="24" step="0.25" value={hours} disabled={busy}
          onChange={event=>{if(!canAct())return;invalidate();setHours(event.target.value);setQuote(null);setRequestId(null);}} />
        <button type="button" className="ps-guest-secondary" disabled={busy || uncertain || !validGuestExtensionHours(hours)} onClick={reviewTime}>Review additional time</button>
        {quote && <div role="status"><p>Additional charge: <strong>{formatParkingCents(quote.totalCents)}</strong>, including service fee. New departure: {timeLabel(quote.endsAt,quote.timeZone)}.</p>
          <button type="button" className="ps-guest-primary" disabled={busy || uncertain} onClick={addTime}>{quote.totalCents===0 ? 'Confirm free additional time' : 'Pay for additional time'}</button>
        </div>}
      </section>}
      {state==='confirmed' && booking.status==='confirmed' && <section className="ps-guest-card" aria-label="Cancellation or access help">
        <h2>Cancellation or access help</h2>
        <p>The cancellation terms accepted at checkout still apply. An access-problem report requests support review and does not itself cancel parking or issue a refund.</p>
        <label htmlFor="guest-cancel-reason">Reason</label>
        <select id="guest-cancel-reason" value={reason} disabled={busy} onChange={event=>{if(!canAct())return;invalidate();setReason(event.target.value);setConfirmCancel(false);}}>
          <option value="">Choose a reason</option>{CANCELLATION_REASONS.driver.map(item=><option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <label htmlFor="guest-cancel-explanation">Details {reason==='driver_other' ? '(required)' : '(optional)'}</label>
        <textarea id="guest-cancel-explanation" maxLength={1000} value={explanation} disabled={busy} onChange={event=>{if(!canAct())return;invalidate();setExplanation(event.target.value);}} />
        <label className="ps-guest-consent"><input type="checkbox" checked={confirmCancel} disabled={busy} onChange={event=>{if(!canAct())return;invalidate();setConfirmCancel(event.target.checked);}} /><span>Submit this cancellation or support-review request for booking PK-{booking.id}.</span></label>
        <button type="button" className="ps-guest-secondary" onClick={cancel} disabled={busy || uncertain || !reason || !confirmCancel || reason==='driver_other' && explanation.trim().length<3}>Submit request</button>
      </section>}
    </>}
    {notice && <p role="status" className="ps-guest-notice">{notice}</p>}
    <button type="button" className="ps-guest-secondary" disabled={busy} onClick={()=>{setUncertain(false);refresh();}}>Refresh booking status</button>
    <p>Need help? <a href={'mailto:info@myparkshare.ca'+(booking ? '?subject='+encodeURIComponent('Guest booking PK-'+booking.id) : '')}>Contact MyParkShare support</a>. Keep payment receipts if confirmation is delayed.</p>
  </article>;
}
