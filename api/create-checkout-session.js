import {CAD_CHECKOUT_API_VERSION, requireCadCheckout} from "./_checkout-currency.js";
import { checkoutRateLimit } from "./_checkout-rate-limit.js";
// POST /api/create-checkout-session
// Creates a direct charge on the Host's connected Stripe account. ParkShare's
// service fee is collected as an application fee.

import { getOrigin, jsonMethod, stripe, supabaseAdmin, getSessionWindow } from "./_lib.js";
import {requireUser} from './_booking-actor.js';
import {guestCheckoutEnabled,parseGuestDetails,createGuestActor} from './_guest-booking.js';
import {isPublicListingExcluded} from './_public-inventory.js';
import { isRentableSpot, isValidBookingDuration } from "./_booking-rules.js";
import { getBookableVehicles } from "../src/lib/driverProfile.js";
import { isListingAvailableForWindow } from "../src/lib/listingAvailability.js";
import { resolveLocalBookingWindow } from "./_booking-local-time.js";
import { listingTariff, quoteListing, sameTariff } from "../src/lib/listingPricing.js";
import {newScheduledCancellationPolicy,SHORT_STAY_CANCELLATION_POLICY,LONG_STAY_CANCELLATION_POLICY,scheduledCancellationText,BOOK_NOW_CANCELLATION_TEXT} from '../src/lib/bookingCancellation.js';
import {legalPolicyConfiguration,validateLegalAcknowledgment,acceptRegisteredLegal,LegalAcceptanceError} from './_legal-acceptance.js';

