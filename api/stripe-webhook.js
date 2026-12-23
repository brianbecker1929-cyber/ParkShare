// POST /api/stripe-webhook
// Configure this endpoint in Stripe to receive BOTH platform events and
// events from connected accounts. Direct-charge events include event.account.

import { SUPPORT_EMAIL } from "../src/lib/supportContact.js";
import {quoteParking} from '../src/lib/parkingPricing.js';
import { stripe, supabaseAdmin, getSessionWindow } from "./_lib.js";
import { disputeReconciliation } from "./_refund-rules.js";
import {settleInitialBooking,finishRejectedInitialBooking} from "./_initial-booking-payment.js";
import { readExtensionPayment, rejectExtensionPayment, recoverRejectedExtensionRefund } from "./_extension-payment.js";
import { reconcilePaymentRefund } from "./_refund-ledger.js";
import { paymentReconciliationTarget, applyAccountScopedBookingReconciliation } from "./_refund-dispute-account-safety.js";
import { CheckoutIntegrityError, verifyPaidCheckout, verifyBookingHoldSnapshot } from "./_checkout-integrity.js";
import { retryTransientSupabaseRead, isMissingSupabaseRow } from "./_webhook-db-retry.js";
import { isExpectedCheckoutTermination, matchesRegisteredCheckoutAccount, canFailUnpaidBooking } from "./_checkout-terminal-safety.js";
import { PaidCheckoutReferenceError, requirePaidCheckoutReference, translatePaidBookingInsertError, paidCheckoutReferenceLog } from "./_paid-checkout-reference.js";
import { sendEmail, confirmationEmailHtml, hostBookingNotificationHtml, extensionConfirmedHtml, hostExtensionConfirmedHtml } from "./_email.js";
import { renderParkingSpotImage, deriveEmailSpotStates } from "./_driveway-image.js";
import { renderHostLogoPng, renderHostPortraitPng, renderDriverPortraitPng } from "./_host-logo.js";
import { formatBookingEmailTimes } from "./_booking-email-times.js";
import { reportPaymentAlert } from "./_payment-alerts.js";

import {normaliseVehicleType} from "../src/lib/vehicleTypes.js";
import {sendDriverBookingConfirmation} from "./_booking-confirmation-delivery.js";

export const config = { api: { bodyParser: false } };

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// "Today" if the date is today in the server's local time, otherwise a
// short weekday/month/day label — matches the [SESSION_START_DATE_LABEL]
// example in the confirmation template ("Today" or "Mon, Jan 15").
function dayLabel(date, now) {
  const sameDay = date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate();
  if (sameDay) return "Today";
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

async function syncConnectedAccount(account) {
  const requirementsDue = [
    ...(account.requirements?.currently_due || []),
    ...(account.requirements?.past_due || []),
  ];
  const complete = Boolean(account.details_submitted && account.charges_enabled && account.payouts_enabled);

  const { error } = await supabaseAdmin
    .from("profiles")
    .update({
      stripe_onboarding_complete: complete,
      stripe_charges_enabled: Boolean(account.charges_enabled),
      stripe_payouts_enabled: Boolean(account.payouts_enabled),
      stripe_requirements_due: [...new Set(requirementsDue)],
    })
    .eq("stripe_account_id", account.id);
  if (error) throw error;
}

async function hostAccountForListing(listingId) {
  const { data: listing, error: listingError } = await readCheckoutDb(
    () => supabaseAdmin.from("listings")
      .select("id, host_id").eq("id", listingId).single(),
    "listing_lookup"
  );
  // CRITICAL: a 522/504/PostgREST outage is NOT a payment-integrity
  // failure and must never be converted into an automatic Stripe refund.
  if (listingError && !isMissingSupabaseRow(listingError)) throw listingError;
  const registeredListing = requirePaidCheckoutReference({ data: listing, error: listingError }, "listing_lookup");
  const { data: host, error: hostError } = await readCheckoutDb(
    () => supabaseAdmin.from("profiles")
      .select("stripe_account_id").eq("id", registeredListing.host_id).single(),
    "host_account_lookup"
  );
  if (hostError && !isMissingSupabaseRow(hostError)) throw hostError;
  const registeredHost = requirePaidCheckoutReference({ data: host, error: hostError }, "host_profile_lookup");
  // A Host's payout connection may have changed after the Driver paid:
  // do not automatically refund a paid booking on configuration drift.
  if (!registeredHost.stripe_account_id) {
    throw new PaidCheckoutReferenceError("host_account_unavailable", "account_review");
  }
  return { hostId: registeredListing.host_id, connectedAccountId: registeredHost.stripe_account_id };
}

function readCheckoutDb(query, stage) {
  return retryTransientSupabaseRead(query, {
    onRetry: (attempt) => console.warn("[webhook] retrying transient Supabase read", { stage, attempt }),
  });
}

async function validatedIntent(session, connectedAccountId, expectedConnectedAccountId, hostConnectedAccountId, expectedTotalCents, expectedApplicationFeeCents) {
  if (!connectedAccountId || connectedAccountId !== expectedConnectedAccountId
      || connectedAccountId !== hostConnectedAccountId) {
    throw new CheckoutIntegrityError("Payment is from the wrong Stripe connected account");
  }
  const intentId = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!intentId) throw new CheckoutIntegrityError("Checkout Session has no PaymentIntent");
  const intent = await stripe.paymentIntents.retrieve(intentId, {}, { stripeAccount: connectedAccountId });
  return verifyPaidCheckout({
    session,
    eventAccount: connectedAccountId,
    expectedSessionId: session.id,
    expectedConnectedAccountId,
    actualHostAccountId: hostConnectedAccountId,
    expectedTotalCents,
    expectedApplicationFeeCents,
    paymentIntent: intent,
  });
}

