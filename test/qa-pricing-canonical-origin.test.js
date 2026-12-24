import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {deploymentAppUrl} from '../api/_deployment-app-url.js';
import {trustedStripeReturnOrigin} from '../api/_trusted-stripe-origin.js';

const recovery='https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app';
const previewHost='parkshare-qa-pricing-review-eska-technologies.vercel.app';
const env={VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 VERCEL_GIT_COMMIT_REF:'feat/long-stay-pricing-foundation-20261223',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 STRIPE_SECRET_KEY:'sk_test_synthetic',APP_URL:'https://unrelated-review.invalid'};

test('pricing checkout returns stay on Recovery QA regardless of request host',()=>{
 for(const requestHost of [new URL(recovery).host,previewHost,'www.myparkshare.ca','attacker.invalid']){
  assert.equal(trustedStripeReturnOrigin({appUrl:deploymentAppUrl(env),nodeEnv:'production',requestHost}),recovery);
 }
});
test('the old pricing alias redirects paths only on its exact QA hostname',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 const rules=config.redirects.filter(rule=>rule.destination===recovery+'/:path*');
 assert.equal(rules.length,1);
 const rule=rules[0];
 assert.equal(rule.source,'/:path*');assert.equal(rule.permanent,false);
 assert.equal(rule.has.length,1);assert.equal(rule.has[0].type,'host');
 const hostPattern=new RegExp(rule.has[0].value);
 assert.ok(hostPattern.test(previewHost));
 for(const host of [new URL(recovery).host,'www.myparkshare.ca','parkshare-qa.vercel.app',previewHost+'.attacker.invalid','attacker-'+previewHost]){
  assert.equal(hostPattern.test(host),false);
 }
});
test('the canonical pricing return binding does not change other deployment branches',()=>{
 const original='https://existing-review.invalid';
 for(const branch of ['main','qa/recovery-preflight-oct27','fix/bug-005672-005673-recovery-nov12']){
  assert.equal(deploymentAppUrl({...env,VERCEL_GIT_COMMIT_REF:branch,APP_URL:original}),original);
 }
});
