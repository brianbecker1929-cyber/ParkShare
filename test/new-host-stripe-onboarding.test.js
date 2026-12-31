import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHostOnboardingHandlers} from './helpers/new-host-onboarding.js';
import {trustedStripeReturnOrigin} from '../api/_trusted-stripe-origin.js';

const HOST = '10000000-0000-4000-8000-00000000c101';
const OTHER = '10000000-0000-4000-8000-00000000c102';
const ORIGIN = 'https://new-host.example.invalid';
const READY = {details_submitted: true, charges_enabled: true, payouts_enabled: true};
const libSource = await readFile(new URL('../api/_lib.js', import.meta.url), 'utf8');
const authenticationSource = libSource.slice(libSource.indexOf('export function getBearerToken'),
  libSource.indexOf('export function getOrigin')).replaceAll('export ', '');

function fixture({role = 'host', missingProfile = false, linkedAccount = null,
  failSave = false, failCreate = false, failLink = false, failRetrieve = false,
  originConfigured = true} = {}) {
  const calls = [], creations = [], links = [], writes = [];
  const profile = {id: HOST, name: 'Synthetic new Host', email: 'fresh-host@example.invalid',
    role, stripe_account_id: linkedAccount, stripe_onboarding_complete: false,
    stripe_charges_enabled: false, stripe_payouts_enabled: false};
  const other = {id: OTHER, name: 'Other synthetic Host', email: 'other-host@example.invalid',
    role: 'host', stripe_account_id: 'acct_test_other_host'};
  const user = {id: HOST, email: 'auth-host@example.invalid',
    user_metadata: {role: 'host', stripe_account_id: 'acct_test_untrusted_metadata'}};
  const state = {failSave, failCreate, failLink, failRetrieve,
    account: {id: linkedAccount || 'acct_test_new_host', ...READY,
      details_submitted: false, charges_enabled: false, payouts_enabled: false,
      requirements: {currently_due: ['business_profile.url'], past_due: []}}};
  const db = {from(table) {
    assert.equal(table, 'profiles');
    let update = null;
    const query = {
      select() {return query;},
      update(value) {update = value; return query;},
      eq(field, id) {
        assert.equal(field, 'id');
        if (update) return Promise.resolve().then(() => {
          calls.push('save-profile'); writes.push({id, value: {...update}});
          if (state.failSave) return {error: Error('Synthetic profile persistence failure')};
          assert.equal(id, HOST, 'Only the authenticated Host profile may be updated');
          Object.assign(profile, update);
          return {error: null};
        });
        return {single: async () => {
          calls.push('read-profile');
          return {data: missingProfile ? null : id === HOST ? {...profile} : {...other}, error: null};
        }};
      },
    };
    return query;
  }};
  const stripe = {
    accounts: {
      async create(parameters) {
        calls.push('create-account'); creations.push(parameters);
        if (state.failCreate) throw Error('Synthetic restricted-key account creation denied');
        return {...state.account};
      },
      async retrieve(id) {
        calls.push('retrieve-account');
        assert.equal(id, profile.stripe_account_id, 'Readiness belongs to the current Host account');
        if (state.failRetrieve) throw Error('Synthetic restricted-key account read denied');
        return {...state.account};
      },
    },
    accountLinks: {async create(parameters) {
      calls.push('create-link'); links.push(parameters);
      assert.equal(profile.stripe_account_id, parameters.account, 'Persist the account before issuing onboarding access');
      if (state.failLink) throw Error('Synthetic restricted-key account link denied');
      return {url: 'https://connect.stripe.com/setup/test/synthetic-onboarding'};
    }},
  };
  // Exercise the deployed authentication function with a simulated Auth service.
  // The endpoint still has to validate a Bearer before consulting profile roles.
  const authDependencies = {
    missingEnvVars: [],
    supabaseAuth: {auth: {async getUser(token) {
      calls.push('verify-bearer');
      return token === 'synthetic-host-token'
        ? {data: {user}, error: null}
        : {data: {user: null}, error: {message: 'Synthetic expired session'}};
    }}},
    console: {error() {}, warn() {}},
  };
  const requireUser = new Function(...Object.keys(authDependencies),
    authenticationSource + '\nreturn requireUser;')(...Object.values(authDependencies));
  const handlers = createHostOnboardingHandlers({db, stripe, requireUser, appUrl: ORIGIN,
    getOrigin: req => trustedStripeReturnOrigin({nodeEnv: 'production',
      appUrl: originConfigured ? ORIGIN : undefined, requestHost: req.headers.host})});
  async function call(kind = 'onboarding', {headers = {}, body = {}, method} = {}) {
    const response = {statusCode: 200, headers: {}, status(code) {this.statusCode = code; return this;},
      setHeader(key, value) {this.headers[key] = value;}, json(value) {this.body = value; return this;}};
    await handlers[kind]({method: method || (kind === 'status' ? 'GET' : 'POST'),
      url: '/api/connect-' + kind, body,
      headers: {host: 'attacker.invalid', authorization: 'Bearer synthetic-host-token', ...headers}}, response);
    return response;
  }
  return {call, calls, creations, links, writes, profile, other, user, state};
}

