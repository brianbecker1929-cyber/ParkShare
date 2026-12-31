// Accepted versions are immutable booking terms. Never derive a saved
// reservation's notice period from its current duration or the Host's rates.
export const SHORT_STAY_CANCELLATION_POLICY = 'scheduled-full-refund-1h-v1';
export const LONG_STAY_CANCELLATION_POLICY = 'scheduled-full-refund-24h-7d-v2';
export const LONG_STAY_MINIMUM_HOURS = 7 * 24;
export const DRIVER_CANCELLATION_NOTICE_MS = 60 * 60 * 1000;
export const BOOK_NOW_CANCELLATION_TEXT = 'Book Now starts immediately after payment and cannot be cancelled in the app. Contact MyParkShare support to request a refund review.';

export function newScheduledCancellationPolicy(hours) {
  const duration = Number(hours);
  if (!Number.isFinite(duration) || duration < 1) return null;
  return duration >= LONG_STAY_MINIMUM_HOURS
    ? LONG_STAY_CANCELLATION_POLICY : SHORT_STAY_CANCELLATION_POLICY;
}

export function bookingCancellationNoticeMs(booking) {
  const version = booking?.cancellation_policy_version;
  if (version == null || version === '' || version === SHORT_STAY_CANCELLATION_POLICY) return DRIVER_CANCELLATION_NOTICE_MS;
  if (version === LONG_STAY_CANCELLATION_POLICY) return 24 * DRIVER_CANCELLATION_NOTICE_MS;
  return null; // Unknown accepted terms need Support review, not a fallback.
}

export function cancellationNoticeLabel(version) {
  const notice = bookingCancellationNoticeMs({cancellation_policy_version: version});
  return notice === DRIVER_CANCELLATION_NOTICE_MS ? 'one hour'
    : notice === 24 * DRIVER_CANCELLATION_NOTICE_MS ? '24 hours' : null;
}

export function scheduledCancellationText(version) {
  const label = cancellationNoticeLabel(version);
  return label
    ? `Cancel at least ${label} before arrival for a full refund, including the service fee. Later cancellations need MyParkShare support review.`
    : 'These accepted cancellation terms need MyParkShare support review before a refund can be requested.';
}
