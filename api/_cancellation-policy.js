import { getSessionWindow } from "./_booking-rules.js";
import {bookingCancellationNoticeMs,cancellationNoticeLabel} from '../src/lib/bookingCancellation.js';
export {DRIVER_CANCELLATION_NOTICE_MS} from '../src/lib/bookingCancellation.js';

const FINAL_CANCELLATION_STATUSES = new Set(["cancelled", "canceled", "refunded"]);
const IN_FLIGHT_REFUND_STATUSES = new Set(["pending", "requires_action"]);
const FAILED_REFUND_STATUSES = new Set(["failed", "canceled"]);

export function evaluateCancellation({ booking, userId, hostId, now = new Date() }) {
  const status = String(booking?.status || "").toLowerCase();
  const refundStatus = String(booking?.refund_status || "").toLowerCase();
  const actor = booking?.renter_id === userId ? "driver" : hostId === userId ? "host" : null;

  if (!actor) {
    return { allowed: false, code: "forbidden", message: "You cannot cancel this booking." };
  }
  if (FINAL_CANCELLATION_STATUSES.has(status)) {
    return { allowed: true, idempotent: true, actor, message: "This booking is already cancelled." };
  }
  if (Number(booking?.refund_pending_amount) > 0 || IN_FLIGHT_REFUND_STATUSES.has(refundStatus)) {
    if (!booking?.cancellation_requested_at) {
      return { allowed: false, code: "support_required", actor, pending: true, message: "A refund is already being processed. Please contact support before cancelling this booking." };
    }
    return { allowed: true, idempotent: true, actor, pending: true, message: "This cancellation refund is already being processed." };
  }
  if (booking?.cancellation_requested_at && booking?.stripe_refund_id && refundStatus === "succeeded" && booking?.refund_total_amount == null) {
    return { allowed: true, idempotent: true, actor, pending: true, message: "Your cancellation refund is being reconciled. Please refresh shortly." };
  }
  if (FAILED_REFUND_STATUSES.has(refundStatus)) {
    return { allowed: false, code: "support_required", actor, message: "The refund needs MyParkShare support review before it can be retried." };
  }
  if (Number(booking?.refund_total_amount) > 0) {
    return { allowed: false, code: "support_required", actor, message: "This booking already has a partial refund. Please contact support to cancel and review the remaining payment." };
  }
  if (status !== "confirmed") {
    return { allowed: false, code: "not_confirmed", actor, message: "Only a confirmed booking can be cancelled." };
  }

  const window = getSessionWindow(booking);
  if (!Number.isFinite(window.start.getTime())) {
    return { allowed: false, code: "invalid_window", actor, message: "This booking's start time could not be verified. Please contact support." };
  }
  const noticeMs = window.start.getTime() - new Date(now).getTime();
  if (noticeMs <= 0) {
    return { allowed: false, code: "started", actor, message: "This booking has already started. Please contact support." };
  }

  if (actor === "host") {
    return { allowed: true, actor, fullRefund: true, start: window.start };
  }

  const isScheduled = Boolean(
    String(booking.booking_date || "").match(/^\d{4}-\d{2}-\d{2}/)
    && booking.start_hour !== null
    && booking.start_hour !== undefined
    && booking.start_hour !== ""
  );
  if (!isScheduled) {
    return { allowed: false, code: "book_now", actor, message: "Book Now reservations require MyParkShare support review." };
  }
  const requiredNotice = bookingCancellationNoticeMs(booking);
  if (requiredNotice === null) {
    return { allowed: false, code: "support_required", actor, message: "This booking's accepted cancellation terms need MyParkShare support review." };
  }
  if (noticeMs < requiredNotice) {
    return { allowed: false, code: "late", actor, message: `Driver cancellations need at least ${cancellationNoticeLabel(booking.cancellation_policy_version)} of notice for an automatic refund.` };
  }

  return { allowed: true, actor, fullRefund: true, start: window.start };
}