// Invalid payments are refunded on the originating Stripe connected account,
// not promoted into bookings or extensions. Idempotency makes retries safe.
async function refundInvalidRegisteredCheckout(session, connectedAccountId, cause) {
  console.error("[checkout-integrity] rejected paid Checkout Session:", {
    sessionId: session?.id,
    reason: cause?.message,
  });
  const paymentIntentId = typeof session?.payment_intent === "string"
    ? session.payment_intent : session?.payment_intent?.id;
  if (!connectedAccountId || !paymentIntentId || !session?.id) {
    throw new CheckoutIntegrityError("Rejected payment requires manual investigation; payment/account details missing");
  }
  await stripe.refunds.create({
    payment_intent: paymentIntentId,
    reason: "requested_by_customer",
    refund_application_fee: true,
    metadata: { parkshare_reason: "invalid_registered_checkout", checkout_session_id: session.id },
  }, {
    stripeAccount: connectedAccountId,
    idempotencyKey: `integrity-reject-${session.id}`,
  });
}

async function confirmBooking(session, connectedAccountId, hold, event) {
  // NEVER use Stripe-provided metadata as a booking source of truth. A
  // Standard connected-account Host can create arbitrary paid sessions.
  const metadata = verifyBookingHoldSnapshot(hold);
  const listingId = Number(hold.listing_id);
  const hours = Number(metadata.hours);
  const totalCents = Number(hold.expected_total_cents);
  // New holds carry a trusted property-local time-zone snapshot and a
  // canonical UTC start. The hold, not connected-account Stripe metadata,
  // decides the actual reserved interval. Historical pre-rollout holds
  // retain their existing legacy UTC treatment rather than being moved.
  const canonicalScheduled = Boolean(metadata.booking_date && metadata.scheduled_starts_at);
  if (canonicalScheduled) {
    const heldStart = new Date(hold.starts_at).getTime();
    const claimedStart = new Date(metadata.scheduled_starts_at).getTime();
    if (!metadata.property_time_zone || !Number.isFinite(heldStart) ||
        !Number.isFinite(claimedStart) || claimedStart !== heldStart) {
      throw new CheckoutIntegrityError("Trusted scheduled start differs from registered hold");
    }
  }
  const chargeAccountId = connectedAccountId;
  const host = await hostAccountForListing(listingId);
  if (String(metadata.host_id) !== String(host.hostId)) {
    throw new CheckoutIntegrityError("Checkout listing ownership has changed");
  }
  const { paymentIntentId, chargeId } = await validatedIntent(
    session, connectedAccountId, hold.expected_connected_account_id,
    host.connectedAccountId, totalCents, Number(metadata.service_fee_cents)
  );

  // A paid checkout can arrive after a Driver's profile was deleted or
  // from a misrouted environment. Check its FK parent before inserting.
  // Never synthesize profiles or auto-refund a genuine charged customer.
  const { data: renterProfile, error: renterError } = await readCheckoutDb(
    () => supabaseAdmin.from("profiles")
      .select("id").eq("id", hold.renter_id).single(),
    "paid_renter_reference_lookup"
  );
  requirePaidCheckoutReference({ data: renterProfile, error: renterError }, "renter_profile_lookup");

  const row = {
    listing_id: listingId,
    renter_id: hold.renter_id,
    hours,
    total: totalCents / 100,
    subtotal: Number(metadata.subtotal_cents || 0) / 100,
    service_fee: Number(metadata.service_fee_cents || 0) / 100,
    status: "confirmed",
    stripe_checkout_session_id: session.id,
    stripe_payment_intent_id: paymentIntentId,
    stripe_charge_id: chargeId,
    stripe_connected_account_id: chargeAccountId,
    spot_label: metadata.spot_label || null,
    booking_date: metadata.booking_date || null,
    // Write the registered UTC hold start as a canonical booking instant.
    scheduled_starts_at: canonicalScheduled ? new Date(hold.starts_at).toISOString() : null,
    property_time_zone: metadata.property_time_zone || null,
    start_hour: metadata.booking_date && metadata.start_hour != null && metadata.start_hour !== "" ? Number(metadata.start_hour) : null,
    end_hour: metadata.booking_date && metadata.end_hour != null && metadata.end_hour !== "" ? Number(metadata.end_hour) : null,
    vehicle_profile_id: metadata.vehicle_id || null,
    vehicle_type: normaliseVehicleType(metadata.vehicle_type) || null,
    vehicle_make: metadata.vehicle_make || null,
    vehicle_model: metadata.vehicle_model || null,
    vehicle_colour: metadata.vehicle_colour || null,
    license_plate: metadata.license_plate || null,
    ...(metadata.event_id ? {
      event_id: Number(metadata.event_id),
      event_name: metadata.event_name || null,
      event_category: metadata.event_category || null,
      event_venue_name: metadata.event_venue_name || null,
      event_address: metadata.event_address || null,
      event_lat: metadata.event_lat === "" ? null : Number(metadata.event_lat),
      event_lng: metadata.event_lng === "" ? null : Number(metadata.event_lng),
      event_starts_at: metadata.event_starts_at || null,
      event_ends_at: metadata.event_ends_at || null,
      event_timezone: metadata.event_timezone || "America/Toronto",
      event_source: metadata.event_source || null,
      event_source_url: metadata.event_source_url || null,
      event_access_notes: metadata.event_access_notes || null,
      event_closure_notice: metadata.event_closure_notice || null,
    } : {}),
    paid_at: new Date().toISOString(),
  };

  if (hold.pricing_quote) {
    // Preserve Book Now's payment-time start. Reproduce the frozen tariff at
    // that instant; never grant a different month or silently alter the bill.
    try {
      const start=row.scheduled_starts_at || row.paid_at;
      const quote=quoteParking({...hold.pricing_quote,startsAt:start,endsAt:new Date(new Date(start).getTime()+hours*3600_000)});
      if (quote.totalCents!==totalCents || quote.subtotalCents!==Math.round(row.subtotal*100)
          || quote.serviceFeeCents!==Math.round(row.service_fee*100)) throw new Error('Parking price changed at settlement');
      row.pricing_quote=quote;
    } catch { throw new CheckoutIntegrityError('The paid parking interval no longer matches the accepted price'); }
  }
  let settlement;
  try {
    settlement=await settleInitialBooking({event,hold,row,stripe,db:supabaseAdmin,reconcile:reconcilePaymentRefund});
  } catch(error) {
    throw translatePaidBookingInsertError(error);
  }
  if (settlement.applied) {
    await sendBookingConfirmationEmail(settlement.booking).catch(err => {
      console.error("Failed to send booking confirmation email:", err);
    });
  } else if (settlement.refund_required) {
    await reportPaymentAlert('paid_checkout_rejected', {eventId: event.id, sessionId: session.id,
      connectedAccountId, bookingId: Number(settlement.booking.id), livemode: event.livemode});
  }

}

