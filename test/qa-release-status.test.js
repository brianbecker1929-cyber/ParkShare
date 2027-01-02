import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {deploymentAppUrl} from '../api/_deployment-app-url.js';
import {legalPolicyConfiguration} from '../api/_legal-acceptance.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';
import {LEGAL_PREVIOUS_PUBLISHED_RELEASE} from '../shared/legalPreviousRelease.js';
const source=readFileSync(new URL('../api/qa-release-status.js',import.meta.url),'utf8')
 .replace('import { supabaseAdmin } from "./_lib.js";','')
 .replace('import {resolveListingTimeZone} from "./_listing-time-zone.js";','')
 .replace('import {deploymentAppUrl} from "./_deployment-app-url.js";','')
 .replace("import {legalPolicyConfiguration} from './_legal-acceptance.js';",'')
 .replace('export default async function handler','return async function handler');
const qa={SUPABASE_URL:'https://biydlfekindgaslgktsx.supabase.co',VITE_SUPABASE_URL:'https://biydlfekindgaslgktsx.supabase.co',
 VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',STRIPE_SECRET_KEY:'sk_test_synthetic',STRIPE_WEBHOOK_SECRET:'whsec_synthetic',
 RESEND_API_KEY:'synthetic',EMAIL_FROM:'Synthetic <qa@example.invalid>',VITE_GOOGLE_MAPS_API_KEY:'synthetic',APP_URL:'https://parkshare-qa.vercel.app',VERCEL_GIT_COMMIT_SHA:'synthetic-commit',CRON_SECRET:'synthetic-cron-secret'};
const legalRpcNames=['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready'];
async function run(overrides={},schemaError=null,pricingSchemaError=null,policyVersion="scheduled-full-refund-24h-7d-v2",guestSchemaReady=true,legalProbeResults={}){let value,code=200;const headers={},rpcCalls=[];
 const admin={rpc:async(name,args)=>{rpcCalls.push({name,args});assert.ok(["public_parking_page","listing_timezone_assignment_ready","listing_publication_ready","scheduled_cancellation_policy_version","guest_booking_participants_ready",...legalRpcNames].includes(name));if(name==="public_parking_page")assert.deepEqual(args,{p_before_id:1});if(Object.hasOwn(legalProbeResults,name))return legalProbeResults[name];if(name==='legal_policy_published_release_ready')return {error:null,data:[LEGAL_PREVIOUS_PUBLISHED_RELEASE,LEGAL_PUBLISHED_RELEASE].some(release=>args.p_release_id===release.id&&args.p_bundle_sha256===release.bundleSha256)};return {error:null,data:name==="scheduled_cancellation_policy_version"?policyVersion:name==="guest_booking_participants_ready"?guestSchemaReady:true};},from:table=>({select:(fields,options)=>{assert.ok(['listings','listing_photo_cleanup','payment_refunds','bookings','booking_extensions','booking_reminder_deliveries','refund_email_deliveries','pending_booking_extensions','zero_cost_booking_extensions'].includes(table));const pricingFields={listings:'pricing_tariff',bookings:'pricing_quote,accepted_pricing_quote,cancellation_policy_version',pending_booking_extensions:'pricing_quote,previous_pricing_quote',zero_cost_booking_extensions:'request_id'};const pricingProbe=fields===pricingFields[table];if(!pricingProbe)assert.equal(fields,({refund_email_deliveries:'id,payload,sent_at,blocked_at',booking_reminder_deliveries:'id,payload,lease_until,provider_id,sent_at',listings:'id,time_zone,is_paused',listing_photo_cleanup:'object_path',payment_refunds:'refund_id',bookings:'application_state,checkout_rejection_reason,refund_ledger_revision,refund_total_amount,refund_pending_amount',booking_extensions:'application_state,refund_ledger_revision,refund_total_amount,refund_pending_amount'})[table]);assert.equal(options.head,true);const result=Promise.resolve({error:pricingProbe?pricingSchemaError:table==='listings'?schemaError:null,status:200});result.limit=n=>{assert.equal(n,0);assert.ok(pricingProbe||['booking_reminder_deliveries','refund_email_deliveries'].includes(table));return result;};return result;}})};
 const handler=new Function('supabaseAdmin','process','resolveListingTimeZone','deploymentAppUrl','legalPolicyConfiguration',source)(admin,{env:{...qa,...overrides}},point=>point.lng===23.59?'Europe/Bucharest':'America/Toronto',deploymentAppUrl,legalPolicyConfiguration);
 await handler({method:'GET'},{setHeader:(k,v)=>{headers[k]=v;},status(c){code=c;return this;},json(v){value=v;}});return {value,code,headers,rpcCalls};}
