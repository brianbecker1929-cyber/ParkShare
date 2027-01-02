// api/_email.js
import { deploymentAppUrl } from "./_deployment-app-url.js";
import {savedPricingReceipt,formatParkingCents} from '../src/lib/bookingPricingPresentation.js';
import {scheduledCancellationText,BOOK_NOW_CANCELLATION_TEXT} from '../src/lib/bookingCancellation.js';
//
// Shared email sending helper, used by stripe-webhook.js (booking
// confirmation) and send-reminders.js (halfway + ending reminders).
//
// Requires these environment variables:
//   RESEND_API_KEY — from resend.com/api-keys
//   EMAIL_FROM     — a sender address on a domain you've verified in Resend,
//                     e.g. "ParkShare <bookings@myparkshare.ca>". Until a
//                     domain is verified, Resend only lets you send to your
//                     own account email using onboarding@resend.dev — fine
//                     for testing, not for real users.
//
// All five notifications share the approved compact Booking Ticket layout.
// Customer fields are escaped; booking-specific images remain inline CID PNGs.

import { fillTemplate } from "./emails/_render.js";
import confirmationTemplate from "./emails/templates/_parking-confirmation.template.js";
import hostBookingTemplate from "./emails/templates/_host-booking.template.js";
import endingReminderTemplate from "./emails/templates/_reminder-ending.template.js";
import halfwayReminderTemplate from "./emails/templates/_reminder-halfway.template.js";
import extensionConfirmedTemplate from "./emails/templates/_extension-confirmed.template.js";
import hostExtensionConfirmedTemplate from "./emails/templates/_host-extension-confirmed.template.js";
import refundConfirmedTemplate from "./emails/templates/_refund-confirmed.template.js";

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || "MyParkShare <onboarding@resend.dev>";

// Keep customer Reply-To optional: booking and reminder messages retain their
// existing behavior, while contact-form messages can be answered with Reply.
export function buildEmailPayload({ to, cc, subject, html, attachments, replyTo }) {
  return {
    from: EMAIL_FROM,
    to: [to],
    cc: cc ? [cc] : undefined,
    reply_to: replyTo || undefined,
    subject,
    html,
    attachments: attachments && attachments.length ? attachments : undefined,
  };
}

export async function sendEmail({ to, cc, subject, html, attachments, replyTo }, options) {
  return sendEmailPayload(buildEmailPayload({ to, cc, subject, html, attachments, replyTo }), options);
}