// Only a server-created pending extension, registered under the actual
// Stripe Checkout Session ID, can increase a reservation's duration.
async function confirmExtension(session, connectedAccountId, pending, event) {
  const bookingId = Number(pending.booking_id);
  const addedHours = Number(pending.added_hours);
  const totalCents = Number(pending.expected_total_cents);
  const { data: booking, error: bookingError } = await supabaseAdmin
    .from("bookings")
    .select("id, listing_id, renter_id, status, hours, stripe_connected_account_id")
    .eq("id", bookingId)
    .single();
  const registeredBooking = requirePaidCheckoutReference({ data: booking, error: bookingError }, "extension_parent_booking");
  if (registeredBooking.status !== "confirmed"
      || String(registeredBooking.renter_id) !== String(pending.renter_id)
      || registeredBooking.stripe_connected_account_id !== connectedAccountId) {
    throw new CheckoutIntegrityError("Paid extension does not match an eligible Driver booking");
  }
  const host = await hostAccountForListing(booking.listing_id);
  const { paymentIntentId, chargeId } = await validatedIntent(
    session, connectedAccountId, pending.expected_connected_account_id,
    host.connectedAccountId, totalCents, Number(pending.expected_service_fee_cents)
  );
  if (!Number.isFinite(addedHours) || addedHours <= 0 || addedHours > 24) {
    throw new CheckoutIntegrityError("Extension duration is not a valid trusted value");
  }

  const payment = await readExtensionPayment({session, account:connectedAccountId, pending, stripe});
  if (payment.hasReversal) {
    await rejectExtensionPayment({event, pending, stripe, db:supabaseAdmin, payment, reconcile:reconcilePaymentRefund});
    return;
  }

  // The service-role-only Postgres function inserts the extension AND extends
  // bookings.hours under one listing-scoped lock and database transaction.
  // An update conflict rolls BOTH back. Stripe retries can safely re-enter.
  // Requires the separately approved SQL proposal before QA deployment.
  const { data: rpcRows, error: applyError } = await supabaseAdmin.rpc(
    "apply_paid_booking_extension",
    {
      p_checkout_session_id: session.id,
      p_booking_id: bookingId,
      p_renter_id: pending.renter_id,
      p_added_hours: addedHours,
      p_expected_total_cents: totalCents,
      p_payment_intent_id: paymentIntentId,
      p_charge_id: chargeId,
      p_connected_account_id: connectedAccountId,
      p_paid_at: new Date().toISOString(),
    }
  );
  if (applyError) {
    // Return webhook 500 for replay/manual reconciliation; NEVER reply 200
    // when a paid extension could not be attached to the booking.
    console.error("[extension-reconciliation] paid extension NOT APPLIED", {
      sessionId: session.id, bookingId, code: applyError.code,
    });
    throw applyError;
  }
  const application = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  if (!application || typeof application.applied !== "boolean") {
    throw new Error("Paid extension did not return a trustworthy transaction result.");
  }
  if (!application.applied) return; // completed atomically in an earlier delivery

  await sendExtensionConfirmedEmail(bookingId, addedHours, totalCents).catch(err => {
    // Same non-blocking pattern as the original booking confirmation email —
    // the extension itself is already paid for and recorded above; a failed
    // email should never turn into a Stripe retry of the whole webhook.
    console.error("Failed to send extension confirmation email:", err);
  });
}

