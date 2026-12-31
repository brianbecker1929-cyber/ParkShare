import test, {before, after, beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {uuid_ossp} from '@electric-sql/pglite/contrib/uuid_ossp';
import {loadSnapshot, restoreSnapshot, applyProposals} from '../../scripts/qa-schema-rehearsal.mjs';
import {guestReleaseMigrations} from '../../scripts/guest-checkout-release-probe.mjs';
import {createParkingTariff, quoteParking, quoteParkingExtension} from '../../src/lib/parkingPricing.js';
import {createAvailabilityPreset} from '../../src/lib/listingAvailability.js';

// Full disposable catalog and synthetic records only. No remote connection,
// provider credentials, real property data or financial/email requests.
const HOST = '00000000-0000-4000-8000-00000000a801';
const DRIVER = '00000000-0000-4000-8000-00000000a802';
const OTHER = '00000000-0000-4000-8000-00000000a803';
const GUEST = '00000000-0000-4000-8000-00000000a804';
const NEW_GUEST = '00000000-0000-4000-8000-00000000a805';
const ZONE = 'America/Toronto';
const TARIFF = createParkingTariff({hourly: 3, daily: 15, weekly: 75, monthly: 250});
const MIGRATION = '20261231205243_public_listing_exclusions.sql';
const VEHICLE = {id: 'primary', vehicleType: 'sedan', vehicleMake: 'Toyota', vehicleModel: 'Corolla', vehicleColour: 'Blue', licensePlate: 'SYNTHETIC'};
let db, listings, originalState, originalPage, originalDefinitions, registeredBooking, guestBooking;
const migration = filename => readFile(new URL('../../supabase/migrations/' + filename, import.meta.url), 'utf8');
const first = async (query, args = []) => (await db.query(query, args)).rows[0];

async function asRole(role, run) {
  assert.ok(['anon', 'authenticated', 'service_role'].includes(role));
  await db.exec('savepoint role_scope; set local role ' + role);
  try {
    const result = await run();
    await db.exec('reset role; release savepoint role_scope');
    return result;
  } catch (error) {
    await db.exec('rollback to savepoint role_scope; release savepoint role_scope');
    throw error;
  }
}
async function denied(run, code) {
  await db.exec('savepoint denied');
  try {await assert.rejects(run, error => error.code === code);}
  finally {await db.exec('rollback to savepoint denied; release savepoint denied');}
}
async function captureOriginalState() {
  const state = {};
  for (const table of ['auth.users', 'public.profiles', 'public.listings', 'public.bookings', 'public.booking_extensions',
    'public.booking_holds', 'public.booking_hold_attempts', 'public.pending_booking_extensions', 'public.zero_cost_booking_extensions',
    'parkshare_private.booking_participants']) {
    state[table] = (await db.query('select to_jsonb(t) row from ' + table + ' t order by to_jsonb(t)::text')).rows;
  }
  return state;
}
async function preservedFunctionDefinitions() {
  return (await db.query(`select p.proname name, pg_get_functiondef(p.oid) definition
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('reserve_extension_checkout_hold', 'apply_zero_cost_booking_extension',
      'apply_paid_booking_extension', 'settle_initial_booking_checkout', 'create_booking_hold', 'guest_resolve_participant', 'host_listing_application')
    order by p.proname`)).rows;
}
async function exclude(ids) {
  await db.query('select pg_advisory_xact_lock(id) from unnest($1::bigint[]) chosen(id) order by id', [ids]);
  await db.query(`insert into parkshare_private.public_listing_exclusions(listing_id, reason)
    select id, 'Confirmed synthetic test fixture' from unnest($1::bigint[]) chosen(id)`, [ids]);
}
async function page(cursor = null) {
  return asRole('service_role', async () => (await db.query('select * from public.public_parking_page($1)', [cursor])).rows);
}
function quote(startsAt, hours = 2) {
  return quoteParking({tariff: TARIFF, startsAt, endsAt: new Date(new Date(startsAt).getTime() + hours * 3600_000), timeZone: ZONE});
}
async function guest(id = GUEST) {
  return (await first("select public.guest_create_participant($1,$2,$3::jsonb,$4,$5,now()+interval '60 days') data",
    [id, id + '@example.invalid', JSON.stringify(VEHICLE), 'a'.repeat(64), id.replaceAll('-', '').padEnd(64, 'b')])).data;
}
async function hold(listingId, renterId, q, spot = 'A') {
  return (await first("select public.reserve_priced_booking_hold($1,$2,$3,$4,$5,now()+interval '30 minutes',$6::jsonb) id",
    [listingId, renterId, spot, q.startsAt, q.endsAt, JSON.stringify(q)])).id;
}
async function registerCheckout(listingId, renterId, q, session) {
  const holdId = await hold(listingId, renterId, q);
  const metadata = {hold_id: holdId, listing_id: String(listingId), renter_id: renterId, host_id: HOST,
    connected_account_id: 'acct_synthetic', hours: String(q.hours), subtotal_cents: String(q.subtotalCents),
    service_fee_cents: String(q.serviceFeeCents), total_cents: String(q.totalCents), spot_label: 'A',
    cancellation_policy_version: 'scheduled-full-refund-1h-v1'};
  await db.query(`update public.booking_holds set stripe_checkout_session_id=$2, expected_total_cents=$3,
    expected_connected_account_id='acct_synthetic', checkout_metadata=$4::jsonb where id=$1`, [holdId, session, q.totalCents, JSON.stringify(metadata)]);
  return {id: holdId, row: {listing_id: listingId, renter_id: renterId, hours: q.hours,
    total: q.totalCents / 100, subtotal: q.subtotalCents / 100, service_fee: q.serviceFeeCents / 100,
    stripe_checkout_session_id: session, stripe_payment_intent_id: 'pi_synthetic_' + session,
    stripe_charge_id: 'ch_synthetic_' + session, stripe_connected_account_id: 'acct_synthetic', spot_label: 'A',
    paid_at: q.startsAt, property_time_zone: ZONE, pricing_quote: q}};
}
async function settle(registration) {
  return (await first('select public.settle_initial_booking_checkout($1,$2::jsonb,false) data',
    [registration.id, JSON.stringify(registration.row)])).data;
}

before(async () => {
  db = await PGlite.create({extensions: {btree_gist, uuid_ossp}});
  await restoreSnapshot(db, await loadSnapshot());
  await applyProposals(db);
  for (const filename of ['20261019182335_multiple_refund_ledger_005188.sql', '20261019192851_bounded_public_parking_005220.sql', '20261020205407_extension_settlement_005116_005260.sql',
    '20261021210715_initial_booking_refund_history.sql', '20261101195507_qa_listing_pause_005445.sql', '20261111033631_cancellation_reason_fee_policy.sql']) {
    await db.exec(await migration(filename));
  }
  for (const [id, role] of [[HOST, 'host'], [DRIVER, 'driver'], [OTHER, 'driver']]) {
    await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,jsonb_build_object('name','Synthetic inventory fixture','role',$3::text))",
      [id, id + '@example.invalid', role]);
  }
  listings = [];
  for (let index = 0; index < 65; index++) {
    const row = await first(`insert into public.listings(host_id,title,address,price,spaces,lat,lng,time_zone,availability,spots)
      values($1,$2,'123 Synthetic Street, Toronto ON M5V 2T6',3,2,43.65,-79.38,$3,$4::jsonb,'[{"forRent":true},{"forRent":true}]') returning id`,
      [HOST, 'Synthetic inventory driveway ' + index, ZONE, JSON.stringify(createAvailabilityPreset('anytime', ZONE))]);
    listings.push(Number(row.id));
  }
  for (const filename of guestReleaseMigrations) {
    const sql = await migration(filename);
    await db.exec(filename.startsWith('202611') ? 'begin;' + sql + 'commit;' : sql);
  }
  await db.query('update public.listings set pricing_tariff=$1::jsonb', [JSON.stringify(TARIFF)]);
  await db.query(`update public.profiles set stripe_account_id='acct_synthetic', stripe_onboarding_complete=true,
    stripe_charges_enabled=true, stripe_payouts_enabled=true where id=$1`, [HOST]);
  const startsAt = (await first("select date_trunc('minute',now())-interval '1 hour' starts")).starts;
  const registeredQuote = quote(startsAt, 2);
  const registered = await registerCheckout(listings[0], DRIVER, registeredQuote, 'cs_test_inventory_registered');
  registeredBooking = {q: registeredQuote, booking: (await settle(registered)).booking};
  await guest();
  const guestQuote = quote(startsAt, 8);
  const guestRegistration = await registerCheckout(listings[1], GUEST, guestQuote, 'cs_test_inventory_guest');
  guestBooking = {q: guestQuote, booking: (await settle(guestRegistration)).booking};
  originalState = await captureOriginalState();
  originalDefinitions = await preservedFunctionDefinitions();
  originalPage = (await db.query('select * from public.public_parking_page(null)')).rows;
  await db.exec(await migration(MIGRATION));
});
beforeEach(async () => {await db.exec('begin');});
afterEach(async () => {await db.exec('rollback');});
after(async () => {await db?.close();});

