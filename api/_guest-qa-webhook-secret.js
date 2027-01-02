import {deploymentAppUrl} from './_deployment-app-url.js';

// The guest acceptance endpoint has its own Stripe Test destination. Never
// replace the signing secret used by an accepted review or a Live deployment.
export function guestQaWebhookSecret(env=process.env) {
  const legalReview=env.VERCEL_GIT_COMMIT_REF==='feat/legal-policies-qa-20270101'&&env.LEGAL_POLICY_QA_ENABLED==='true';
  if(env.VERCEL_GIT_COMMIT_REF!=='feat/guest-checkout-20261231'&&!legalReview) {
    throw new Error('The guest QA webhook is restricted to its review branch.');
  }
  deploymentAppUrl(env); // exact QA project, Preview, Recovery DB and Test key
  const secret=env.GUEST_QA_WEBHOOK_SECRET;
  if(typeof secret!=='string'||!/^whsec_[^\s]+$/.test(secret)) {
    throw new Error('The guest QA webhook signing secret is not configured.');
  }
  return secret;
}