async function sendExtensionConfirmedEmail(bookingId, addedHours, totalCents) {
  const { data: booking, error: bookingError } = await supabaseAdmin
    .from("bookings")
    .select("id, listing_id, renter_id, hours, spot_label, paid_at, booking_date, start_hour, scheduled_starts_at, property_time_zone, vehicle_type, vehicle_make, vehicle_model, vehicle_colour, license_plate")
    .eq("id", bookingId)
    .single();
  if (bookingError || !booking) throw bookingError || new Error("Booking not found after extension.");

  const { data: listing } = await supabaseAdmin
    .from("listings")
    .select("address, spaces, spots, host_id")
    .eq("id", booking.listing_id)
    .single();
  const { data: renter } = await supabaseAdmin
    .from("profiles")
    .select("name, email")
    .eq("id", booking.renter_id)
    .single();

  let hostName = "your host";
  let hostEmail;
  if (listing?.host_id) {
    const { data: host } = await supabaseAdmin.from("profiles").select("name, email").eq("id", listing.host_id).single();
    hostName = host?.name || hostName;
    // Notify the authoritative listing Host, never a checkout-supplied address.
    // Avoid adding the same mailbox twice when the Host is also the Driver.
    const email = host?.email?.trim();
    if (email && email.toLowerCase() !== renter?.email?.trim().toLowerCase()) hostEmail = email;
  }

  if (!renter?.email && !hostEmail) return;

  // booking.hours already reflects this extension (confirmExtension() above
  // updated it before calling this function), so getSessionWindow() here
  // gives the NEW end time directly — no separate "add addedHours" math
  // needed.
  const { start, end } = getSessionWindow(booking);
  const times = formatBookingEmailTimes(start, end, new Date(), booking.property_time_zone || "UTC");

  const addedTimeStr = addedHours === 0.5 ? "30 minutes" : `${addedHours} hour${addedHours === 1 ? "" : "s"}`;
  const amountChargedStr = `${(totalCents / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD" })} CAD`;

  const chosenIndex = booking.spot_label
    ? booking.spot_label.trim().toUpperCase().charCodeAt(0) - 65
    : null;
  const spotStates = deriveEmailSpotStates(listing || {}, chosenIndex);

  const attachments = [];
  let logoCid, portraitCid;
  let spotImageCid;
  try {
    const imageBuffer = await renderParkingSpotImage(spotStates, chosenIndex, booking);
    spotImageCid = "parking-spot-ext-" + booking.id;
    attachments.push({
      filename: "parking-spot.png",
      content: imageBuffer.toString("base64"),
      content_id: spotImageCid,
    });
  } catch (err) {
    console.error("Failed to generate parking spot image for extension email (sending without it):", err);
  }

  try {
    const logoBuffer = await renderHostLogoPng();
    logoCid = "parkshare-signature-logo-ext-" + booking.id;
    attachments.push({ filename: "parkshare-signature-logo.png", content: logoBuffer.toString("base64"), content_id: logoCid });
  } catch (err) {
    console.error("Using hosted signature logo for extension email:", err);
  }
  try {
    const portrait = await renderDriverPortraitPng();
    portraitCid = "parkshare-parker-portrait-ext-" + booking.id;
    attachments.push({ filename: "parkshare-parker-portrait.png", content: portrait.toString("base64"), content_id: portraitCid });
  } catch (err) {
    console.error("Using hosted Parker portrait for extension email:", err);
  }

  const address = listing?.address || "";

  const shared = {
      logoCid,
      portraitCid,
      bookingId: booking.id,
      renterName: renter?.name || "there",
      hostName,
      address,
      locationId: booking.listing_id,
      spotLabel: booking.spot_label,
      addedTime: addedTimeStr,
      amountCharged: amountChargedStr,
      timeZoneLabel: times.timeZoneLabel,
      newEndTime: times.endTimeStr,
      newEndDateFull: times.exitDateFull,
      vehicleSummary: [booking.vehicle_make, booking.vehicle_model, booking.vehicle_colour].filter(Boolean).join(" · ") || "Vehicle not specified",
      vehiclePlate: booking.license_plate || "Not provided",
      spotImageCid,
      directionsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
      manageReservationUrl: `https://www.myparkshare.ca/?view_booking=${booking.id}`,
      extendUrl: `https://www.myparkshare.ca/?extend_booking=${booking.id}`,
      supportEmail: process.env.SUPPORT_EMAIL || SUPPORT_EMAIL,
      supportPhone: process.env.SUPPORT_PHONE || "(555) 123-4567",
  };
  const notifications = [];
  if (renter?.email) notifications.push({
    audience: "Driver",
    send: () => sendEmail({
      to: renter.email,
      subject: `Extension confirmed — +${addedTimeStr} added`,
      html: extensionConfirmedHtml(shared),
      attachments,
    }),
  });
  if (hostEmail) {
    const hostAttachments = attachments.filter(file => file.content_id !== portraitCid);
    let hostPortraitCid;
    try {
      const portrait = await renderHostPortraitPng();
      hostPortraitCid = "parkshare-william-portrait-ext-" + booking.id;
      hostAttachments.push({ filename: "parkshare-william-portrait.png", content: portrait.toString("base64"), content_id: hostPortraitCid });
    } catch (err) {
      console.error("Using hosted William portrait for extension email:", err);
    }
    notifications.push({
      audience: "Host",
      send: () => sendEmail({
        to: hostEmail,
        subject: `Parking extended — Spot ${booking.spot_label || "—"} (+${addedTimeStr})`,
        html: hostExtensionConfirmedHtml({ ...shared, portraitCid: hostPortraitCid, driverName: renter?.name || "MyParkShare Driver" }),
        attachments: hostAttachments,
      }),
    });
  }
  // Attempt each private notification even when the other recipient fails.
  const outcomes = await Promise.allSettled(notifications.map(notification =>
    Promise.resolve().then(notification.send)));
  outcomes.forEach((outcome, index) => {
    if (outcome.status === "rejected") console.error(
      `Extension ${notifications[index].audience} notification failed:`, outcome.reason);
  });
}