test('a fresh authenticated Host creates and owns one simulated Standard account before receiving a trusted onboarding link', async () => {
  const f = fixture();
  assert.equal(f.profile.stripe_account_id, null, 'The fixture starts without an existing connected account');
  const result = await f.call('onboarding', {body: {hostId: OTHER, stripe_account_id: 'acct_test_other_host', email: 'injected@example.invalid'}});
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.url, 'https://connect.stripe.com/setup/test/synthetic-onboarding');
  assert.deepEqual(f.calls, ['verify-bearer', 'read-profile', 'create-account', 'save-profile', 'create-link']);
  assert.deepEqual(f.creations, [{type: 'standard', country: 'CA', email: 'fresh-host@example.invalid',
    business_profile: {product_description: 'Short-term parking spaces offered through the MyParkShare marketplace', url: ORIGIN},
    metadata: {parkshare_user_id: HOST, parkshare_role: 'host'}}]);
  assert.deepEqual(f.writes, [{id: HOST, value: {stripe_account_id: 'acct_test_new_host'}}]);
  assert.equal(f.other.stripe_account_id, 'acct_test_other_host');
  assert.deepEqual(f.links, [{account: 'acct_test_new_host', refresh_url: ORIGIN + '/?stripe_onboarding=refresh',
    return_url: ORIGIN + '/?stripe_onboarding=return', type: 'account_onboarding', collection_options: {fields: 'eventually_due'}}]);
  const incomplete = await f.call('status');
  assert.equal(incomplete.statusCode, 200);
  assert.equal(incomplete.body.connected, true);
  assert.equal(incomplete.body.onboardingComplete, false);
  assert.equal(f.profile.stripe_onboarding_complete, false);
  Object.assign(f.state.account, READY, {requirements: {currently_due: [], past_due: []}});
  const complete = await f.call('status');
  assert.deepEqual(complete.body, {connected: true, onboardingComplete: true,
    chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true, requirementsDue: []});
  assert.equal(f.profile.stripe_onboarding_complete, true);
  assert.equal(f.profile.stripe_charges_enabled, true);
  assert.equal(f.profile.stripe_payouts_enabled, true);
  assert.ok(f.writes.every(write => write.id === HOST));
  assert.equal(f.creations.length, 1, 'Readiness refresh does not create more accounts');
});

test('an unlinked fresh Host status reports setup required without creating or reading a Stripe account', async () => {
  const f = fixture();
  const result = await f.call('status');
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, {connected: false, onboardingComplete: false, chargesEnabled: false,
    payoutsEnabled: false, requirementsDue: []});
  assert.deepEqual(f.calls, ['verify-bearer', 'read-profile']);
  assert.deepEqual(f.writes, []);
});

test('each incomplete Stripe state stays unready and status deduplicates required items', async () => {
  for (const details_submitted of [false, true]) for (const charges_enabled of [false, true]) for (const payouts_enabled of [false, true]) {
    if (details_submitted && charges_enabled && payouts_enabled) continue;
    const f = fixture({linkedAccount: 'acct_test_existing'});
    Object.assign(f.state.account, {details_submitted, charges_enabled, payouts_enabled,
      requirements: {currently_due: ['business_profile.url'], past_due: ['business_profile.url', 'external_account']}});
    const result = await f.call('status');
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.onboardingComplete, false);
    assert.equal(f.profile.stripe_onboarding_complete, false);
    assert.deepEqual(result.body.requirementsDue, ['business_profile.url', 'external_account']);
  }
});

