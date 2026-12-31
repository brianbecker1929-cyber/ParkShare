import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import Stripe from 'stripe';
import {guestQaWebhookSecret} from '../api/_guest-qa-webhook-secret.js';

const guestSecret='whsec_guest_synthetic_fixture',legacySecret='whsec_accepted_review_fixture';
const env={VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 VERCEL_GIT_COMMIT_REF:'feat/guest-checkout-20261231',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',
 STRIPE_SECRET_KEY:'sk_test_synthetic',STRIPE_WEBHOOK_SECRET:legacySecret,GUEST_QA_WEBHOOK_SECRET:guestSecret};
const source=await readFile(new URL('../api/stripe-webhook.js',import.meta.url),'utf8');
const raw=source.slice(source.indexOf('function readRawBody('),source.indexOf('// "Today"'));
const readRawBody=new Function(raw+';return readRawBody;')();
const handlerCode=source.slice(source.indexOf('export default async function handler'))
 .replace('export default async function handler','return async function handler');
const sdk=new Stripe('sk_test_synthetic');

async function deliver({configuration=env,secret=guestSecret}={}) {
 const accepted=[],logs=[];
 const payload=JSON.stringify({id:'evt_guest_test_only',type:'checkout.session.completed',livemode:false,
  account:'acct_test_only',data:{object:{id:'cs_test_only',payment_status:'paid'}}});
 const deps={process:{env:configuration},guestQaWebhookSecret,readRawBody,stripe:sdk,
  processPaidCheckout:async(...args)=>accepted.push(args),
  console:{info(){},error:(...args)=>logs.push(args)},
  reportPaymentAlert:()=>assert.fail('A signature refusal must not initiate alerts or payments')};
 const handler=new Function(...Object.keys(deps),handlerCode)(...Object.values(deps));
 const request=Readable.from([Buffer.from(payload)]);request.method='POST';
 request.headers={'stripe-signature':sdk.webhooks.generateTestHeaderString({payload,secret})};
 const res={code:200,status(value){this.code=value;return this;},send(body){this.body=body;return this;},json(body){this.body=body;return this;}};
 await handler(request,res);return {res,accepted,logs};
}

test('guest QA accepts only its dedicated destination signature before processing a paid event',async()=>{
 const good=await deliver();assert.equal(good.res.code,200);assert.equal(good.accepted.length,1);
 const old=await deliver({secret:legacySecret});assert.equal(old.res.code,400);assert.equal(old.accepted.length,0);
 assert.equal(env.STRIPE_WEBHOOK_SECRET,legacySecret,'shared signing configuration is unchanged');
});

test('dedicated guest signing secret fails closed outside exact QA Test database, project and branch',async()=>{
 for(const change of [{VERCEL_ENV:'production'},{VERCEL_PROJECT_ID:'another-project'},
  {SUPABASE_URL:'https://production.invalid'},{VITE_SUPABASE_URL:'https://another.invalid'},
  {STRIPE_SECRET_KEY:'sk_live_synthetic'},{GUEST_QA_WEBHOOK_SECRET:undefined},
  {GUEST_QA_WEBHOOK_SECRET:'whsec_invalid\nvalue'}]){
  const result=await deliver({configuration:{...env,...change}});
  assert.equal(result.res.code,400);assert.equal(result.accepted.length,0);
  const logged=JSON.stringify(result.logs);
  assert.ok(!logged.includes(guestSecret)&&!logged.includes(legacySecret));
 }
 for(const branch of ['main','feat/long-stay-pricing-foundation-20261223','fix/bug-005823-clock-change-nov18']){
  assert.throws(()=>guestQaWebhookSecret({...env,VERCEL_GIT_COMMIT_REF:branch}),/restricted to its review branch/);
 }
});

test('Live and other review branches retain the existing webhook secret despite the extra QA variable',async()=>{
 for(const branch of ['main','qa/recovery-preflight-oct27','feat/long-stay-pricing-foundation-20261223','fix/bug-005823-clock-change-nov18']){
  const configuration={...env,VERCEL_GIT_COMMIT_REF:branch};
  const accepted=await deliver({configuration,secret:legacySecret});assert.equal(accepted.res.code,200);assert.equal(accepted.accepted.length,1);
  const refused=await deliver({configuration,secret:guestSecret});assert.equal(refused.res.code,400);assert.equal(refused.accepted.length,0);
 }
});