async function sendBookingConfirmationEmail(booking) {
  const { data: listing } = await supabaseAdmin
    .from("listings")
    .select("title, address, spaces, spots, host_id")
    .eq("id", booking.listing_id)
    .single();
  const { data: renter } = await supabaseAdmin
    .from("profiles")
    .select("name, email")
    .eq("id", booking.renter_id)
    .single();
  let hostEmail = null;
  let hostName = "your host";
  if (listing?.host_id) {
    const { data: host } = await supabaseAdmin.from("profiles").select("name, email").eq("id", listing.host_id).single();
    hostName = host?.name || hostName;
    hostEmail = host?.email || null;
  }

  const { start, end, isAdvance } = getSessionWindow(booking);
  const formattedTimes = formatBookingEmailTimes(start, end, new Date(), booking.property_time_zone || "UTC");

  // Show the saved checkout total, including the service fee, to both
  // recipients. This is the Driver's charge, rather than the Host's payout.
  const amountCharged = booking.total != null && Number.isFinite(Number(booking.total))
    ? `${Number(booking.total).toLocaleString("en-CA", { style: "currency", currency: "CAD" })} CAD`
    : "Not provided";
  const chosenIndex = booking.spot_label
    ? booking.spot_label.trim().toUpperCase().charCodeAt(0) - 65
    : null;
  const spotStates = deriveEmailSpotStates(listing || {}, chosenIndex);

  let attachments;
  let spotImageCid;
  try {
    const imageBuffer = await renderParkingSpotImage(spotStates, chosenIndex, booking);
    spotImageCid = "parking-spot-" + booking.id;
    attachments = [{
      filename: "parking-spot.png",
      content: imageBuffer.toString("base64"),
      content_id: spotImageCid,
    }];
  } catch (err) {
    console.error("Failed to generate parking spot image (sending confirmation without it):", err);
  }

  const address = listing?.address || "";

  // Generate the same approved William-and-Parker signature logo for both
  // booking recipients. Each email has its own attachment list, keeping
  // customer and Host email content separate.
  let hostLogoCid;
  const bookingAttachments = [...(attachments || [])];
  try {
    const logoBuffer = await renderHostLogoPng();
    hostLogoCid = "parkshare-signature-logo-" + booking.id;
    bookingAttachments.push({
      filename: "parkshare-signature-logo.png",
      content: logoBuffer.toString("base64"),
      content_id: hostLogoCid,
    });
  } catch (err) {
    console.error("Unable to embed booking signature logo; using hosted PNG fallback:", err);
  }
  let driverPortraitCid;
  const driverAttachments = [...bookingAttachments];
  if (renter?.email) {
    try {
      const portrait = await renderDriverPortraitPng();
      driverPortraitCid = "parkshare-parker-portrait-" + booking.id;
      driverAttachments.push({ filename: "parkshare-parker-portrait.png", content: portrait.toString("base64"), content_id: driverPortraitCid });
    } catch (err) {
      console.error("Unable to embed Driver Parker portrait; using hosted fallback:", err);
    }
  }

  // Separate host notification prevents exposing renter email and unrelated
  // confirmation content through CC.
  const notifications = [];
  if (renter?.email) notifications.push(sendDriverBookingConfirmation(supabaseAdmin, booking, {
    to: renter.email,
    subject: isAdvance ? "Booking confirmed — " + (listing?.title || "MyParkShare") : "Parking authorized — " + (listing?.title || "MyParkShare"),
    html: confirmationEmailHtml({
      bookingId: booking.id,
      renterName: renter.name || "there",
      hostName,
      address,
      locationId: booking.listing_id,
      spotLabel: booking.spot_label,
      confirmationNumber: "PK-" + booking.id,
      amountCharged,
      startDateLabel: formattedTimes.startDateLabel,
      timeZoneLabel: formattedTimes.timeZoneLabel,
      startTimeStr: formattedTimes.startTimeStr,
      entryDateFull: formattedTimes.entryDateFull,
      endTimeStr: formattedTimes.endTimeStr,
      exitDateFull: formattedTimes.exitDateFull,
      vehicleSummary: [booking.vehicle_make, booking.vehicle_model, booking.vehicle_colour].filter(Boolean).join(" · ") || "Vehicle not specified",
      vehiclePlate: booking.license_plate || "Not provided",
      spotImageCid,
      logoCid: hostLogoCid,
      portraitCid: driverPortraitCid,
      directionsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
      // TODO: confirm this route actually exists in your app — this is a
      // guess based on common patterns, not read from your frontend router.
      manageReservationUrl: `https://www.myparkshare.ca/?view_booking=${booking.id}`,
      supportEmail: process.env.SUPPORT_EMAIL || SUPPORT_EMAIL,
      supportPhone: process.env.SUPPORT_PHONE || "(555) 123-4567",
    }),
    attachments: driverAttachments,
  }));
  if (hostEmail && hostEmail.toLowerCase() !== renter?.email?.toLowerCase()) {
    // The Host receives the shared brand logo and their separate William
    // portrait. The Renter never receives Host-only artwork.
    let hostPortraitCid;
    const hostAttachments = [...bookingAttachments];
    try {
      const portraitBuffer = await renderHostPortraitPng();
      hostPortraitCid = "parkshare-william-portrait-" + booking.id;
      hostAttachments.push({
        filename: "parkshare-william-portrait.png",
        content: portraitBuffer.toString("base64"),
        content_id: hostPortraitCid,
      });
    } catch (err) {
      console.error("Unable to embed Host William portrait; using hosted fallback:", err);
    }
    notifications.push(sendEmail({
      to: hostEmail,
      subject: "New driveway reservation — Spot " + (booking.spot_label || "—"),
      html: hostBookingNotificationHtml({
        hostName,
        address,
        driverName: renter?.name || "MyParkShare Driver",
        spotLabel: booking.spot_label,
        vehicle: booking,
        startLabel: formattedTimes.hostStartLabel,
        endLabel: formattedTimes.hostEndLabel,
        timeZoneLabel: formattedTimes.timeZoneLabel,
        startTimeStr: formattedTimes.startTimeStr,
        entryDateFull: formattedTimes.entryDateFull,
        endTimeStr: formattedTimes.endTimeStr,
        exitDateFull: formattedTimes.exitDateFull,
        bookingId: booking.id,
        amountCharged,
        spotImageCid,
        logoCid: hostLogoCid,
        portraitCid: hostPortraitCid,
      }),
      attachments: hostAttachments,
    }));
  }
  // A failure on one email doesn't prevent attempting the other recipient.
  const outcomes = await Promise.allSettled(notifications);
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") console.error("Booking notification email failed:", outcome.reason);
  }
}

