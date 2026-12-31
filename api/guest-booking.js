import {supabaseAdmin,getSessionWindow,getOrigin} from './_lib.js';
import {readGuestActor} from './_guest-booking.js';
import {withBookingChargeTotals} from './_booking-display-total.js';
import {privateBookingListing,canReadPreciseLocation,canReadCancelledBookingTitle} from '../src/lib/privateListingAccess.js';

const COLUMNS = 'id,listing_id,renter_id,hours,total,status,paid_at,application_state,pricing_quote,accepted_pricing_quote,cancellation_policy_version,booking_date,start_hour,scheduled_starts_at,property_time_zone,spot_label,vehicle_type,vehicle_make,vehicle_model,vehicle_colour,license_plate,refund_status,refund_total_amount,refund_pending_amount,cancellation_requested_at,cancelled_at,created_at,stripe_checkout_session_id,stripe_connected_account_id';

async function ownedExtensionCheckout(db,actor,booking) {
  const pending=await db.from('pending_booking_extensions')
    .select('booking_id,renter_id,hold_id,stripe_checkout_session_id,expected_connected_account_id,expected_total_cents,added_hours')
    .eq('booking_id',booking.id).eq('renter_id',actor.id).order('created_at',{ascending:false}).limit(1);
  if(pending.error)throw pending.error;
  const extension=pending.data?.[0];
  if(!extension?.hold_id)return null;
  const held=await db.from('booking_holds')
    .select('id,listing_id,renter_id,spot_label,starts_at,ends_at,expires_at,stripe_checkout_session_id,expected_connected_account_id,expected_total_cents')
    .eq('id',extension.hold_id).eq('renter_id',actor.id).maybeSingle();
  if(held.error)throw held.error;
  const hold=held.data,label=value=>String(value||'').trim().toUpperCase();
  if(!hold||extension.booking_id!==booking.id||extension.renter_id!==actor.id||hold.renter_id!==actor.id
    ||hold.listing_id!==booking.listing_id||label(hold.spot_label)!==label(booking.spot_label)
    ||hold.id!==extension.hold_id||hold.stripe_checkout_session_id!==extension.stripe_checkout_session_id
    ||typeof extension.stripe_checkout_session_id!=='string'||!extension.stripe_checkout_session_id.startsWith('cs_')
    ||extension.expected_connected_account_id!==hold.expected_connected_account_id
    ||extension.expected_connected_account_id!==booking.stripe_connected_account_id
    ||extension.expected_total_cents!==hold.expected_total_cents||!Number.isSafeInteger(extension.expected_total_cents)||extension.expected_total_cents<50
    ||!Number.isFinite(Number(extension.added_hours))||Number(extension.added_hours)<=0
    ||Date.parse(hold.ends_at)-Date.parse(hold.starts_at)!==Number(extension.added_hours)*3600000)return null;
  // This is a cancellation reference only, never proof that payment failed.
  // The existing cancellation endpoint rechecks Stripe before releasing it.
  return {holdId:hold.id,expiresAt:hold.expires_at};
}

// A capability resolves exactly one server-owned guest principal. Neither a
// booking ID nor a checkout-return parameter authorizes reservation access.
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'Method not allowed.'});
  }
  try {
    const actor = await readGuestActor(req,res,{db:supabaseAdmin,required:true,origin:getOrigin(req)});
    if (!actor) return;
    // A second tab may replace the browser cookie with another guest checkout.
    // These selectors only assert the expected scope; they never select or
    // authorize a different participant, booking or hold.
    const {expectedHoldId,expectedBookingId}=req.query || {};
    if ((expectedHoldId !== undefined && (typeof expectedHoldId !== 'string' || expectedHoldId !== actor.initialHoldId))
      || (expectedBookingId !== undefined && (typeof expectedBookingId !== 'string' || !/^[1-9]\d*$/.test(expectedBookingId)
        || expectedBookingId !== String(actor.bookingId)))) {
      return res.status(403).json({error:'This browser is showing a different guest checkout. Open the secure link from the matching booking email.'});
    }
    const result = await supabaseAdmin.from('bookings').select(COLUMNS)
      .eq('renter_id',actor.id).order('id',{ascending:false}).limit(2);
    if (result.error) throw result.error;
    const rows = result.data || [];
    if (rows.length > 1) throw new Error('Guest reservation scope is not unique');
    if (!rows.length) {
      const held = await supabaseAdmin.from('booking_holds')
        .select('id,expires_at,stripe_checkout_session_id').eq('renter_id',actor.id)
        .order('created_at',{ascending:false}).limit(1);
      if (held.error) throw held.error;
      const hold = held.data?.[0];
      return res.status(200).json({booking:null,pending:Boolean(hold?.stripe_checkout_session_id),
        checkout:hold ? {holdId:hold.id,expiresAt:hold.expires_at} : null});
    }
    const row = rows[0];
    const listed = await supabaseAdmin.from('listings')
      .select('id,host_id,title,address,lat,lng,spaces,spots,description,time_zone')
      .eq('id',row.listing_id).maybeSingle();
    if (listed.error) throw listed.error;
    const listing = listed.data;
    const precise = Boolean(row.application_state === 'applied' && listing && canReadPreciseLocation({userId:actor.id,hostId:listing.host_id,booking:row,listingId:listing.id}));
    const historical = Boolean(listing && canReadCancelledBookingTitle({userId:actor.id,booking:row,listingId:listing.id}));
    const [priced] = await withBookingChargeTotals(supabaseAdmin,[row]);
    const {renter_id,stripe_checkout_session_id,stripe_connected_account_id,...safe} = priced;
    const window = getSessionWindow(row);
    const extensionCheckout=await ownedExtensionCheckout(supabaseAdmin,actor,row);
    return res.status(200).json({pending:false,extensionCheckout,booking:{...safe,
      startsAt:window.start?.toISOString(),endsAt:window.end?.toISOString(),
      sessionStartsAt:window.start?.toISOString(),sessionEndsAt:window.end?.toISOString(),
      listings:privateBookingListing(listing,precise,historical)}});
  } catch (error) {
    console.error('[guest-booking]',{code:error?.code || 'guest_booking_unavailable'});
    if (res.headersSent) return;
    const status = [401,403,429].includes(error?.status) ? error.status : 503;
    return res.status(status).json({error:status === 503 ? 'Your guest reservation is temporarily unavailable. Please retry shortly.' : 'Open the secure link from your booking email to continue.'});
  }
}