test('QA readiness verifies configuration and schema without returning credentials or rows',async()=>{
 const {value,code,headers}=await run();assert.equal(code,200);assert.equal(value.ready,true);assert.equal(value.commit,'synthetic-commit');
 assert.equal(headers['Cache-Control'],'private, no-store');const json=JSON.stringify(value);for(const secret of ['sk_test_synthetic','whsec_synthetic','qa@example.invalid'])assert.ok(!json.includes(secret));
});
test('QA readiness endpoint is unavailable on the production project/database',async()=>{
 for(const env of [{SUPABASE_URL:'https://production.invalid'},{VERCEL_PROJECT_ID:'production-project'}])assert.equal((await run(env)).code,404);
});
test('the fixed replacement backend passes QA readiness with matching client and server configuration',async()=>{
 const replacement='https://heqxirlsorcztsawaldg.supabase.co';
 const r=await run({SUPABASE_URL:replacement,VITE_SUPABASE_URL:replacement});
 assert.equal(r.code,200);assert.equal(r.value.ready,true);
 for(const env of [{VITE_SUPABASE_URL:qa.SUPABASE_URL},{VERCEL_PROJECT_ID:'production-project'}]){
  const mismatch=await run({SUPABASE_URL:replacement,VITE_SUPABASE_URL:replacement,...env});
  assert.notEqual(mismatch.code,200);
 }
});
test('a live Stripe key cannot pass QA readiness',async()=>{const r=await run({STRIPE_SECRET_KEY:'sk_live_synthetic'});assert.equal(r.code,503);assert.equal(r.value.checks.stripeTestMode,false);});
test('a missing required schema column blocks readiness',async()=>{const r=await run({}, {code:'42703'});assert.equal(r.code,503);assert.equal(r.value.checks.schemaReady,false);});

test('photo cleanup configuration is required for QA readiness',async()=>{const r=await run({CRON_SECRET:''});assert.equal(r.code,503);assert.equal(r.value.checks.photoCleanupReady,false);});

test("reminders require email and cron configuration",async()=>{ for(const env of [{CRON_SECRET:""},{RESEND_API_KEY:""},{EMAIL_FROM:""}]) assert.equal((await run(env)).value.checks.remindersReady,false); });