async function processPaidCheckout(session, connectedAccountId, event) {
  if (session.payment_status !== "paid") return;

  // Stripe can retry an already handled webhook after its short-lived hold
  // has been deleted. This check MUST precede the missing-hold rejection.
  const { data: existingBooking, error: bookedError } = await readCheckoutDb(
    () => supabaseAdmin.from("bookings").select("id,application_state,checkout_rejection_reason,total,stripe_checkout_session_id,stripe_payment_intent_id,stripe_charge_id,stripe_connected_account_id")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "booking_idempotency_lookup"
  );
  if (bookedError) throw bookedError;
  if (existingBooking) {
    if(existingBooking.application_state === "rejected") {
      await finishRejectedInitialBooking({event,booking:existingBooking,stripe,db:supabaseAdmin,reconcile:reconcilePaymentRefund});
      await reportPaymentAlert('paid_checkout_rejected', {eventId: event.id, sessionId: session.id,
        connectedAccountId, bookingId: Number(existingBooking.id), livemode: event.livemode});
    }
    return;
  }
  const { data: existingExtension, error: extendedError } = await readCheckoutDb(
    () => supabaseAdmin.from("booking_extensions").select("id, application_state")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "extension_idempotency_lookup"
  );
  if (extendedError) throw extendedError;
  if (existingExtension?.application_state === "applied") return;

  // An extension intentionally has BOTH a hold and a pending record. Route
  // by server registration before considering the new-booking hold path.
  const { data: pending, error: pendingError } = await readCheckoutDb(
    () => supabaseAdmin.from("pending_booking_extensions")
      .select("booking_id, renter_id, added_hours, expected_total_cents, expected_service_fee_cents, expected_connected_account_id, stripe_checkout_session_id, hold_id")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "pending_extension_lookup"
  );
  if (pendingError) throw pendingError;
  if (pending) {
    if (existingExtension?.application_state === "rejected") {
      await rejectExtensionPayment({event, pending, stripe, db:supabaseAdmin, reconcile:reconcilePaymentRefund});
      return;
    }
    try {
      await confirmExtension(session, connectedAccountId, pending, event);
    } catch (error) {
      if (!(error instanceof CheckoutIntegrityError)) throw error;
      await rejectExtensionPayment({event, pending, stripe, db:supabaseAdmin, reconcile:reconcilePaymentRefund});
    }
    return;
  }
  if (existingExtension) throw new Error("Rejected extension registration missing; requires reconciliation");
  const { data: hold, error: holdError } = await readCheckoutDb(
    () => supabaseAdmin.from("booking_holds")
      .select("id, listing_id, renter_id, spot_label, starts_at, ends_at, expected_total_cents, expected_connected_account_id, checkout_metadata, stripe_checkout_session_id, pricing_quote")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "registered_hold_lookup"
  );
  if (holdError) throw holdError;
  if (hold) {
    if(hold.expected_connected_account_id !== connectedAccountId)throw new Error("Registered checkout account mismatch");
    try {
      await confirmBooking(session, connectedAccountId, hold, event);
    } catch (error) {
      if (!(error instanceof CheckoutIntegrityError)) throw error;
      await refundInvalidRegisteredCheckout(session, connectedAccountId, error);
    }
    return;
  }

  // Standard connected accounts may process unrelated transactions.
  // An unknown Stripe Session has NO trustworthy link to ParkShare, so
  // do not confirm it AND do not refund someone else's business payment.
  // An orphaned ParkShare Checkout requires separate payment reconciliation.
  console.warn("[checkout-integrity] ignored unregistered connected-account payment", {
    sessionId: session.id, connectedAccountId,
  });
}