test('empty migration preserves every original listing/account/booking field and existing management functions', async () => {
  assert.deepEqual(await captureOriginalState(), originalState);
  assert.deepEqual(await preservedFunctionDefinitions(), originalDefinitions);
  assert.deepEqual(await page(), originalPage);
  assert.equal((await first('select count(*)::int n from parkshare_private.public_listing_exclusions')).n, 0,
    'The migration must not select any Production or QA fixtures');
});

test('exclusion metadata and RPC remain private, with server read access but no server or browser mutation grants', async () => {
  await exclude([listings[0]]);
  assert.equal((await first("select relrowsecurity enabled from pg_class where oid='parkshare_private.public_listing_exclusions'::regclass")).enabled, true);
  for (const role of ['anon', 'authenticated', 'service_role']) {
    const grants = await first(`select has_table_privilege($1,'parkshare_private.public_listing_exclusions','SELECT') readable,
      has_table_privilege($1,'parkshare_private.public_listing_exclusions','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') writable,
      has_function_privilege($1,'public.excluded_public_listing_ids(bigint[])','EXECUTE') callable`, [role]);
    assert.deepEqual(grants, {readable: role === 'service_role', writable: false, callable: role === 'service_role'});
    if (role !== 'service_role') {
      await denied(() => asRole(role, () => db.query('select * from public.excluded_public_listing_ids($1)', [[listings[0]]])), '42501');
      await denied(() => asRole(role, () => db.query('select * from parkshare_private.public_listing_exclusions')), '42501');
    }
  }
  const records = await asRole('service_role', async () => (await db.query('select * from public.excluded_public_listing_ids($1)', [[listings[0]]])).rows);
  assert.deepEqual(records, [{listing_id: listings[0]}]);
  await denied(() => asRole('service_role', () => db.query("delete from parkshare_private.public_listing_exclusions where listing_id=$1", [listings[0]])), '42501');
  const functions = (await db.query(`select proname name, prosecdef definer, proconfig config from pg_proc
    where oid in ('public.excluded_public_listing_ids(bigint[])'::regprocedure, 'public.public_parking_page(bigint)'::regprocedure,
      'public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb)'::regprocedure) order by proname`)).rows;
  assert.equal(functions.length, 3);
  assert.ok(functions.every(fn => fn.definer === false && fn.config.includes('search_path=""')));
});

