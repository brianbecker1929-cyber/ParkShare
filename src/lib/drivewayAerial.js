// The planner uses openly licensed Toronto imagery, not Google content.
export const TORONTO_AERIAL_SERVICE = 'https://gis.toronto.ca/arcgis/rest/services/basemap/cot_ortho/MapServer';
export const TORONTO_LICENCE = 'https://open.toronto.ca/open-data-licence/';
export const TORONTO_ATTRIBUTION = 'Contains information licensed under the Open Government Licence – Toronto.';
const R = 6378137, rad = degrees => degrees * Math.PI / 180;
const COVERAGE = {west: -79.67995, east: -79.07021, south: 43.54838, north: 43.91005};
export function validPlannerAnchor(a) {
  return Boolean(a && typeof a.lat === 'number' && typeof a.lng === 'number'
    && Number.isFinite(a.lat) && Number.isFinite(a.lng) && Math.abs(a.lat) < 85 && Math.abs(a.lng) <= 180);
}
export function withinTorontoAerialExtent(a) {
  return validPlannerAnchor(a) && a.lat >= COVERAGE.south && a.lat <= COVERAGE.north && a.lng >= COVERAGE.west && a.lng <= COVERAGE.east;
}
export function getDrivewayAerial(anchor, {span = 45, x = 0, y = 0, aspect = 1} = {}) {
  const base = {attribution: TORONTO_ATTRIBUTION, yearLabel: 'City of Toronto aerial imagery', licence: TORONTO_LICENCE};
  if (!withinTorontoAerialExtent(anchor)) return {...base, url: null, available: false,
    reason: 'Aerial imagery in this review covers Toronto only. Use a measured layout for this location.'};
  if (![span, x, y, aspect].every(v => typeof v === 'number' && Number.isFinite(v)) || span < 15 || span > 100 || aspect < 0.5 || aspect > 3 || Math.abs(x) > 200 || Math.abs(y) > 200)
    return {...base, url: null, available: false, reason: 'Reset the aerial view to use a valid map scale.'};
  // Projected Web Mercator metres must be corrected to ground metres.
  const correction = 1 / Math.cos(rad(anchor.lat));
  const cx = R * rad(anchor.lng) + x * correction;
  const cy = R * Math.log(Math.tan(Math.PI / 4 + rad(anchor.lat) / 2)) + y * correction;
  const half = span * correction / 2;
  const bbox = [cx - half, cy - half / aspect, cx + half, cy + half / aspect];
  const params = new URLSearchParams({bbox: bbox.map(v => v.toFixed(4)).join(','), bboxSR: '3857', imageSR: '3857', size: `800,${Math.round(800 / aspect)}`, format: 'jpg', f: 'image'});
  return {...base, url: `${TORONTO_AERIAL_SERVICE}/export?${params}`, available: true, bbox,
    reason: 'Imagery coverage and age vary. Confirm the correct driveway and its measurements.'};
}
export async function searchDrivewayAddress(query, {signal} = {}) {
  const text = String(query || '').trim();
  if (text.length < 4 || text.length > 120) throw new Error('Enter a Toronto street number and street name (4–120 characters).');
  const response = await fetch(`/api/driveway-planner-address?q=${encodeURIComponent(text)}`, {signal});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Address search is unavailable. Try again or use a measured layout.');
  return Array.isArray(result.results) ? result.results.filter(r => typeof r.label === 'string' && withinTorontoAerialExtent(r)).slice(0, 8) : [];
}
