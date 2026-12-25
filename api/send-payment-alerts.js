// Separate email-only drain. No booking/payment/refund worker is invoked.
import {timingSafeEqual} from 'node:crypto';
import {supabaseAdmin} from './_lib.js';
import {drainPaymentAlerts} from './_payment-alert-worker.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') return res.status(405).json({error: 'Method not allowed'});
  if (!process.env.CRON_SECRET) return res.status(503).json({error: 'Alert worker is not configured.'});
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), actual = Buffer.from(req.headers.authorization || '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return res.status(401).json({error: 'Unauthorized'});
  try {
    const result = await drainPaymentAlerts({db: supabaseAdmin});
    if (!result.enabled) {
      const env = process.env;
      console.error('[payment-alert-worker] configuration refused', {
        reason: ['disabled', 'environment_mismatch', 'configuration_missing'].includes(result.reason) ? result.reason : 'unknown',
        productionProject: env.VERCEL_PROJECT_ID === 'prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z',
        productionRuntime: env.VERCEL_ENV === 'production',
        productionDatabase: env.SUPABASE_URL === 'https://oyxrussraxjgqwzpwyca.supabase.co',
        stripeMode: /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY || '') ? 'live'
          : /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || '') ? 'test' : 'unrecognized',
        senderPresent: Boolean(env.EMAIL_FROM), recipientPresent: Boolean(env.PAYMENT_ALERT_EMAIL_TO),
        emailProviderPresent: Boolean(env.RESEND_API_KEY), serviceRolePresent: Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
      });
      return res.status(503).json({error: 'Alert worker is disabled or not configured.'});
    }
    console.info('[payment-alert-worker] completed', result);
    return res.status(result.failed ? 503 : 200).json(result);
  } catch {
    console.error('[payment-alert-worker] queue unavailable');
    return res.status(503).json({error: 'Alert processing queue is unavailable.'});
  }
}
