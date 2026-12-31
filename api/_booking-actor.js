// Guest capabilities are accepted only by reservation endpoints that opt in.
// Profile, messaging, review and staff APIs continue to require Supabase auth.
import {requireUser as authenticateUser, supabaseAdmin, getOrigin} from './_lib.js';
import {requireBookingActor,readGuestToken,assertGuestOrigin} from './_guest-booking.js';

export function requireUser(req, res) {
  if(req.headers?.authorization !== undefined)return authenticateUser(req,res);
  if(readGuestToken(req)) {
    try {
      const origin=getOrigin(req);
      assertGuestOrigin(req,{origin});
      if(req.headers?.host?.toLowerCase() !== new URL(origin).host) {
        res.status(403).json({error:'Open your guest booking on its original website before continuing.'});
        return null;
      }
    }catch(error) {
      res.status(error?.status === 403 ? 403 : 503).json({error:'Guest booking access is unavailable on this website.'});
      return null;
    }
  }
  return requireBookingActor(req, res, {db:supabaseAdmin, authenticateUser});
}
