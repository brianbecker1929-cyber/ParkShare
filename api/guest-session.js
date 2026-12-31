import {supabaseAdmin,getOrigin} from './_lib.js';
import {guestCheckoutEnabled, readGuestActor, exchangeGuestAccess} from './_guest-booking.js';

// The management token arrives in a URL fragment, then is exchanged by an
// explicit same-origin POST. It is never sent in a query string or returned.
export default async function handler(req, res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    if (req.method === 'GET') {
      const actor = await readGuestActor(req,res,{db:supabaseAdmin,required:false});
      if (res.headersSent) return;
      return res.status(200).json({enabled:guestCheckoutEnabled(),guest:Boolean(actor)});
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow','GET, POST');
      return res.status(405).json({error:'Method not allowed.'});
    }
    if (req.body?.action !== 'exchange' || typeof req.body?.token !== 'string' || req.body.token.length > 2048) {
      return res.status(400).json({error:'Invalid guest booking link.'});
    }
    const actor = await exchangeGuestAccess(req,res,req.body.token,{db:supabaseAdmin,origin:getOrigin(req)});
    if (!actor || res.headersSent) return;
    return res.status(200).json({guest:true});
  } catch (error) {
    console.error('[guest-session]',{code:error?.code || 'guest_access_unavailable'});
    if (res.headersSent) return;
    const status = [400,401,403,429].includes(error?.status) ? error.status : 503;
    return res.status(status).json({error:status === 503 ? 'Guest booking access is temporarily unavailable.' : 'This guest booking link is invalid or expired.'});
  }
}