test('bounded visibility RPC rejects malformed requests and returns only requested unique excluded IDs', async () => {
  await exclude([listings[0], listings[2]]);
  const rpc = async ids => asRole('service_role', async () => (await db.query('select * from public.excluded_public_listing_ids($1::bigint[])', [ids])).rows);
  assert.deepEqual(await rpc([]), []);
  assert.deepEqual(await rpc([listings[0], listings[0], listings[1]]), [{listing_id: listings[0]}]);
  assert.deepEqual(await rpc([999999]), []);
  assert.deepEqual(await rpc(Array(100).fill(listings[0])), [{listing_id: listings[0]}]);
  for (const ids of [null, [null], [0], [-1], Array(101).fill(listings[0])]) await denied(() => rpc(ids), '22023');
  await denied(() => asRole('service_role', () => db.query("select * from public.excluded_public_listing_ids('{{1,2},{3,4}}'::bigint[])")), '22023');
});

test('exclusions apply before both the first-page limit and cursor pagination without skipping real inventory', async () => {
  const hidden = [listings.at(-1), listings.at(-2), listings[30]];
  await exclude(hidden);
  const expected = listings.filter(id => !hidden.includes(id)).reverse();
  const firstPage = await page();
  assert.equal(firstPage.length, 51);
  assert.deepEqual(firstPage.map(row => Number(row.id)), expected.slice(0, 51));
  const secondPage = await page(firstPage[49].id);
  assert.deepEqual(secondPage.map(row => Number(row.id)), expected.slice(50));
  assert.deepEqual([...firstPage.slice(0, 50), ...secondPage].map(row => Number(row.id)), expected);
});

