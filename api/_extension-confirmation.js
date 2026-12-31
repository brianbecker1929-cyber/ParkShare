import {resolveBookingRecipient} from './_guest-booking.js';
import {guestBookingEmailLinks} from './_guest-email.js';
import {supabaseAdmin,getSessionWindow} from './_lib.js';
import {SUPPORT_EMAIL} from '../src/lib/supportContact.js';
import {formatBookingEmailTimes} from './_booking-email-times.js';
import {renderParkingSpotImage,deriveEmailSpotStates} from './_driveway-image.js';
import {renderHostLogoPng,renderDriverPortraitPng,renderHostPortraitPng} from './_host-logo.js';
import {sendEmail,extensionConfirmedHtml,hostExtensionConfirmedHtml} from './_email.js';

export async function sendExtensionReceipt(bookingId, addedHours, totalCents) {
  const { data: booking, error: bookingError } = await supabaseAdmin
    .from("bookings")
    .select("id, listing_id, renter_id, hours, spot_label, paid_at, booking_date, start_hour, scheduled_starts_at, property_time_zone, vehicle_type, vehicle_make, vehicle_model, vehicle_colour, license_plate, pricing_quote")
    .eq("id", bookingId)
    .single();
  if (bookingError || !booking) throw bookingError || new Error("Booking not found after extension.");

  const { data: listing } = await supabaseAdmin
    .from("listings")
    .select("address, spaces, spots, host_id")
    .eq("id", booking.listing_id)
    .single();
  let { data: renter } = await supabaseAdmin
    .from("profiles")
    .select("name, email")
    .eq("id", booking.renter_id)
    .single();
  if (!renter) renter = await resolveBookingRecipient(supabaseAdmin,booking.renter_id);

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
      amountChargedCents: totalCents,
      pricingQuote: booking.pricing_quote,
      pricingTotalCents: booking.pricing_quote?.totalCents,
      pricingHeading: 'Current reservation price',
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
      html: extensionConfirmedHtml({...shared,...(renter?.isGuest ? guestBookingEmailLinks(renter) : {})}),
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
        html: hostExtensionConfirmedHtml({ ...shared, portraitCid: hostPortraitCid, driverName: renter?.name || "MyParkShare Driver", guestRenter:Boolean(renter?.isGuest) }),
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

