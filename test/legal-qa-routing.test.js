import test from 'node:test';
import assert from 'node:assert/strict';
import {deploymentAppUrl} from '../api/_deployment-app-url.js';
import {guestQaWebhookSecret} from '../api/_guest-qa-webhook-secret.js';

const qa={VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 VERCEL_GIT_COMMIT_REF:'feat/legal-policies-qa-20270101',LEGAL_POLICY_QA_ENABLED:'true',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 STRIPE_SECRET_KEY:'sk_test_synthetic',GUEST_QA_WEBHOOK_SECRET:'whsec_synthetic',APP_URL:'https://accepted-old-review.invalid',
 LEGAL_POLICY_REVIEW_APP_URL:'https://parkshare-qa-env-refund-review-eska-technologies.vercel.app'};
test('legal QA cookies, returns, email copies and webhook validation share the exact Test review origin',()=>{
 assert.equal(deploymentAppUrl(qa),qa.LEGAL_POLICY_REVIEW_APP_URL);
 assert.equal(guestQaWebhookSecret(qa),'whsec_synthetic');
 for(const changes of [{VERCEL_ENV:'production'},{STRIPE_SECRET_KEY:'sk_live_synthetic'},
  {VITE_SUPABASE_URL:'https://other.invalid'},{VERCEL_PROJECT_ID:'different'},
  {LEGAL_POLICY_REVIEW_APP_URL:'https://untrusted.invalid'}]){
  assert.throws(()=>deploymentAppUrl({...qa,...changes}),/isolated/);
  assert.throws(()=>guestQaWebhookSecret({...qa,...changes}));
 }
});
test('the scoped legal override leaves unrelated QA APP_URL configuration unchanged',()=>{
 assert.equal(deploymentAppUrl({...qa,LEGAL_POLICY_QA_ENABLED:'false'}),qa.APP_URL);
 assert.equal(deploymentAppUrl({...qa,VERCEL_GIT_COMMIT_REF:'unrelated'}),qa.APP_URL);
 assert.throws(()=>guestQaWebhookSecret({...qa,VERCEL_GIT_COMMIT_REF:'unrelated'}),/restricted/);
});