export default async function handler(req, res) {
  if (!jsonMethod(req, res)) return;

  try {
    const isNewGuest = req.body?.guest !== undefined && req.headers?.authorization === undefined;
    let user = isNewGuest ? null : await requireUser(req, res);
    if (!isNewGuest && !user) return;
    // A management capability never becomes a second unrelated reservation.
    // Starting another guest checkout creates its own throttled principal.
    if (!isNewGuest && user?.isGuest) return res.status(400).json({error:'Start a new guest checkout from parking search.'});
    const legalConfiguration=legalPolicyConfiguration();
    const legalRelease=legalConfiguration?.release;
    if(legalRelease&&!isNewGuest)validateLegalAcknowledgment(req.body?.legalAcceptance,legalRelease);
    let legalAcceptance=null;
    let guestDetails = null;
    if (isNewGuest) {
      if (!guestCheckoutEnabled()) return res.status(503).json({error:'Guest checkout is not available yet.',code:'guest_disabled'});
      try { guestDetails = parseGuestDetails(req.body.guest); }
      catch (error) { const status=[400,409].includes(error.status)?error.status:503;return res.status(status).json({error:status===503?'Guest checkout is unavailable.':error.message,code:error.code || 'guest_details_invalid'}); }
    }

    // Resolve the trusted redirect destination before creating Stripe resources
    // or database holds, so misconfiguration cannot leave orphaned side effects.
    const origin = getOrigin(req);

    const listingId = Number(req.body?.listingId);
    const hours = Number(req.body?.hours);
    const spotLabel = req.body?.spotLabel ? String(req.body.spotLabel).trim().toUpperCase().slice(0, 20) : "";
    const bookingDate = req.body?.bookingDate ? String(req.body.bookingDate).slice(0, 40) : "";
    const startHour = req.body?.startHour !== null && req.body?.startHour !== "" && Number.isFinite(Number(req.body?.startHour)) ? Number(req.body.startHour) : null;
    const endHour = req.body?.endHour !== null && req.body?.endHour !== "" && Number.isFinite(Number(req.body?.endHour)) ? Number(req.body.endHour) : null;
    const vehicleId = String(req.body?.vehicleId || "").slice(0, 64);
    const eventId = req.body?.eventId === undefined || req.body?.eventId === null || req.body?.eventId === ""
      ? null
      : Number(req.body.eventId);

    if (!Number.isInteger(listingId) || !isValidBookingDuration(hours, { scheduled: Boolean(bookingDate), maximumHours:745 })) {
      return res.status(400).json({ error: "Invalid listing or booking duration." });
    }
    if (eventId !== null && !Number.isInteger(eventId)) {
      return res.status(400).json({ error: "Invalid event selection." });
    }

    const userMetadata = user?.user_metadata || {};
    const bookingVehicle = guestDetails?.vehicle || getBookableVehicles({
      vehicle_type: userMetadata.vehicle_type,
      vehicle_make: userMetadata.vehicle_make,
      vehicle_model: userMetadata.vehicle_model,
      vehicle_colour: userMetadata.vehicle_colour,
      license_plate: userMetadata.license_plate,
      guest_vehicles: userMetadata.guest_vehicles,
    }).find(vehicle => vehicle.id === vehicleId);
    if (!bookingVehicle) {
      return res.status(400).json({ error: "Save and select a complete booking vehicle before checkout." });
    }

    const { data: listing, error: listingError } = await supabaseAdmin
      .from("listings")
      .select("id, host_id, title, address, price, pricing_tariff, spaces, spots, availability, time_zone, is_paused")
      .eq("id", listingId)
      .single();

    if (listingError || !listing) return res.status(404).json({ error: "Listing not found." });
    if (await isPublicListingExcluded(supabaseAdmin,listingId)) return res.status(404).json({error:'Listing not found.',code:'listing_unavailable'});
    if (listing.is_paused === true) return res.status(409).json({error:"The Host has paused this listing. It is not accepting new bookings or additional time.",code:"listing_paused"});
    // Host rates may originate from historical rows or direct Supabase
    // writes. Never trust a form's min/max or silently coerce negative
    // prices before creating holds or any Stripe Checkout Session.
    let tariff;
    try { tariff = listingTariff(listing); } catch { return res.status(409).json({
      error: "This parking space has an invalid hourly price. Please choose another listing or contact support.",
    }); }
    if (listing.host_id === user?.id) return res.status(400).json({ error: "Hosts can't book their own listing." });
    if (!isRentableSpot(listing, spotLabel)) {
      return res.status(400).json({ error: "Please select a valid parking spot before checkout." });
    }

    let bookingEvent = null;
    if (eventId !== null) {
      const { data: eventRow, error: eventError } = await supabaseAdmin
        .from("events")
        .select("id, source, name, category, venue_name, address, lat, lng, starts_at, ends_at, timezone, status, source_url, access_notes, closure_notice")
        .eq("id", eventId)
        .eq("status", "published")
        .single();
      if (eventError || !eventRow) return res.status(404).json({ error: "This event is no longer available for parking search." });
      bookingEvent = eventRow;
    }

    // The property clock — never the Driver device/browser or UTC clock —
    // determines when a future reservation begins. The IANA time zone is
    // stored on the listing by a reviewed server-side geolocation backfill.
    // No silent Toronto fallback: if zone is unverified, fail closed.
    let scheduledStartsAt = null;
    if (bookingDate) {
      if (startHour === null || endHour === null) {
        return res.status(400).json({
          error: "Your selected times do not match the booking length. Go back and choose an end time at least 1 hour after the start.",
          code: "invalid_scheduled_window",
        });
      }
      if (!listing.time_zone) {
        return res.status(409).json({
          error: "This Host's property time zone must be verified before scheduled checkout. Please choose Park Now or contact support."
        });
      }
      try {
        const window = resolveLocalBookingWindow({
          bookingDate, startHour, endHour, timeZone: listing.time_zone,
        });
        // A stale browser quote must never silently change the price at Stripe.
        if (!isValidBookingDuration(window.hours, {scheduled: true,maximumHours:745}) || Math.abs(window.hours - hours) > 1e-9) {
          return res.status(400).json({
            error: "Your selected times do not match the booking length. Parking must last at least 1 hour. Refresh the page and review the times and price before checkout.",
            code: "invalid_scheduled_window",
          });
        }
        scheduledStartsAt = window.start.toISOString();
      } catch (error) {
        return res.status(400).json({ error: error.message || "Invalid property-local booking time." });
      }
      if (new Date(scheduledStartsAt).getTime() <= Date.now()) {
        return res.status(400).json({ error: "Scheduled parking must start in the future." });
      }
    } else if (startHour !== null || endHour !== null) {
      return res.status(400).json({ error: "Scheduled hours require a parking date." });
    }
    const { start: windowStart, end: windowEnd } = getSessionWindow({
      paid_at: new Date().toISOString(),
      booking_date: bookingDate,
      start_hour: startHour,
      scheduled_starts_at: scheduledStartsAt,
      hours,
    });
    let pricingQuote;
    try { pricingQuote = quoteListing(listing, windowStart, windowEnd); }
    catch (error) { return res.status(400).json({error:error.message,code:error.code || 'invalid_parking_price'}); }
    const multipleRates = tariff.rates.hourly === null || ['daily','weekly','monthly'].some(unit=>tariff.rates[unit] !== null);
    if ((multipleRates || req.body?.expectedTariff != null) && !sameTariff(req.body?.expectedTariff, tariff)
        || req.body?.expectedTotalCents != null && req.body.expectedTotalCents !== pricingQuote.totalCents) {
      return res.status(409).json({error:'The Host changed the parking prices. Refresh the listing and review the new total before paying.',code:'stale_parking_quote'});
    }

    const cancellationPolicyVersion = bookingDate ? newScheduledCancellationPolicy(hours) : SHORT_STAY_CANCELLATION_POLICY;
    if (bookingDate && (
      cancellationPolicyVersion === LONG_STAY_CANCELLATION_POLICY && req.body?.expectedCancellationPolicyVersion !== cancellationPolicyVersion
      || req.body?.expectedCancellationPolicyVersion != null && req.body.expectedCancellationPolicyVersion !== cancellationPolicyVersion
    )) {
      return res.status(409).json({error:'Cancellation terms changed. Refresh the booking and review the cancellation notice before paying.',code:'stale_cancellation_policy'});
    }
    if (bookingDate && cancellationPolicyVersion === LONG_STAY_CANCELLATION_POLICY) {
      const ready = await supabaseAdmin.rpc('scheduled_cancellation_policy_version');
      if (ready.error || ready.data !== LONG_STAY_CANCELLATION_POLICY) return res.status(503).json({
        error:'Long-stay cancellation terms are temporarily unavailable. Please try again later.',code:'cancellation_policy_unavailable',
      });
    }

    // Host schedule is checked server-side immediately before any hold or
    // Stripe session is created. Existing confirmed bookings remain intact if
    // a Host later narrows their schedule; this only blocks NEW bookings.
    if (!isListingAvailableForWindow(listing.availability, windowStart, windowEnd, listing.time_zone)) {
      return res.status(409).json({ error: "This driveway is not available during that time. Please choose another time." });
    }

    const { data: hostProfile, error: hostError } = await supabaseAdmin
      .from("profiles")
      .select("stripe_account_id")
      .eq("id", listing.host_id)
      .single();
    if (hostError) throw hostError;

    const stripeAccountId = hostProfile?.stripe_account_id;
    if (!stripeAccountId) return res.status(409).json({ error: "This Host has not finished setting up payouts yet." });

    const account = await stripe.accounts.retrieve(stripeAccountId);
    // Match the Host dashboard's completed-onboarding rule using Stripe's
    // current state. Cached profile flags and charges alone are insufficient.
    if (account.details_submitted !== true || account.charges_enabled !== true || account.payouts_enabled !== true) {
      return res.status(409).json({
        error: "This Host has not finished Stripe verification and payouts setup. Please choose another parking space.",
        code: "host_payouts_not_ready",
      });
    }

    const { subtotalCents, serviceFeeCents, totalCents } = pricingQuote;
    if (![subtotalCents, serviceFeeCents, totalCents].every(Number.isSafeInteger)
        || subtotalCents <= 0 || totalCents < 100 || totalCents > 99999999) {
      return res.status(409).json({ error: "This listing's booking price cannot be processed. Please contact support." });
    }

    if(legalRelease&&!isNewGuest)legalAcceptance=await acceptRegisteredLegal({db:supabaseAdmin,user,body:req.body?.legalAcceptance,role:'driver',context:'driver_checkout'});
    if (isNewGuest) {
      // Contact and vehicle data become server-owned only after all price,
      // availability and connected-Host readiness checks above have passed.
      try { user = await createGuestActor(req,res,{db:supabaseAdmin,details:guestDetails,origin,expiresAt:new Date(Math.max(Date.now(),windowEnd.getTime())+30*86400_000).toISOString()}); }
      catch (error) {
        const status = [400,403,409,429].includes(error.status) ? error.status : 503;
        return res.status(status).json({error:status === 503 ? 'Guest checkout is temporarily unavailable.' : error.message,code:error.code || 'guest_unavailable'});
      }
      legalAcceptance=user.legalAcceptance||null;
    }
    const holdExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    const { data: holdId, error: holdError } = await supabaseAdmin.rpc("reserve_priced_booking_hold", {
      p_listing_id: listing.id,
      p_renter_id: user.id,
      p_spot_label: spotLabel || null,
      p_starts_at: windowStart.toISOString(),
      p_ends_at: windowEnd.toISOString(),
      p_expires_at: holdExpiresAt.toISOString(),
      p_quote: pricingQuote,
    });
    if (holdError?.code === "P0081") return res.status(409).json({error:'This parking listing is unavailable for new bookings.',code:'listing_unavailable'});
    if (["P0077","P0078"].includes(holdError?.code)) return res.status(409).json({error:holdError.message,code:holdError.code});
    if (holdError?.code === "P0063") return res.status(409).json({error:"The Host has paused this listing. Please choose another parking space.",code:"listing_paused"});
    if (holdError) {
      // Database-enforced, serialized per-Driver quotas prevent repeated
      // unpaid Checkout starts, including concurrent requests to other
      // listings. Do not create any Stripe Session when over the limit.
      if (holdError.code === "P0058") {
        const limit = checkoutRateLimit(holdError);
        if (limit.retryAfterSeconds) res.setHeader("Retry-After", String(limit.retryAfterSeconds));
        return res.status(429).json(limit);
      }
      if (holdError.code === "P0001") {
        return res.status(409).json({ error: "This spot is currently booked or being held by another driver. Please choose a different spot or time." });
      }
      throw holdError;
    }

    const metadata = {
      listing_id: String(listing.id),
      renter_id: String(user.id),
      host_id: String(listing.host_id),
      connected_account_id: stripeAccountId,
      hours: String(hours),
      subtotal_cents: String(subtotalCents),
      service_fee_cents: String(serviceFeeCents),
      total_cents: String(totalCents),
      spot_label: spotLabel,
      booking_date: bookingDate,
      cancellation_policy_version: cancellationPolicyVersion,
      ...(user.isGuest ? {guest_terms_version:user.termsVersion,guest_terms_accepted_at:user.termsAcceptedAt} : {}),
      ...(legalAcceptance?{legal_acceptance_id:legalAcceptance.id,legal_release_id:legalAcceptance.releaseId,
        legal_bundle_sha256:legalAcceptance.bundleSha256,legal_accepted_at:legalAcceptance.acceptedAt,
        ...(legalConfiguration.supplierAddress?{legal_supplier_address:legalConfiguration.supplierAddress}:{}),
        ...(legalAcceptance.consumerName?{legal_consumer_name:legalAcceptance.consumerName}:{})}:{}),
      // The server-owned Checkout hold stores the authoritative interval.
      // Metadata is a snapshot and MUST NOT override the hold in a webhook.
      scheduled_starts_at: scheduledStartsAt || "",
      property_time_zone: listing.time_zone || "",
      start_hour: startHour === null ? "" : String(startHour),
      end_hour: endHour === null ? "" : String(endHour),
      hold_id: String(holdId),
      vehicle_id: bookingVehicle.id,
      vehicle_type: bookingVehicle.vehicleType,
      vehicle_make: bookingVehicle.vehicleMake,
      vehicle_model: bookingVehicle.vehicleModel,
      vehicle_colour: bookingVehicle.vehicleColour,
      license_plate: bookingVehicle.licensePlate,
      ...(bookingEvent ? {
        event_id: String(bookingEvent.id),
        event_name: String(bookingEvent.name || "").slice(0, 300),
        event_category: String(bookingEvent.category || "community").slice(0, 40),
        event_venue_name: String(bookingEvent.venue_name || "").slice(0, 300),
        event_address: String(bookingEvent.address || "").slice(0, 400),
        event_lat: String(bookingEvent.lat),
        event_lng: String(bookingEvent.lng),
        event_starts_at: String(bookingEvent.starts_at || ""),
        event_ends_at: String(bookingEvent.ends_at || ""),
        event_timezone: String(bookingEvent.timezone || "America/Toronto").slice(0, 100),
        event_source: String(bookingEvent.source || "MyParkShare").slice(0, 100),
        event_source_url: String(bookingEvent.source_url || "").slice(0, 500),
        event_access_notes: String(bookingEvent.access_notes || "").slice(0, 500),
        event_closure_notice: String(bookingEvent.closure_notice || "").slice(0, 500),
      } : {}),
    };

    let session;
    try {
      session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        adaptive_pricing: { enabled: false },
        customer_email: user.email || undefined,
        custom_text: {submit: {message: bookingDate ? scheduledCancellationText(cancellationPolicyVersion) : BOOK_NOW_CANCELLATION_TEXT}},
        line_items: [
          {
            price_data: {
              currency: "cad",
              unit_amount: subtotalCents,
              product_data: {
                // Host titles can contain the exact street address. Keep all
                // customer-visible pre-payment copy independent of free text.
                name: "MyParkShare parking booking",
                description: `${hours} hour${hours === 1 ? "" : "s"}${spotLabel ? ` · Spot ${spotLabel}` : ""}`,
              },
            },
            quantity: 1,
          },
          {
            price_data: {
              currency: "cad",
              unit_amount: serviceFeeCents,
              product_data: { name: "MyParkShare service fee" },
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          application_fee_amount: serviceFeeCents,
          metadata,
        },
        metadata,
        success_url: user.isGuest ? `${origin}/guest-booking?checkout=returned&guest_checkout=${encodeURIComponent(holdId)}` : `${origin}/?booking_success=1&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: user.isGuest ? `${origin}/guest-booking?checkout=cancelled&guest_checkout=${encodeURIComponent(holdId)}&checkout_hold=${encodeURIComponent(holdId)}` : `${origin}/?booking_cancelled=1&checkout_hold=${encodeURIComponent(holdId)}`,
        expires_at: Math.floor(holdExpiresAt.getTime() / 1000),
      },
      { stripeAccount: stripeAccountId, apiVersion: CAD_CHECKOUT_API_VERSION }
      );
      requireCadCheckout(session, totalCents);

      // Stripe metadata is not a source of truth: record the exact session,
      // connected Host and approved price in a service-role-only hold.
      const { data: registeredHold, error: saveSessionError } = await supabaseAdmin
        .from("booking_holds")
        .update({
          stripe_checkout_session_id: session.id,
          expected_total_cents: totalCents,
          expected_connected_account_id: stripeAccountId,
          checkout_metadata: metadata,
          pricing_quote: pricingQuote,
        })
        .eq("id", holdId)
        .select("id")
        .maybeSingle();
      if (saveSessionError || !registeredHold) {
        throw saveSessionError || new Error("Unable to register a secure checkout hold.");
      }
    } catch (checkoutError) {
      if (session?.id) await stripe.checkout.sessions.expire(session.id, {}, { stripeAccount: stripeAccountId }).catch(() => {});
      await supabaseAdmin.from("booking_holds").delete().eq("id", holdId);
      throw checkoutError;
    }

    return res.status(200).json({ url: session.url });
  } catch (error) {
    if(error instanceof LegalAcceptanceError)return res.status(error.status).json({error:error.message,code:error.code});
    if (error?.code === 'public_inventory_unavailable') return res.status(503).json({error:'Parking availability could not be confirmed. Please try again.',code:error.code});
    console.error("create-checkout-session error:", error);
    return res.status(500).json({ error: error.message || "Unable to start checkout." });
  }
}