test('recovery return links are accepted only for the exact isolated Preview site and backend',async()=>{
 const env={VERCEL_ENV:'preview',SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',APP_URL:'https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app'};
 assert.equal((await run(env)).value.ready,true);
 assert.equal((await run({...env,APP_URL:env.APP_URL+'/'})).value.ready,true);
 for(const change of [{VERCEL_ENV:'production'},{VERCEL_ENV:undefined},
 {SUPABASE_URL:qa.SUPABASE_URL,VITE_SUPABASE_URL:qa.SUPABASE_URL},
 {APP_URL:'https://attacker.invalid'},{APP_URL:env.APP_URL+'.attacker.invalid'},
 {APP_URL:'https://www.myparkshare.ca'}]){
  const r=await run({...env,...change});assert.equal(r.code,503);assert.equal(r.value.checks.qaLinks,false);
 }
 assert.equal((await run({...env,VERCEL_PROJECT_ID:'production-project'})).code,404);
});

const reviewEnv={
 VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'fix/bug-005672-005673-recovery-nov12',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 APP_URL:'https://parkshare-qa-git-fix-bug-005672-005673-60a133-eska-technologies.vercel.app',
};
test('clock-change review requires its own exact return address and preserves the accepted refund review binding',async()=>{
 const clockEnv={...reviewEnv,VERCEL_GIT_COMMIT_REF:'fix/bug-005823-clock-change-nov18',CLOCK_CHANGE_REVIEW_APP_URL:'https://parkshare-qa-clock-change-review-eska-technologies.vercel.app'};
 assert.equal((await run(clockEnv)).code,200);
 assert.equal((await run(reviewEnv)).code,200);
 for(const change of [{CLOCK_CHANGE_REVIEW_APP_URL:reviewEnv.APP_URL},{CLOCK_CHANGE_REVIEW_APP_URL:'https://parkshare-qa.vercel.app'},{CLOCK_CHANGE_REVIEW_APP_URL:'https://www.myparkshare.ca'},
  {CLOCK_CHANGE_REVIEW_APP_URL:clockEnv.CLOCK_CHANGE_REVIEW_APP_URL+'.attacker.invalid'},{CLOCK_CHANGE_REVIEW_APP_URL:clockEnv.CLOCK_CHANGE_REVIEW_APP_URL+'/path'},{CLOCK_CHANGE_REVIEW_APP_URL:undefined},
  {VERCEL_GIT_COMMIT_REF:'unrelated-review'},{VERCEL_ENV:'production'},
  {SUPABASE_URL:qa.SUPABASE_URL,VITE_SUPABASE_URL:qa.SUPABASE_URL},{STRIPE_SECRET_KEY:'sk_live_synthetic'}]){
  assert.notEqual((await run({...clockEnv,...change})).code,200);
 }
 assert.notEqual((await run({...reviewEnv,APP_URL:clockEnv.CLOCK_CHANGE_REVIEW_APP_URL})).code,200);
});
test('the separate refund-review preview accepts only its bound return URL and recovery backend',async()=>{
 for(const suffix of ['', '/']){
  const r=await run({...reviewEnv,APP_URL:reviewEnv.APP_URL+suffix});
  assert.equal(r.code,200);assert.equal(r.value.ready,true);
  assert.equal(Object.keys(r.value.checks).length,15);
 }
});
test('the refund-review build rejects fallback links to frozen, legacy or production sites',async()=>{
 for(const appUrl of ['https://parkshare-qa.vercel.app',
  'https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app',
  'https://www.myparkshare.ca',reviewEnv.APP_URL+'.attacker.invalid',
  reviewEnv.APP_URL+'/path',reviewEnv.APP_URL+'?redirect=https://attacker.invalid']){
  const r=await run({...reviewEnv,APP_URL:appUrl});
  assert.equal(r.code,503);assert.equal(r.value.checks.qaLinks,false);
 }
});
test('the refund-review branch cannot pass on the legacy backend, even when client and server agree',async()=>{
 const r=await run({...reviewEnv,SUPABASE_URL:qa.SUPABASE_URL,VITE_SUPABASE_URL:qa.SUPABASE_URL});
 assert.equal(r.code,503);assert.equal(r.value.checks.qaDatabase,false);
 assert.equal(r.value.checks.qaLinks,false);
});
test('the refund-review preview refuses project, environment, branch and client/backend mismatches',async()=>{
 for(const change of [{VERCEL_PROJECT_ID:'production-project'},{VERCEL_ENV:'production'},
  {VERCEL_GIT_COMMIT_REF:'unrelated-review'},{VERCEL_GIT_COMMIT_REF:undefined},
  {VITE_SUPABASE_URL:qa.SUPABASE_URL}]){
  assert.notEqual((await run({...reviewEnv,...change})).code,200);
 }
});
test('new preview support keeps credential and schema failures blocking readiness',async()=>{
 for(const change of [{STRIPE_SECRET_KEY:'sk_live_synthetic'},{CRON_SECRET:''},
  {RESEND_API_KEY:''},{EMAIL_FROM:''},{VITE_GOOGLE_MAPS_API_KEY:''}]){
  assert.equal((await run({...reviewEnv,...change})).code,503);
 }
 assert.equal((await run(reviewEnv,{code:'42703'})).code,503);
 const r=await run(reviewEnv);const json=JSON.stringify(r.value);
 for(const value of ['sk_test_synthetic','whsec_synthetic','synthetic-cron-secret','qa@example.invalid',reviewEnv.SUPABASE_URL,reviewEnv.APP_URL]){
  assert.ok(!json.includes(value));
 }
});

const pricingEnv={...reviewEnv,VERCEL_GIT_COMMIT_REF:'feat/long-stay-pricing-foundation-20261223'};
test('pricing review returns to the promoted Recovery QA origin and requires its pricing schema',async()=>{
 assert.equal(deploymentAppUrl({...qa,...pricingEnv}),'https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app');
 const result=await run(pricingEnv);assert.equal(result.code,200);assert.equal(result.value.checks.multiRatePricingReady,true);
 const missing=await run(pricingEnv,null,{code:'42703'});assert.equal(missing.code,503);assert.equal(missing.value.checks.multiRatePricingReady,false);
 assert.equal((await run(reviewEnv)).code,200);
});
test('pricing review fails before payment redirects on a live key, wrong project or wrong backend',async()=>{
 for(const change of [{STRIPE_SECRET_KEY:'sk_live_synthetic'},{STRIPE_SECRET_KEY:''},{VERCEL_ENV:'production'},
  {VERCEL_PROJECT_ID:'production-project'},{SUPABASE_URL:qa.SUPABASE_URL},{VITE_SUPABASE_URL:qa.SUPABASE_URL}]){
  assert.throws(()=>deploymentAppUrl({...qa,...pricingEnv,...change}),/isolated QA Recovery/);
  assert.notEqual((await run({...pricingEnv,...change})).code,200);
 }
});


test('multi-rate checkout readiness requires the exact new cancellation policy schema marker',async()=>{
 for(const version of [null,true,'scheduled-full-refund-1h-v1','unknown']){
  const r=await run({VERCEL_GIT_COMMIT_REF:'feat/long-stay-pricing-foundation-20261223'},null,null,version);
  assert.equal(r.code,503);assert.equal(r.value.checks.cancellationPolicyReady,false);
 }
 const r=await run({VERCEL_GIT_COMMIT_REF:'feat/long-stay-pricing-foundation-20261223'});
 assert.equal(r.value.checks.cancellationPolicyReady,true);
});

const guestEnv={...pricingEnv,VERCEL_GIT_COMMIT_REF:'feat/guest-checkout-20261231',
 GUEST_CHECKOUT_ENABLED:'true',GUEST_BOOKING_SECRET:'synthetic-guest-secret-with-at-least-32-bytes',
 GUEST_QA_WEBHOOK_SECRET:'whsec_guest_test_synthetic'};
test('guest review pins its separate return origin and requires pricing, cancellation and private-participant readiness',async()=>{
 const result=await run(guestEnv);assert.equal(result.code,200);
 for(const name of ['multiRatePricingReady','cancellationPolicyReady','guestCheckoutConfigured','guestBookingParticipantsReady','guestQaWebhookConfigured']){
  assert.equal(result.value.checks[name],true);
 }
 assert.equal(deploymentAppUrl({...qa,...guestEnv}),'https://parkshare-qa-git-feat-guest-checkout-20261231-eska-technologies.vercel.app');
 assert.equal((await run(guestEnv,null,{code:'42703'})).value.checks.multiRatePricingReady,false);
 assert.equal((await run(guestEnv,null,null,'scheduled-full-refund-1h-v1')).value.checks.cancellationPolicyReady,false);
 for(const ready of [false,null,'true']){
  const failed=await run(guestEnv,null,null,'scheduled-full-refund-24h-7d-v2',ready);
  assert.equal(failed.code,503);assert.equal(failed.value.checks.guestBookingParticipantsReady,false);
 }
 assert.doesNotMatch(JSON.stringify(result.value),new RegExp(guestEnv.GUEST_BOOKING_SECRET));
 assert.doesNotMatch(JSON.stringify(result.value),new RegExp(guestEnv.GUEST_QA_WEBHOOK_SECRET));
 assert.equal((await run({...guestEnv,STRIPE_WEBHOOK_SECRET:undefined})).code,200,'guest QA uses its own destination secret');
});
test('guest review fails closed for missing dedicated credentials, Live mode, wrong project or backend',async()=>{
 for(const change of [{GUEST_CHECKOUT_ENABLED:'false'},{GUEST_BOOKING_SECRET:''},{GUEST_BOOKING_SECRET:'short'}]){
  const failed=await run({...guestEnv,...change});assert.equal(failed.code,503);assert.equal(failed.value.checks.guestCheckoutConfigured,false);
 }
 for(const value of [undefined,'','not-a-signing-secret','whsec_bad\nvalue']){
  const failed=await run({...guestEnv,GUEST_QA_WEBHOOK_SECRET:value});
  assert.equal(failed.code,503);assert.equal(failed.value.checks.guestQaWebhookConfigured,false);
 }
 for(const change of [{STRIPE_SECRET_KEY:'sk_live_synthetic'},{STRIPE_SECRET_KEY:''},{VERCEL_ENV:'production'},
  {VERCEL_PROJECT_ID:'production-project'},{SUPABASE_URL:qa.SUPABASE_URL},{VITE_SUPABASE_URL:qa.SUPABASE_URL}]){
  assert.throws(()=>deploymentAppUrl({...qa,...guestEnv,...change}),/isolated QA Recovery/);
  assert.notEqual((await run({...guestEnv,...change})).code,200);
 }
});

const legalEnv={...guestEnv,VERCEL_GIT_COMMIT_REF:'feat/legal-policies-qa-20270101',
 LEGAL_POLICY_QA_ENABLED:'true',LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id,
 VITE_LEGAL_POLICY_VERSION:LEGAL_PUBLISHED_RELEASE.id,
 LEGAL_POLICY_REVIEW_APP_URL:'https://parkshare-qa-env-refund-review-eska-technologies.vercel.app'};
test('legal review probes acceptance audit, retained agreement copies and the exact final release without changing regular QA readiness',async()=>{
 const result=await run(legalEnv);
 assert.equal(result.code,200);assert.equal(result.value.ready,true);
 assert.equal(Object.keys(result.value.checks).length,23);
 for(const check of ['legalAcceptanceReady','bookingAgreementCopiesReady','finalLegalReleaseReady'])assert.equal(result.value.checks[check],true);
 const probes=result.rpcCalls.filter(call=>legalRpcNames.includes(call.name));
 assert.deepEqual(probes,[
  {name:'legal_policy_acceptances_ready',args:undefined},
  {name:'booking_legal_copies_ready',args:undefined},
  {name:'legal_policy_published_release_ready',args:{p_release_id:LEGAL_PUBLISHED_RELEASE.id,p_bundle_sha256:LEGAL_PUBLISHED_RELEASE.bundleSha256}},
 ]);
 assert.equal(deploymentAppUrl({...qa,...legalEnv}),legalEnv.LEGAL_POLICY_REVIEW_APP_URL);
 assert.equal((await run({...legalEnv,STRIPE_SECRET_KEY:'rk_test_synthetic'})).code,200);
 const regular=await run();assert.equal(regular.code,200);assert.equal(Object.keys(regular.value.checks).length,15);
 assert.deepEqual(regular.rpcCalls.filter(call=>legalRpcNames.includes(call.name)),[]);
 const json=JSON.stringify(result.value);
 for(const value of [legalEnv.GUEST_BOOKING_SECRET,legalEnv.GUEST_QA_WEBHOOK_SECRET,legalEnv.SUPABASE_URL,legalEnv.LEGAL_POLICY_REVIEW_APP_URL,LEGAL_PUBLISHED_RELEASE.bundleSha256])assert.ok(!json.includes(value));
});
test('each legal readiness probe requires a strict true result and no database error',async()=>{
 const checks={legal_policy_acceptances_ready:'legalAcceptanceReady',booking_legal_copies_ready:'bookingAgreementCopiesReady',legal_policy_published_release_ready:'finalLegalReleaseReady'};
 for(const [name,check] of Object.entries(checks)){
  for(const probe of [{data:false,error:null},{data:null,error:null},{data:'true',error:null},{data:true,error:{code:'42883'}}]){
   const result=await run(legalEnv,null,null,'scheduled-full-refund-24h-7d-v2',true,{[name]:probe});
   assert.equal(result.code,503,`${name} must block readiness`);assert.equal(result.value.ready,false);
   assert.equal(result.value.checks[check],false);
  }
 }
});
test('legal review requires the isolated Recovery database, Preview project, Stripe Test mode and bound review URL',async()=>{
 for(const change of [{VERCEL_ENV:'production'},{VERCEL_ENV:undefined},{VERCEL_PROJECT_ID:'production-project'},
  {SUPABASE_URL:qa.SUPABASE_URL,VITE_SUPABASE_URL:qa.SUPABASE_URL},{VITE_SUPABASE_URL:qa.SUPABASE_URL},
  {STRIPE_SECRET_KEY:'sk_live_synthetic'},{STRIPE_SECRET_KEY:'rk_live_synthetic'},{STRIPE_SECRET_KEY:''},
  {LEGAL_POLICY_REVIEW_APP_URL:undefined},{LEGAL_POLICY_REVIEW_APP_URL:'https://www.myparkshare.ca'},
  {LEGAL_POLICY_REVIEW_APP_URL:legalEnv.LEGAL_POLICY_REVIEW_APP_URL+'.attacker.invalid'},
  {LEGAL_POLICY_REVIEW_APP_URL:legalEnv.LEGAL_POLICY_REVIEW_APP_URL+'/path'}]){
  assert.throws(()=>deploymentAppUrl({...qa,...legalEnv,...change}),/isolated/,JSON.stringify(change));
  assert.notEqual((await run({...legalEnv,...change})).code,200);
 }
});
test('legal readiness requires the new server-selected release and the same browser version with explicit QA mode',async()=>{
 for(const change of [{LEGAL_POLICY_RELEASE_ID:undefined},{LEGAL_POLICY_RELEASE_ID:'2027-01-01-draft',VITE_LEGAL_POLICY_VERSION:'2027-01-01-draft'},
  {LEGAL_POLICY_RELEASE_ID:'unknown'},{VITE_LEGAL_POLICY_VERSION:undefined},{VITE_LEGAL_POLICY_VERSION:'2027-01-01-draft'},
  {VITE_LEGAL_POLICY_VERSION:'unknown'},{LEGAL_POLICY_PRODUCTION_ENABLED:'true'}]){
  const result=await run({...legalEnv,...change});assert.equal(result.code,503);
  assert.equal(result.value.checks.finalLegalReleaseReady,false);
 }
 for(const change of [{LEGAL_POLICY_QA_ENABLED:'false'},{LEGAL_POLICY_QA_ENABLED:undefined},{VERCEL_GIT_COMMIT_REF:'unrelated-review'}]){
  const result=await run({...legalEnv,...change});assert.notEqual(result.code,200);
  assert.deepEqual(result.rpcCalls.filter(call=>legalRpcNames.includes(call.name)),[]);
 }
});


test('legal readiness preserves a matching retained January 2 build while refusing mixed current/archive versions',async()=>{
 const previous=LEGAL_PREVIOUS_PUBLISHED_RELEASE;
 const env={...legalEnv,LEGAL_POLICY_RELEASE_ID:previous.id,VITE_LEGAL_POLICY_VERSION:previous.id};
 const result=await run(env);assert.equal(result.code,200);assert.equal(result.value.checks.finalLegalReleaseReady,true);
 assert.deepEqual(result.rpcCalls.find(call=>call.name==='legal_policy_published_release_ready').args,{p_release_id:previous.id,p_bundle_sha256:previous.bundleSha256});
 const mixed=await run({...env,VITE_LEGAL_POLICY_VERSION:LEGAL_PUBLISHED_RELEASE.id});assert.equal(mixed.code,503);assert.equal(mixed.value.checks.finalLegalReleaseReady,false);
});