// A signed expired/async-failed Checkout notification is NOT permission to
// mutate a paid booking. Stripe may redeliver or reorder events. Only perform
// cleanup for a still-unpaid terminal session, on its verified connected
// account and exact registered service-role hold/pending extension.
// This is read/cleanup logic only: it never creates charges or refunds.
async function processCheckoutTermination(event) {
  const session = event.data?.object;
  const connectedAccountId = event.account;
  if (!session?.id || !connectedAccountId) return;

  // The event snapshot may be stale. Fetch the actual Session directly from
  // the *same* Stripe connected account, before modifying database records.
  const current = await stripe.checkout.sessions.retrieve(
    session.id, {}, { stripeAccount: connectedAccountId }
  );
  if (typeof event.livemode !== "boolean" ||
      event.livemode !== session.livemode ||
      !isExpectedCheckoutTermination(session, current, event.type, connectedAccountId)) {
    console.warn("[checkout-terminal] ignored nonterminal or mismatched session", {
      eventId: event.id, sessionId: session.id, eventType: event.type,
      connectedAccountId,
    });
    return;
  }

  // Never change a confirmed, refunded, disputed or otherwise paid booking
  // back to "payment_failed". This check also protects already-finalized
  // Stripe Checkout sessions whose booking hold has been consumed.
  const { data: booking, error: bookingError } = await readCheckoutDb(
    () => supabaseAdmin.from("bookings")
      .select("id, status, paid_at, stripe_connected_account_id")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "terminal_booking_lookup"
  );
  if (bookingError) throw bookingError;
  if (booking && !canFailUnpaidBooking(booking, connectedAccountId)) return;

  const { data: hold, error: holdError } = await readCheckoutDb(
    () => supabaseAdmin.from("booking_holds")
      .select("id, expected_connected_account_id")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "terminal_registered_hold_lookup"
  );
  if (holdError) throw holdError;

  const { data: pending, error: pendingError } = await readCheckoutDb(
    () => supabaseAdmin.from("pending_booking_extensions")
      .select("id, hold_id, expected_connected_account_id")
      .eq("stripe_checkout_session_id", session.id).maybeSingle(),
    "terminal_pending_extension_lookup"
  );
  if (pendingError) throw pendingError;

  if (pending) {
    if (!matchesRegisteredCheckoutAccount(pending, connectedAccountId)) return;
    if (hold && String(pending.hold_id) !== String(hold.id)) {
      throw new Error("Contradictory extension hold registration");
    }
    const { error } = await supabaseAdmin.rpc("release_unpaid_extension_checkout", {
      p_checkout_session_id:session.id, p_connected_account_id:connectedAccountId,
    });
    if (error) throw error;
    return;
  }
  if (hold && !matchesRegisteredCheckoutAccount(hold, connectedAccountId)) return;
  if (booking && !hold && !pending) {
    // A historic unpaid booking may exist without a current hold. Only
    // fail it if this same connected account owns it and it is still pending.
    if (!canFailUnpaidBooking(booking, connectedAccountId)) return;
  }
  if (!hold && !pending && !booking) return;

  if (hold) {
    const { error } = await supabaseAdmin.from("booking_holds").delete()
      .eq("id", hold.id)
      .eq("stripe_checkout_session_id", session.id)
      .eq("expected_connected_account_id", connectedAccountId);
    if (error) throw error;
  }
  if (event.type === "checkout.session.async_payment_failed" && booking) {
    // Defense in depth: second status predicate prevents a paid booking
    // transitioning if a paid webhook was processed after the initial read.
    const { error } = await supabaseAdmin.from("bookings")
      .update({ status: "payment_failed" })
      .eq("id", booking.id)
      .eq("stripe_checkout_session_id", session.id)
      .eq("stripe_connected_account_id", connectedAccountId)
      .eq("status", "pending")
      .is("paid_at", null);
    if (error) throw error;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end("Method not allowed");
  }

  let event;
  try {
    const rawBody = await readRawBody(req);
    event = stripe.webhooks.constructEvent(rawBody, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error("Webhook signature verification failed:", error.message);
    return res.status(400).send(`Webhook Error: ${error.message}`);
  }

  // Log only correlation identifiers, never payloads, addresses or credentials.
  const deliveryContext = {
    eventId: event.id,
    eventType: event.type,
    objectId: event.data?.object?.id || null,
    connectedAccountId: event.account || null,
    livemode: event.livemode,
    deploymentId: process.env.VERCEL_DEPLOYMENT_ID || null,
    branch: process.env.VERCEL_GIT_COMMIT_REF || null,
  };

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        await processPaidCheckout(session, event.account || null, event);
        break;
      }

      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        await processCheckoutTermination(event);
        break;
      }

      case "account.updated":
        await syncConnectedAccount(event.data.object);
        break;

      // All refund notifications reconcile the same current, account-scoped
      // history. The ledger and parent totals commit in one SQL transaction.
      case "charge.refunded":
      case "refund.created":
      case "refund.updated":
      case "refund.failed": {
        await recoverRejectedExtensionRefund({ event, stripe, db: supabaseAdmin });
        await reconcilePaymentRefund({ event, stripe, db: supabaseAdmin });
        if (event.type === 'refund.failed' || event.type === 'refund.updated' && event.data.object.status === 'failed') {
          await reportPaymentAlert('refund_failed', {eventId: event.id, refundId: event.data.object.id,
            connectedAccountId: event.account || null, livemode: event.livemode});
        }
        break;
      }

      case "charge.dispute.created": {
        const reconciliation = disputeReconciliation(event.data.object);
        const target = paymentReconciliationTarget(event, "charge", reconciliation?.chargeId);
        if (target) {
          await applyAccountScopedBookingReconciliation(supabaseAdmin, target,
            { status: reconciliation.status }, {
              label: "charge_dispute_created",
              // Do not overwrite settled refund records with a late dispute.
              excludeStatuses: ["refunded"],
            });
          // The extension has its own Stripe charge. Record dispute evidence
          // only for that charge on its originating connected account.
          const { error: extensionError } = await supabaseAdmin
            .from("booking_extensions")
            .update({ charge_disputed: true })
            .eq("stripe_charge_id", reconciliation.chargeId)
            .eq("stripe_connected_account_id", event.account);
          if (extensionError) throw extensionError;
        }
        break;
      }

      default:
        break;
    }

    console.info?.("[stripe-webhook] processed", deliveryContext);
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("[stripe-webhook] failed", deliveryContext);
    const paidCheckout = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)
      && event.data?.object?.payment_status === 'paid';
    await reportPaymentAlert(paidCheckout ? 'paid_checkout_needs_review' : 'webhook_processing_failed', {
      eventId: event.id, sessionId: paidCheckout ? event.data.object.id : null,
      connectedAccountId: event.account || null, livemode: event.livemode,
    });
    const referenceNotice = paidCheckoutReferenceLog(error, {
      eventId: event.id,
      sessionId: event.data?.object?.id,
      eventType: event.type,
      connectedAccountId: event.account || null,
      livemode: event.livemode,
    });
    if (referenceNotice) {
      // A durable payment audit / operator reconciliation is required.
      // Keep HTTP 500 for signed Stripe retry; no refund or synthetic booking.
      console.error("[paid-checkout-reference]", referenceNotice);
    } else {
      console.error(`Webhook handler failed for ${event.type}:`, error);
    }
    return res.status(500).json({ error: "Webhook processing failed" });
  }
}
