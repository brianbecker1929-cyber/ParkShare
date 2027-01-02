import {createHash} from 'node:crypto';
import {sendEmail} from './_email.js';

// This timestamp means provider acceptance of the Driver confirmation,
// not delivery to an inbox or success of the separate Host notification.
export async function sendDriverBookingConfirmation(db, booking, payload, {send = sendEmail, now = () => new Date(),requireCurrentReservation=false,notAfter} = {}) {
  const columns=requireCurrentReservation
    ? 'confirmation_email_sent_at,status,cancellation_requested_at,cancelled_at,refund_status,refund_total_amount,refund_pending_amount'
    : 'confirmation_email_sent_at';
  const {data, error} = await db.from('bookings').select(columns)
    .eq('id', booking.id).eq('renter_id', booking.renter_id).single();
  if (error || !data) throw new Error('Unable to check booking confirmation acceptance');
  if (data.confirmation_email_sent_at) return 'already_sent';
  // Rendering images/archives can take time. Recheck a retry at the final send
  // boundary so a meanwhile cancelled/refunded/ended booking is not presented
  // as a newly authorized parking reservation. Ordinary legacy sends retain
  // their previous gate and payload.
  if(requireCurrentReservation&&(data.status!=='confirmed'||data.cancellation_requested_at||data.cancelled_at||data.refund_status
    ||Number(data.refund_total_amount)>0||Number(data.refund_pending_amount)>0
    ||!Number.isFinite(Date.parse(notAfter))||Date.parse(notAfter)<=now().getTime()))return 'not_current';
  const scope = createHash('sha256').update(`${process.env.SUPABASE_URL}|${booking.id}|driver`).digest('hex');
  const accepted = await send(payload, {idempotencyKey: `parkshare-booking-confirmation-${scope}`});
  if (accepted?.skipped || typeof accepted?.id !== 'string' || !accepted.id.trim()) {
    throw new Error('Driver booking confirmation was not accepted');
  }
  const saved = await db.from('bookings').update({confirmation_email_sent_at: now().toISOString()})
    .eq('id', booking.id).eq('renter_id', booking.renter_id).is('confirmation_email_sent_at', null).select('id').maybeSingle();
  if (saved.error || !saved.data) throw new Error('Unable to record booking confirmation acceptance');
  return 'sent';
}
