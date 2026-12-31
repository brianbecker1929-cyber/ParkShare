// A return URL is navigation only. Confirmation comes from the server's
// webhook-settled reservation, never from a Stripe redirect query parameter.
export function guestBookingState(booking) {
  if(!booking) return 'pending';
  if(booking.application_state==='rejected') return 'review';
  if(['cancelled','refunded'].includes(booking.status)) return 'cancelled';
  if(booking.application_state==='applied' && booking.paid_at && ['confirmed','completed','partially_refunded'].includes(booking.status)) return 'confirmed';
  return 'review';
}

export function guestAccessFromFragment(fragment='') {
  const value=new URLSearchParams(String(fragment).replace(/^#/, '')).get('access');
  return typeof value==='string' && value.length>0 && value.length<=2048 ? value : null;
}

export function validGuestExtensionHours(value) {
  const hours=Number(value);
  return Number.isFinite(hours) && hours>=0.25 && hours<=24 && Number.isInteger(hours*4);
}

export function validGuestExtensionQuote(value) {
  return value && ['subtotalCents','serviceFeeCents','totalCents'].every(key=>Number.isSafeInteger(value[key]) && value[key]>=0)
    && value.totalCents===value.subtotalCents+value.serviceFeeCents
    && typeof value.endsAt==='string' && Number.isFinite(Date.parse(value.endsAt));
}
