import assert from 'node:assert/strict';
import test from 'node:test';
import {deploymentAppUrl} from '../api/_deployment-app-url.js';
import {trustedStripeReturnOrigin} from '../api/_trusted-stripe-origin.js';
import {assertGuestOrigin} from '../api/_guest-booking.js';

const guestOrigin='https://parkshare-qa-git-feat-guest-checkout-20261231-eska-technologies.vercel.app';
const recoveryOrigin='https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app';
const env={VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 VERCEL_GIT_COMMIT_REF:'feat/guest-checkout-20261231',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 STRIPE_SECRET_KEY:'sk_test_synthetic',APP_URL:recoveryOrigin};

test('guest QA returns use the exact guest alias while shared APP_URL and pricing review remain unchanged',()=>{
 for(const appUrl of [recoveryOrigin,'https://www.myparkshare.ca','https://attacker.invalid']){
  assert.equal(deploymentAppUrl({...env,APP_URL:appUrl}),guestOrigin);
 }
 for(const requestHost of [new URL(guestOrigin).host,new URL(recoveryOrigin).host,'attacker.invalid']){
  assert.equal(trustedStripeReturnOrigin({appUrl:deploymentAppUrl(env),nodeEnv:'production',requestHost}),guestOrigin);
 }
 assert.equal(env.APP_URL,recoveryOrigin);
 assert.equal(deploymentAppUrl({...env,VERCEL_GIT_COMMIT_REF:'feat/long-stay-pricing-foundation-20261223'}),recoveryOrigin);
 assert.equal(deploymentAppUrl({...env,VERCEL_GIT_COMMIT_REF:'main',APP_URL:'https://www.myparkshare.ca'}),'https://www.myparkshare.ca');
});

test('guest cookies cannot be created or exchanged on frozen Recovery, Live, or another alias',()=>{
 assert.doesNotThrow(()=>assertGuestOrigin({method:'POST',headers:{host:new URL(guestOrigin).host,origin:guestOrigin}},{origin:guestOrigin}));
 for(const wrongOrigin of [recoveryOrigin,'https://parkshare-qa.vercel.app','https://www.myparkshare.ca','https://attacker.invalid']){
  assert.throws(()=>assertGuestOrigin({method:'POST',headers:{host:new URL(wrongOrigin).host,origin:wrongOrigin}},{origin:guestOrigin}),
   error=>error.status===403&&error.code==='guest_origin_invalid');
 }
});
