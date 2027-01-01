// Review-only Toronto municipal address points, independently sourced from the City.
// https://open.toronto.ca/dataset/address-points-municipal-toronto-one-address-repository/
// Contains information licensed under the Open Government Licence – Toronto:
// https://open.toronto.ca/open-data-licence/
// Point coordinates are WGS84 [longitude, latitude] (EPSG:4326), not Google data.
const LOOKUP_URL = 'https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/datastore_search';
const RESOURCE_ID = '0b3756af-9caf-4f0f-ac28-9c6617adede4';
const FIELDS = 'ADDRESS_POINT_ID,ADDRESS_FULL,MUNICIPALITY_NAME,geometry';
const BAD_TEXT = /[\u0000-\u001f\u007f-\u009f]/;
const QUERY_ERROR = 'Enter a street number and street name using 4–120 characters.';

function normalizeResults(payload) {
  const records = payload?.result?.records;
  if (payload?.success !== true || !Array.isArray(records) || records.length > 8) throw Error('Invalid address response');
  const results = [], seen = new Set();
  for (const record of records) {
    const address = record?.ADDRESS_FULL;
    if (typeof address !== 'string' || !address.trim() || address.length > 160 || BAD_TEXT.test(address) || typeof record?.geometry !== 'string') throw Error('Invalid address record');
    const geometry = JSON.parse(record.geometry), coordinates = geometry?.coordinates;
    if (geometry?.type !== 'Point' || !Array.isArray(coordinates) || coordinates.length !== 2 || !coordinates.every(value => typeof value === 'number' && Number.isFinite(value))) throw Error('Invalid address point');
    const [lng, lat] = coordinates;
    // Broad Toronto envelope rejects misprojected points; imagery coverage is checked separately.
    if (lat < 43.5 || lat > 44 || lng < -79.8 || lng > -79.0) throw Error('Outside Toronto');
    const label = `${address.trim()}, Toronto`, key = `${label.toLowerCase()}|${lat}|${lng}`;
    if (!seen.has(key)) { seen.add(key); results.push({ label, lat, lng }); }
  }
  return results;
}

export function createDrivewayAddressHandler({
  fetchImpl = (...args) => fetch(...args),
  environment = () => process.env.VERCEL_ENV,
  now = () => Date.now(),
  timeoutMs = 5000,
} = {}) {
  // Ephemeral bounded warm-instance cache. Never log addresses or source rows.
  const cache = new Map();
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (environment() === 'production') return res.status(404).json({ error: 'Not found' });
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Use GET to search for an address.' });
    }
    const raw = req.query?.q;
    if (typeof raw !== 'string' || raw.length > 120 || BAD_TEXT.test(raw)) return res.status(400).json({ error: QUERY_ERROR });
    const query = raw.trim().replace(/\s+/g, ' ');
    if (query.length < 4 || !/\d/.test(query) || !/[a-z]/i.test(query)) return res.status(400).json({ error: QUERY_ERROR });
    const key = query.toLowerCase(), cached = cache.get(key);
    if (cached && cached.expiresAt > now()) return res.status(200).json({ results: cached.results.map(result => ({ ...result })) });
    cache.delete(key);
    const url = new URL(LOOKUP_URL);
    url.searchParams.set('resource_id', RESOURCE_ID);
    // Field-scoped full-text query against a fixed CKAN resource, never arbitrary SQL.
    url.searchParams.set('q', JSON.stringify({ ADDRESS_FULL: query }));
    url.searchParams.set('fields', FIELDS);
    url.searchParams.set('limit', '8');
    url.searchParams.set('include_total', 'false');
    const controller = new AbortController();
    let timeout;
    try {
      const results = await Promise.race([
        (async () => {
          const response = await fetchImpl(url.toString(), { headers: { Accept: 'application/json' }, signal: controller.signal, redirect: 'error' });
          if (!response?.ok) throw Error('Address source unavailable');
          return normalizeResults(await response.json());
        })(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => { controller.abort(); reject(Error('Address lookup timed out')); }, timeoutMs);
        }),
      ]);
      const timestamp = now();
      for (const [cacheKey, entry] of cache) if (entry.expiresAt <= timestamp) cache.delete(cacheKey);
      while (cache.size >= 50) cache.delete(cache.keys().next().value);
      cache.set(key, { expiresAt: timestamp + 300000, results });
      return res.status(200).json({ results: results.map(result => ({ ...result })) });
    } catch {
      return res.status(502).json({ error: 'Toronto address search is temporarily unavailable. Try again, or continue with a measured layout.' });
    } finally { clearTimeout(timeout); }
  };
}

export default createDrivewayAddressHandler();