test('a hidden newest page still returns older visible spaces and an entirely excluded marketplace is genuinely empty', async () => {
  await exclude(listings.slice(-51));
  assert.deepEqual((await page()).map(row => Number(row.id)), listings.slice(0, 14).reverse());
  await exclude(listings.slice(0, 14));
  assert.deepEqual(await page(), []);
  assert.deepEqual(await captureOriginalState(), originalState);
});

test('removing exclusion metadata restores discovery without changing listing data, prices or account readiness', async () => {
  await exclude([listings.at(-1), listings[0]]);
  assert.ok(!(await page()).some(row => Number(row.id) === listings.at(-1)));
  await db.query('delete from parkshare_private.public_listing_exclusions where listing_id=any($1::bigint[])', [[listings.at(-1), listings[0]]]);
  assert.deepEqual(await page(), originalPage);
  assert.deepEqual(await captureOriginalState(), originalState);
});

test('excluded initial checkouts reject registered and new guest identities before holds or attempt history can be written', async () => {
  await guest(NEW_GUEST);
  await exclude([listings[2]]);
  const q = quote(new Date(Date.now() + 86400_000).toISOString());
  const before = await first('select (select count(*)::int from public.booking_holds) holds, (select count(*)::int from public.booking_hold_attempts) attempts');
  for (const renter of [DRIVER, NEW_GUEST]) {
    await denied(() => asRole('service_role', () => hold(listings[2], renter, q)), 'P0081');
  }
  assert.deepEqual(await first('select (select count(*)::int from public.booking_holds) holds, (select count(*)::int from public.booking_hold_attempts) attempts'), before);
  assert.equal((await first('select count(*)::int n from auth.users where id=$1', [NEW_GUEST])).n, 0);
  assert.equal((await first('select count(*)::int n from public.profiles where id=$1', [NEW_GUEST])).n, 0);
});

test('unexcluded initial checkouts still reserve the authoritative quote for registered and guest Drivers', async () => {
  await guest(NEW_GUEST);
  const q = quote(new Date(Date.now() + 86400_000).toISOString());
  for (const [renter, spot] of [[DRIVER, 'A'], [NEW_GUEST, 'B']]) {
    const id = await asRole('service_role', () => hold(listings[2], renter, q, spot));
    const row = await first('select renter_id,listing_id,pricing_quote from public.booking_holds where id=$1', [id]);
    assert.equal(row.renter_id, renter);
    assert.equal(Number(row.listing_id), listings[2]);
    assert.deepEqual(row.pricing_quote, q);
  }
});

test('Host access to an excluded listing and existing registered/guest booking identities remain intact', async () => {
  await exclude([listings[0], listings[1]]);
  assert.deepEqual(await captureOriginalState(), originalState);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [HOST]);
  const owner = await asRole('authenticated', async () => (await db.query('select id,title,is_paused from public.listings where id=any($1::bigint[]) order by id', [[listings[0], listings[1]]])).rows);
  assert.equal(owner.length, 2);
  assert.ok(owner.every(row => row.is_paused === false));
  const contact = await asRole('service_role', () => first('select public.guest_resolve_participant($1) person', [GUEST]));
  assert.equal(Number(contact.person.bookingId), Number(guestBooking.booking.id));
  assert.equal(contact.person.kind, 'guest');
  assert.deepEqual(await preservedFunctionDefinitions(), originalDefinitions);
});