test('repeated onboarding reuses only the authenticated Host saved account', async () => {
  const f = fixture();
  assert.equal((await f.call()).statusCode, 200);
  assert.equal((await f.call('onboarding', {body: {hostId: OTHER, account: 'acct_test_other_host'}})).statusCode, 200);
  assert.equal(f.creations.length, 1);
  assert.equal(f.links.length, 2);
  assert.ok(f.links.every(link => link.account === 'acct_test_new_host'));
});

test('missing or invalid Bearer sessions never obtain onboarding or status from a guest cookie or request identity', async () => {
  for (const kind of ['onboarding', 'status']) for (const authorization of ['', 'Bearer expired', 'Basic synthetic']) {
    const f = fixture();
    const result = await f.call(kind, {headers: {authorization, cookie: '__Host-parkshare_guest=synthetic'}, body: {hostId: HOST, role: 'host'}});
    assert.equal(result.statusCode, 401);
    assert.deepEqual(f.calls, authorization === 'Bearer expired' ? ['verify-bearer'] : []);
    assert.deepEqual(f.writes, []);
  }
});

test('authoritative Driver profiles and missing Host profiles cannot create payout resources', async () => {
  for (const kind of ['onboarding', 'status']) {
    const driver = fixture({role: 'driver'});
    const rejected = await driver.call(kind, {body: {role: 'host', hostId: OTHER}});
    assert.equal(rejected.statusCode, 403);
    assert.deepEqual(driver.calls, ['verify-bearer', 'read-profile']);
    const missing = fixture({missingProfile: true});
    assert.equal((await missing.call(kind)).statusCode, 404);
    assert.deepEqual(missing.calls, ['verify-bearer', 'read-profile']);
  }
});

test('failed persistence never emits onboarding access for an unbound account', async () => {
  const f = fixture({failSave: true});
  const result = await f.call();
  assert.equal(result.statusCode, 500);
  assert.equal(result.body.url, undefined);
  assert.equal(f.profile.stripe_account_id, null);
  assert.equal(f.links.length, 0);
  assert.deepEqual(f.calls, ['verify-bearer', 'read-profile', 'create-account', 'save-profile']);
});

test('account creation and account-link permission failures stop safely, and a saved account is reused on retry', async () => {
  const deniedCreate = fixture({failCreate: true});
  assert.equal((await deniedCreate.call()).statusCode, 500);
  assert.equal(deniedCreate.profile.stripe_account_id, null);
  assert.equal(deniedCreate.writes.length, 0);
  assert.equal(deniedCreate.links.length, 0);
  const deniedLink = fixture({failLink: true});
  assert.equal((await deniedLink.call()).statusCode, 500);
  assert.equal(deniedLink.profile.stripe_account_id, 'acct_test_new_host');
  deniedLink.state.failLink = false;
  assert.equal((await deniedLink.call()).statusCode, 200);
  assert.equal(deniedLink.creations.length, 1);
});

test('a provider readiness error cannot update cached Host readiness and can be retried', async () => {
  const f = fixture({linkedAccount: 'acct_test_existing', failRetrieve: true});
  const failed = await f.call('status');
  assert.equal(failed.statusCode, 500);
  assert.deepEqual(f.writes, []);
  f.state.failRetrieve = false;
  Object.assign(f.state.account, READY);
  assert.equal((await f.call('status')).body.onboardingComplete, true);
  assert.equal(f.profile.stripe_onboarding_complete, true);
});

test('missing trusted redirect configuration fails before any database or Stripe side effect', async () => {
  const f = fixture({originConfigured: false});
  const result = await f.call();
  assert.equal(result.statusCode, 500);
  assert.deepEqual(f.calls, ['verify-bearer']);
  assert.equal(f.creations.length, 0);
  assert.equal(f.links.length, 0);
});

test('Host onboarding and status accept only their declared methods before authentication', async () => {
  for (const [kind, method, allowed] of [['onboarding', 'GET', 'POST'], ['status', 'POST', 'GET']]) {
    const f = fixture();
    const result = await f.call(kind, {method});
    assert.equal(result.statusCode, 405);
    assert.equal(result.headers.Allow, allowed);
    assert.deepEqual(f.calls, []);
  }
});
