import assert from 'node:assert/strict';
import test from 'node:test';
import { createDrivewayAddressHandler } from '../api/driveway-planner-address.js';

const record = (changes = {}) => ({ ADDRESS_FULL: '100 Queen St W', geometry: JSON.stringify({ type: 'Point', coordinates: [-79.3839500909972, 43.6534286150659] }), ...changes });
const ok = (records = [record()]) => ({ ok: true, json: async () => ({ success: true, result: { records } }) });
const preview = fetchImpl => createDrivewayAddressHandler({ fetchImpl, environment: () => 'preview' });
async function request(handler, q = '100 Queen St W', method = 'GET') {
  const res = { code: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ method, query: { q } }, res);
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  return res;
}

test('production returns404 before method checks, cache or fetching', async () => {
  let env = 'preview', calls = 0;
  const handler = createDrivewayAddressHandler({ environment: () => env, fetchImpl: async () => { calls++; return ok(); } });
  assert.equal((await request(handler)).code, 200);
  env = 'production';
  for (const method of ['GET', 'POST']) {
    const res = await request(handler, '100 Queen St W', method);
    assert.equal(res.code, 404); assert.deepEqual(res.body, { error: 'Not found' });
  }
  assert.equal(calls, 1);
});

test('nonGET and invalid queries never fetch', async () => {
  const handler = preview(() => assert.fail('Unexpected network request'));
  const res = await request(handler, '100 Queen St W', 'POST');
  assert.equal(res.code, 405); assert.equal(res.headers.Allow, 'GET');
  for (const q of [null, [], ['100 Queen St W'], {}, 1234, '', '12', 'Toronto', '12345', '  1a  ', '1a\nQueen', '1' + 'a'.repeat(120)]) assert.equal((await request(handler, q)).code, 400, JSON.stringify(q));
  const missing = await request(async (req, out) => { delete req.query.q; return handler(req, out); });
  assert.equal(missing.code, 400);
});

test('uses fixed licensed resource and bounded field-scoped query; validates result projection', async () => {
  let calls = 0;
  const handler = preview(async (urlString, options) => {
    calls++;
    const url = new URL(urlString);
    assert.equal(url.origin, 'https://ckan0.cf.opendata.inter.prod-toronto.ca');
    assert.equal(url.pathname, '/api/3/action/datastore_search');
    assert.equal(url.searchParams.get('resource_id'), '0b3756af-9caf-4f0f-ac28-9c6617adede4');
    assert.deepEqual(JSON.parse(url.searchParams.get('q')), { ADDRESS_FULL: '100 Queen St W' });
    assert.equal(url.searchParams.get('limit'), '8'); assert.equal(url.searchParams.get('include_total'), 'false');
    assert.equal(url.searchParams.get('fields'), 'ADDRESS_POINT_ID,ADDRESS_FULL,MUNICIPALITY_NAME,geometry');
    assert.equal(options.redirect, 'error'); assert.equal(options.headers.Accept, 'application/json'); assert.ok(options.signal instanceof AbortSignal);
    return ok([record(), record()]);
  });
  const res = await request(handler, '  100  Queen St W ');
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { results: [{ label: '100 Queen St W, Toronto', lat: 43.6534286150659, lng: -79.3839500909972 }] });
  res.body.results[0].label = 'Caller mutation';
  assert.equal((await request(handler, '100 queen st w')).body.results[0].label, '100 Queen St W, Toronto');
  assert.equal(calls, 1);
});

test('valid empty records return clean empty results', async () => {
  const res = await request(preview(async () => ok([])));
  assert.equal(res.code, 200); assert.deepEqual(res.body, { results: [] });
});

test('malformed and failed upstream responses return502 without source details', async () => {
  const payloads = [null, {}, { success: false, error: 'private detail' }, { success: true, result: {} }, { success: true, result: { records: null } }, { success: true, result: { records: {} } }, { success: true, result: { records: Array(9).fill(record()) } }];
  const providers = payloads.map(payload => async () => ({ ok: true, json: async () => payload }));
  providers.push(async () => ({ ok: false }), async () => { throw Error('private detail'); }, async () => ({ ok: true, json: async () => { throw Error('private detail'); } }));
  for (const provider of providers) { const res = await request(preview(provider)); assert.equal(res.code, 502); assert.ok(!JSON.stringify(res.body).includes('private detail')); }
});

test('only finite actual WGS84 Toronto Point geometry and nonblank labels are accepted', async () => {
  const invalid = [null, record({ ADDRESS_FULL: null }), record({ ADDRESS_FULL: '' }), record({ ADDRESS_FULL: 'a'.repeat(161) }), record({ ADDRESS_FULL: '100 Queen\nSt W' }), record({ geometry: null }), record({ geometry: {} }), record({ geometry: '{' }), record({ geometry: 'null' })];
  for (const geometry of [
    { type: 'Polygon', coordinates: [-79.38, 43.65] }, { type: 'Point', coordinates: ['-79.38', 43.65] },
    { type: 'Point', coordinates: [-79.38, null] }, { type: 'Point', coordinates: [-79.38, 43.65, 0] },
    { type: 'Point', coordinates: [] }, { type: 'Point', coordinates: [314160.995, 4834838.231] },
    { type: 'Point', coordinates: [43.65, -79.38] }, { type: 'Point', coordinates: [-80, 43.65] }, { type: 'Point', coordinates: [-79.38, 44.1] },
  ]) invalid.push(record({ geometry: JSON.stringify(geometry) }));
  invalid.push(record({ geometry: '{"type":"Point","coordinates":[-79.38,1e309]}' }));
  for (const row of invalid) assert.equal((await request(preview(async () => ok([row])))).code, 502, JSON.stringify(row));
});

test('timeout bounds a hanging provider and aborts the request', async () => {
  let signal;
  const handler = createDrivewayAddressHandler({ environment: () => 'preview', timeoutMs: 5, fetchImpl: async (_url, options) => { signal = options.signal; return new Promise(() => {}); } });
  const res = await request(handler);
  assert.equal(res.code, 502); assert.equal(signal.aborted, true); assert.match(res.body.error, /temporarily unavailable/);
});

test('cache expires, is capped at50 entries and never caches provider failures', async () => {
  let timestamp = 0, calls = 0, failing = false;
  const handler = createDrivewayAddressHandler({ environment: () => 'preview', now: () => timestamp, fetchImpl: async () => { calls++; if (failing) throw Error('unavailable'); return ok(); } });
  await request(handler); await request(handler); assert.equal(calls, 1);
  timestamp = 300001; await request(handler); assert.equal(calls, 2);
  for (let index = 0; index < 50; index++) await request(handler, `${index + 1} Example St`);
  await request(handler); assert.equal(calls, 53, 'oldest address was evicted');
  failing = true; assert.equal((await request(handler, '99 Failed St')).code, 502);
  failing = false; assert.equal((await request(handler, '99 Failed St')).code, 200); assert.equal(calls, 55);
});