test('a previously registered payment still settles and replays safely after its listing is hidden', async () => {
  const q = quote(new Date(Date.now() + 86400_000).toISOString());
  const registration = await registerCheckout(listings[2], DRIVER, q, 'cs_test_inventory_inflight');
  await exclude([listings[2]]);
  const applied = await asRole('service_role', () => settle(registration));
  assert.equal(applied.applied, true);
  assert.equal(applied.booking.status, 'confirmed');
  assert.equal(applied.booking.total, q.totalCents / 100);
  assert.equal((await asRole('service_role', () => settle(registration))).applied, false);
  assert.equal((await first('select count(*)::int n from public.bookings where stripe_checkout_session_id=$1', [registration.row.stripe_checkout_session_id])).n, 1);
});

test('an existing guest keeps free additional time and replay protection on an excluded listing', async () => {
  const {q, booking} = guestBooking;
  await exclude([Number(booking.listing_id)]);
  const next = quoteParkingExtension({previousQuote: q, endsAt: new Date(new Date(q.endsAt).getTime() + 3600_000)}).quote;
  const args = [booking.id, GUEST, '00000000-0000-4000-8000-00000000a806', JSON.stringify(q), JSON.stringify(next)];
  const apply = () => asRole('service_role', () => first('select public.apply_zero_cost_booking_extension($1,$2,$3,$4::jsonb,$5::jsonb) result', args));
  assert.equal((await apply()).result.applied, true);
  assert.equal((await apply()).result.applied, false);
  const saved = await first('select hours,total,accepted_pricing_quote,pricing_quote from public.bookings where id=$1', [booking.id]);
  assert.equal(Number(saved.hours), 9);
  assert.equal(Number(saved.total), q.totalCents / 100);
  assert.deepEqual(saved.accepted_pricing_quote, q);
  assert.deepEqual(saved.pricing_quote, next);
  assert.equal((await first('select count(*)::int n from public.zero_cost_booking_extensions where booking_id=$1', [booking.id])).n, 1);
});

test('an existing registered Driver keeps paid additional time, frozen pricing and settlement replay on an excluded listing', async () => {
  const {q, booking} = registeredBooking;
  await exclude([Number(booking.listing_id)]);
  const delta = quoteParkingExtension({previousQuote: q, endsAt: new Date(new Date(q.endsAt).getTime() + 6 * 3600_000)});
  const reserved = await asRole('service_role', () => first("select * from public.reserve_extension_checkout_hold($1,$2,6,now()+interval '30 minutes')", [booking.id, DRIVER]));
  await db.query("update public.booking_holds set stripe_checkout_session_id='cs_test_inventory_extension',expected_connected_account_id='acct_synthetic',expected_total_cents=$2 where id=$1", [reserved.hold_id, delta.totalCents]);
  await db.query(`insert into public.pending_booking_extensions(booking_id,renter_id,added_hours,expected_total_cents,expected_service_fee_cents,
    expected_connected_account_id,stripe_checkout_session_id,hold_id,pricing_quote,previous_pricing_quote)
    values($1,$2,6,$3,$4,'acct_synthetic','cs_test_inventory_extension',$5,$6::jsonb,$7::jsonb)`,
    [booking.id, DRIVER, delta.totalCents, delta.serviceFeeCents, reserved.hold_id, JSON.stringify(delta.quote), JSON.stringify(q)]);
  const apply = () => asRole('service_role', () => first("select * from public.apply_paid_booking_extension('cs_test_inventory_extension',$1,$2,6,$3,'pi_synthetic_extension','ch_synthetic_extension','acct_synthetic',now())", [booking.id, DRIVER, delta.totalCents]));
  assert.equal((await apply()).applied, true);
  assert.equal((await apply()).applied, false);
  const saved = await first('select hours,total,accepted_pricing_quote,pricing_quote from public.bookings where id=$1', [booking.id]);
  assert.equal(Number(saved.hours), 8);
  assert.equal(Number(saved.total), q.totalCents / 100);
  assert.deepEqual(saved.accepted_pricing_quote, q);
  assert.deepEqual(saved.pricing_quote, delta.quote);
  assert.equal(Number((await first("select added_amount from public.booking_extensions where stripe_checkout_session_id='cs_test_inventory_extension'")).added_amount), delta.totalCents / 100);
});
