import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timingSafeEqual} from 'node:crypto';

const raw = readFileSync(new URL('../api/send-payment-alerts.js', import.meta.url), 'utf8');
const source = raw.slice(raw.indexOf('export default async function handler'))
  .replace('export default async function handler', 'return async function handler');
function fixture({secret = 'synthetic_secret', result = {enabled: true, accepted: 0, failed: 0}, error = false, env = {}} = {}) {
  const calls = [], logs = [], db = {};
  const logger = {error(...args){logs.push(args);},info(...args){logs.push(args);}};
  const drainPaymentAlerts = async args => {calls.push(args);if (error) throw new Error('DO_NOT_SEND');return result;};
  const handler = new Function('process','timingSafeEqual','supabaseAdmin','drainPaymentAlerts','console',source)
    ({env:{CRON_SECRET:secret,...env}},timingSafeEqual,db,drainPaymentAlerts,logger);
  return {calls, logs, async run({method = 'GET', auth = 'Bearer synthetic_secret'} = {}) {
    const headers = {}, res = {setHeader(k,v){headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;return this;}};
    await handler({method,headers:{authorization:auth}},res);return {...res,headers};
  }};
}
test('alert drain rejects unsupported methods and invalid credentials before reading the queue',async()=>{
  for(const [request,status] of [[{method:'POST'},405],[{auth:''},401],[{auth:'Bearer wrong'},401]]) {
    const f=fixture();assert.equal((await f.run(request)).code,status);assert.equal(f.calls.length,0);
  }
  const f=fixture({secret:''});assert.equal((await f.run()).code,503);assert.equal(f.calls.length,0);
});
test('authorized drain fails closed when disabled, unconfigured or unavailable',async()=>{
  for(const options of [{result:{enabled:false,reason:'disabled'}},{error:true},{result:{enabled:true,failed:1}}]) {
    const f=fixture(options),res=await f.run();assert.equal(res.code,503);assert.equal(f.calls.length,1);
    assert.doesNotMatch(JSON.stringify(res.body),/DO_NOT_SEND|synthetic_secret/);
  }
});
test('authorized email-only worker returns its actual counts without caching',async()=>{
  const f=fixture({result:{enabled:true,accepted:1,pending:2,blocked:1,busy:0,failed:0}}),res=await f.run();
  assert.equal(res.code,200);assert.equal(res.headers['Cache-Control'],'private, no-store');
  assert.equal(res.body.accepted,1);assert.equal(f.calls.length,1);
});

test('configuration diagnostics retain guard decisions without disclosing credentials or addresses', async()=>{
  for (const reason of ['environment_mismatch', 'DO_NOT_LOG_REASON']) {
    const f=fixture({result:{enabled:false,reason},env:{
      VERCEL_PROJECT_ID:'prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z',VERCEL_ENV:'production',
      SUPABASE_URL:'https://oyxrussraxjgqwzpwyca.supabase.co',
      STRIPE_SECRET_KEY:'sk_test_DO_NOT_LOG_STRIPE',EMAIL_FROM:'DO_NOT_LOG_SENDER@example.com',
      PAYMENT_ALERT_EMAIL_TO:'DO_NOT_LOG_RECIPIENT@example.com',RESEND_API_KEY:'DO_NOT_LOG_RESEND',
      SUPABASE_SERVICE_ROLE_KEY:'DO_NOT_LOG_DATABASE'
    }});
    assert.equal((await f.run()).code,503);
    assert.equal(f.logs[0][0],'[payment-alert-worker] configuration refused');
    const diagnostic=f.logs[0][1];
    assert.equal(diagnostic.reason,reason==='environment_mismatch'?reason:'unknown');
    assert.equal(diagnostic.stripeMode,'test');
    assert.equal(diagnostic.productionProject,true);assert.equal(diagnostic.productionRuntime,true);
    assert.equal(diagnostic.productionDatabase,true);
    assert.equal(Object.values(diagnostic).filter(v=>typeof v==='boolean').length,7);
    assert.doesNotMatch(JSON.stringify(f.logs),/DO_NOT_LOG|synthetic_secret|@example\.com|supabase\.co/);
  }
});
