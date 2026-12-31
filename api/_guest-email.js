import {deploymentAppUrl} from './_deployment-app-url.js';
import {guestManagementUrl} from './_guest-booking.js';

// Only pass these capability-bearing fields into the Driver's own message.
// Host notifications must never receive a guest management bearer.
export function guestBookingEmailLinks(recipient) {
  if (!recipient?.isGuest && recipient?.kind !== 'guest') return {};
  const origin = deploymentAppUrl(process.env) || 'https://www.myparkshare.ca';
  const parsed = new URL(origin);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('Guest booking email origin is invalid');
  }
  const expires = Date.parse(recipient.expiresAt);
  if (recipient.revokedAt || !Number.isFinite(expires) || expires <= Date.now()) {
    // A later legitimate refund still needs a receipt. Do not renew an
    // expired/revoked capability merely to make an email button work.
    const support = parsed.origin + '/contact';
    return {guest:true,guestAccessUnavailable:true,manageReservationUrl:support,extendUrl:support};
  }
  const url = guestManagementUrl(recipient,origin);
  return {guest:true,manageReservationUrl:url,extendUrl:url};
}