// The reminder worker persists this exact payload before its first attempt.
// Provider retries must reuse both the same key and the same request body.
export async function sendEmailPayload(payload, { idempotencyKey } = {}) {
  if (!RESEND_API_KEY) {
    console.error("[_email] RESEND_API_KEY is not set — skipping send:", payload.subject);
    return { skipped: true };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend API error (${res.status}): ${body}`);
  }
  return res.json();
}


// Preserve production email URLs by default, while routing all QA emails to
// the separate APP_URL. This also rewrites legacy absolute links in template
// HTML and passed-in booking URLs, so QA messages cannot link to live bookings.
const LIVE_EMAIL_ORIGIN = "https://www.myparkshare.ca";

function emailOrigin() {
  const configured = deploymentAppUrl(process.env)?.trim();
  if (!configured) return LIVE_EMAIL_ORIGIN;
  let url;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("APP_URL must be an absolute HTTPS website origin");
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password
      || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("APP_URL must be an HTTPS origin without credentials, paths or query parameters");
  }
  return url.origin;
}

// Deliberately omit message content, names, addresses and contact details.
// The recipient signs in to the existing participant-scoped conversation.
export function messageNotificationHtml({bookingId} = {}) {
  const path = Number.isSafeInteger(bookingId) && bookingId > 0
    ? `/parking?message_booking=${bookingId}` : '/messages';
  const href = escapeBookingHtml(emailOrigin() + path);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>New MyParkShare message</title></head><body style="font-family:Arial,sans-serif;color:#0E1B2E;background:#FAF7F0;padding:24px"><main style="max-width:560px;margin:auto;background:#fff;padding:24px"><h1 style="font-size:24px">New MyParkShare message</h1><p>You have a new message on MyParkShare.</p><p><a href="${href}" style="color:#0E1B2E;font-weight:bold">Open your messages</a></p><p>Sign in to read and reply securely. The message is available in your MyParkShare account.</p><p style="font-size:12px">This is an automatic notification. Replies to this email are not monitored.</p></main></body></html>`;
}

function renderEnvironmentEmail(template, variables, guest = false, contactOnly = false) {
  let scopedTemplate = guest ? template.replace(/<!--ps-message-action-->[\s\S]*?<!--\/ps-message-action-->/g, "") : template;
  if (contactOnly) scopedTemplate = scopedTemplate.replace(/>(?:View Booking|Add More Time|Add Additional Time)<\/a>/g,'>Contact support</a>');
  const html = fillTemplate(scopedTemplate, variables);
  const origin = emailOrigin();
  if (origin === LIVE_EMAIL_ORIGIN) return html;
  // Apply to footer CTA, booking/extension/reminder buttons, host dashboard,
  // email header and other hosted images in the shared ticket templates.
  return html.replaceAll(LIVE_EMAIL_ORIGIN, origin)
    .replace(/>www\.myparkshare\.ca<\/a>/g, `>${new URL(origin).host}</a>`);
}

function escapeBookingHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Real mail uses CID attachments, sample previews use inline data, and each
// approved image has a hosted PNG fallback produced by the production build.
function approvedImageUrl({ src, cid }, fallback) {
  const candidate = src || (cid ? `cid:${cid}` : fallback);
  return /^(?:cid:[a-zA-Z0-9_-]+|data:image\/png;base64,[a-zA-Z0-9+/=]+)$/.test(candidate) || candidate === fallback
    ? candidate : fallback;
}
function signatureLogoUrl({ logoSrc, logoCid }) {
  return approvedImageUrl({ src: logoSrc, cid: logoCid }, "https://www.myparkshare.ca/email/parkshare-signature-logo.png");
}
function portraitUrl({ portraitSrc, portraitCid }, host = false) {
  return approvedImageUrl({ src: portraitSrc, cid: portraitCid }, `https://www.myparkshare.ca/email/parkshare-${host ? 'william' : 'parker'}-portrait.png`);
}
function actionUrl(value) {
  return /^https:\/\/[^\s<>]+$/.test(String(value || "")) ? value : "https://www.myparkshare.ca/my-bookings";
}
function mapBlock({ spotImageSrc, spotImageCid }, alt) {
  const src = approvedImageUrl({ src: spotImageSrc, cid: spotImageCid }, "");
  return src
    ? `<img class="ps-ticket-map" src="${escapeBookingHtml(src)}" width="180" alt="${escapeBookingHtml(alt)}" style="display:block;width:180px;max-width:100%;height:auto;margin:5px auto 0;border-radius:8px;border:0;">`
    : '<p style="margin:5px 0 0;font-size:12px;line-height:17px;color:#617080;">Driveway preview unavailable. Refer to the spot label above.</p>';
}
function spotLabel(value) {
  const label = String(value || "").trim().toUpperCase();
  return /^[A-H]$/.test(label) ? `Spot ${label}` : "Spot not specified";
}
function bookingNumber({ confirmationNumber, bookingId }) {
  return confirmationNumber || (bookingId != null ? `PK-${bookingId}` : "Not provided");
}
function bookingMessageUrl({ bookingId }) {
  const id = String(bookingId ?? "");
  return /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0
    ? `https://www.myparkshare.ca/parking?message_booking=${id}`
    : "https://www.myparkshare.ca/messages";
}
function pricingReceiptHtml(args) {
  const receipt=savedPricingReceipt(args.pricingQuote,args.pricingTotalCents);
  if (!receipt) return '';
  const e=escapeBookingHtml;
  const rows=[...receipt.rows,{label:'Service fee (15%)',amountCents:receipt.serviceFeeCents}];
  return `<div style="margin:10px 0;padding:10px 12px;background:#faf7f0;border:1px solid #e3ddc9;border-radius:6px;"><p style="margin:0 0 6px;font-size:12px;font-weight:bold;">${e(args.pricingHeading || 'Saved booking price')}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(row=>`<tr><td style="padding:3px 8px 3px 0;font-size:12px;">${e(row.label)}</td><td align="right" style="padding:3px 0;font-size:12px;white-space:nowrap;">${formatParkingCents(row.amountCents)}</td></tr>`).join('')}<tr><td style="padding-top:6px;font-size:12px;font-weight:bold;">${args.pricingHeading ? 'Reservation total' : 'Total'}</td><td align="right" style="padding-top:6px;font-size:12px;font-weight:bold;">${formatParkingCents(receipt.totalCents)}</td></tr></table><p style="margin:7px 0 0;font-size:11px;line-height:16px;color:#617080;">Price caps affect the price only. Access ends at the reserved departure shown above.</p></div>`;
}
function bookingCancellationHtml(args) {
  if (typeof args.bookingScheduled !== 'boolean') return '';
  const text = args.bookingScheduled ? scheduledCancellationText(args.cancellationPolicyVersion) : BOOK_NOW_CANCELLATION_TEXT;
  return `<p style="margin:10px 0;font-size:12px;line-height:18px;color:#0e1b2e;"><strong>Accepted cancellation terms:</strong> ${escapeBookingHtml(text)}</p>`;
}
function driverTicketFields(args) {
  const e = escapeBookingHtml;
  const label = spotLabel(args.spotLabel);
  const vehicle = args.vehicleSummary || "Vehicle not specified";
  return {
    BOOKING_LOGO_URL: e(signatureLogoUrl(args)),
    DRIVER_PORTRAIT_URL: e(portraitUrl(args)),
    CUSTOMER_FIRST_NAME: e(args.renterName || "there"),
    HOST_NAME: e(args.hostName || "Your host"),
    GARAGE_ADDRESS: e(args.address || "Parking address unavailable"),
    LOCATION_ID: e(args.locationId || "Not provided"),
    SPOT_LABEL: e(label),
    CONFIRMATION_NUMBER: e(bookingNumber(args)),
    TIME_ZONE_LABEL: e(args.timeZoneLabel || "Time zone not provided"),
    SESSION_START_TIME: e(args.startTimeStr || "Not provided"),
    ENTRY_DATE_FULL: e(args.entryDateFull || ""),
    SESSION_END_TIME: e(args.endTimeStr || "Not provided"),
    EXIT_DATE_FULL: e(args.exitDateFull || ""),
    TIME_REMAINING: e(args.timeRemaining || "Not provided"),
    ADDED_TIME: e(args.addedTime || "Not provided"),
    AMOUNT_CHARGED: e(args.amountCharged || "Not provided"),
    PRICING_BREAKDOWN_BLOCK: pricingReceiptHtml(args) + bookingCancellationHtml(args) + (args.agreementCopyHtml || ''),
    EXTENSION_PAYMENT_MESSAGE: e(args.amountChargedCents === 0 ? 'No additional payment was needed. Your space is reserved longer.' : 'Your extension is paid and your space is reserved longer.'),
    HOST_EXTENSION_PAYMENT_MESSAGE: e(args.amountChargedCents === 0 ? `${args.driverName || 'Your Driver'} added time with no additional payment.` : `${args.driverName || 'Your Driver'} has paid for extra time in your driveway.`),
    NEW_END_TIME: e(args.newEndTime || "Not provided"),
    NEW_END_DATE_FULL: e(args.newEndDateFull || ""),
    BOOKED_VEHICLE_SUMMARY: e(vehicle),
    BOOKED_VEHICLE_PLATE: e(String(args.vehiclePlate || "Not provided").toUpperCase()),
    SPOT_MAP_BLOCK: mapBlock(args, `Top-down diagram showing ${vehicle} in ${label}`),
    DIRECTIONS_URL: e(actionUrl(args.directionsUrl)),
    MANAGE_RESERVATION_URL: e(actionUrl(args.manageReservationUrl)),
    EXTEND_URL: e(actionUrl(args.extendUrl)),
    MESSAGE_URL: e(args.guest ? actionUrl(args.manageReservationUrl) : bookingMessageUrl(args)),
  };
}

export function hostBookingNotificationHtml(args) {
  const e = escapeBookingHtml;
  const label = spotLabel(args.spotLabel);
  const vehicle = args.vehicle || {};
  const car = [vehicle.vehicle_make || vehicle.vehicleMake, vehicle.vehicle_model || vehicle.vehicleModel].filter(Boolean).join(" ") || "Vehicle not specified";
  const colour = vehicle.vehicle_colour || vehicle.vehicleColour || "Colour not specified";
  const plate = String(vehicle.license_plate || vehicle.licensePlate || "Not provided").toUpperCase();
  return renderEnvironmentEmail(hostBookingTemplate, {
    BOOKING_LOGO_URL: e(signatureLogoUrl(args)),
    HOST_PORTRAIT_URL: e(portraitUrl(args, true)),
    HOST_NAME: e(args.hostName || "Host"),
    PROPERTY_ADDRESS: e(args.address || "Property address unavailable"),
    DRIVER_NAME: e(args.driverName || "MyParkShare Driver"),
    SPOT_LABEL: e(label),
    BOOKING_NUMBER: e(`PK-${args.bookingId}`),
    AMOUNT_CHARGED: e(args.amountCharged || "Not provided"),
    PRICING_BREAKDOWN_BLOCK: pricingReceiptHtml(args) + bookingCancellationHtml(args),
    // Older callers may pass combined labels; new sends use separate times
    // and dates so both columns stay compact, including overnight bookings.
    TIME_ZONE_LABEL: e(args.timeZoneLabel || "Time zone not provided"),
    HOST_START_TIME: e(args.startTimeStr || args.startLabel || "Not provided"),
    HOST_START_DATE: e(args.entryDateFull || ""),
    HOST_END_TIME: e(args.endTimeStr || args.endLabel || "Not provided"),
    HOST_END_DATE: e(args.exitDateFull || ""),
    VEHICLE_DETAILS: e(`${car} · ${colour}`),
    VEHICLE_PLATE: e(plate),
    SPOT_MAP_BLOCK: mapBlock(args, `Top-down diagram showing the ${colour} ${car} in ${label}`),
    HOST_DASHBOARD_URL: "https://www.myparkshare.ca/host-dashboard",
    MESSAGE_URL: e(bookingMessageUrl(args)),
  },args.guestRenter === true);
}
export function confirmationEmailHtml(args) {
  return renderEnvironmentEmail(confirmationTemplate, driverTicketFields(args),args.guest === true,args.guestAccessUnavailable === true);
}
export function halfwayReminderHtml(args) {
  return renderEnvironmentEmail(halfwayReminderTemplate, driverTicketFields(args),args.guest === true,args.guestAccessUnavailable === true);
}
export function endingReminderHtml(args) {
  return renderEnvironmentEmail(endingReminderTemplate, driverTicketFields(args),args.guest === true,args.guestAccessUnavailable === true);
}
export function extensionConfirmedHtml(args) {
  return renderEnvironmentEmail(extensionConfirmedTemplate, driverTicketFields(args),args.guest === true,args.guestAccessUnavailable === true);
}

export function hostExtensionConfirmedHtml(args) {
  return renderEnvironmentEmail(hostExtensionConfirmedTemplate, {
    ...driverTicketFields(args),
    HOST_NAME: escapeBookingHtml(args.hostName || "Host"),
    DRIVER_NAME: escapeBookingHtml(args.driverName || "MyParkShare Driver"),
    HOST_PORTRAIT_URL: escapeBookingHtml(portraitUrl(args, true)),
    HOST_DASHBOARD_URL: "https://www.myparkshare.ca/host-dashboard",
  },args.guestRenter === true);
}

export function refundConfirmedHtml(args) {
  const e = escapeBookingHtml;
  const host = args.audience === "host";
  const amount = `$${(args.amountCents / 100).toFixed(2)}`;
  return renderEnvironmentEmail(refundConfirmedTemplate, {
    REFUND_HEADLINE: e(args.headline || "Refund confirmed"),
    REFUND_HEADER_TOP: e(args.headerTop || "REFUND"),
    REFUND_HEADER_BOTTOM: e(args.headerBottom || "CONFIRMED"),
    REFUND_CONTEXT: e(args.refundContext || "This receipt covers only the refund listed below."),
    // Preserve literal template-looking text in the recorded reason.
    REFUND_REASON: e(args.refundReason || "").replace(/\[/g,"&#91;").replace(/\]/g,"&#93;"),
    BOOKING_LOGO_URL: e(signatureLogoUrl(args)),
    PORTRAIT_URL: e(portraitUrl(args, host)),
    PORTRAIT_ALT: host ? "William supporting MyParkShare Hosts" : "Parker supporting MyParkShare Drivers",
    RECIPIENT_NAME: e(args.recipientName || (host ? "Host" : "Driver")),
    REFUND_AMOUNT: e(amount), REFUND_REFERENCE: e(args.refundId),
    BOOKING_NUMBER: e(`PK-${args.bookingId}`),
    PROPERTY_ADDRESS: e(args.address || "Parking address unavailable"),
    SPOT_LABEL: e(/^[A-H]$/.test(args.spotLabel || "") ? `Spot ${args.spotLabel}` : "Spot not specified"),
    VEHICLE_DETAILS: e(args.vehicleDetails || "Vehicle not specified"),
    SESSION_START: e(args.sessionStart), SESSION_END: e(args.sessionEnd), TIME_ZONE_LABEL: e(args.timeZoneLabel),
    REFUND_MESSAGE: e(host
      ? `Stripe has confirmed a ${amount} CAD refund to the Driver for ${args.extension ? "an extension payment on" : "the original payment for"} this booking.`
      : `Stripe has confirmed your ${amount} CAD refund for ${args.extension ? "an extension payment on" : "the original payment for"} this booking.`),
    BOOKING_OUTCOME: e(args.bookingOutcome),
    PAYMENT_NOTE: e(host
      ? "The amount above is the customer refund, not a Host payout statement. Other charges are separate. Check Transactions for the reconciled earnings."
      : "The refund is returning to the original payment method. Your bank determines when it appears. This receipt covers only the refund above; other charges, including paid extensions, are separate."),
    BOOKING_URL: !host && args.guest ? e(actionUrl(args.manageReservationUrl)) : args.rejected ? "https://www.myparkshare.ca/transactions" : host ? "https://www.myparkshare.ca/host-dashboard" : "https://www.myparkshare.ca/my-bookings",
    BOOKING_ACTION_LABEL: !host && args.guestAccessUnavailable ? "Contact support" : !host && args.guest ? "Manage Guest Booking" : args.rejected ? "View Transactions" : "View Booking",
    SUPPORT_EMAIL: e(args.supportEmail),
  });
}
