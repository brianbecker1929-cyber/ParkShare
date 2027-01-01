// Review-only drafts; never live-listing bay indexes. Ground metres: x=east,
// y=north. Angle is clockwise from north (length runs north at 0 degrees).
export const PLANNER_VERSION = 1;
export const MAX_PLANNER_SPOTS = 8;
const EPS = 1e-7, MAX_JSON = 100_000;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const point = value => object(value) && finite(value.x) && finite(value.y) && Math.abs(value.x) <= 1000 && Math.abs(value.y) <= 1000;
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const onSegment = (p, a, b) => Math.abs(cross(a, b, p)) < EPS && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
const edges = polygon => polygon.map((a, index) => [a, polygon[(index + 1) % polygon.length]]);
const area = polygon => polygon.reduce((sum, a, index) => {const b = polygon[(index + 1) % polygon.length];return sum + a.x * b.y - b.x * a.y;}, 0) / 2;
export function pointInPolygon(p, polygon) {
  if (!point(p) || !Array.isArray(polygon) || polygon.length < 3 || polygon.some(v => !point(v))) return false;
  let inside = false;
  for (const [a, b] of edges(polygon)) {
    if (onSegment(p, a, b)) return true;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
const strictlyInside = (p, polygon) => pointInPolygon(p, polygon) && !edges(polygon).some(([a, b]) => onSegment(p, a, b));
const properIntersection = (a, b, c, d) => {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  return (abC > EPS && abD < -EPS || abC < -EPS && abD > EPS) && (cdA > EPS && cdB < -EPS || cdA < -EPS && cdB > EPS);
};
const anyIntersection = (a, b, c, d) => properIntersection(a, b, c, d) || onSegment(a, c, d) || onSegment(b, c, d) || onSegment(c, a, b) || onSegment(d, a, b);
const polygonIsSimple = polygon => {
  const allEdges = edges(polygon);
  for (let i = 0; i < allEdges.length; i++) {
    if (Math.hypot(allEdges[i][0].x - allEdges[i][1].x, allEdges[i][0].y - allEdges[i][1].y) < EPS) return false;
    for (let j = i + 1; j < allEdges.length; j++) {
      if (j === i + 1 || i === 0 && j === allEdges.length - 1) continue;
      if (anyIntersection(...allEdges[i], ...allEdges[j])) return false;
    }
  }
  return Math.abs(area(polygon)) > EPS;
};
const span = polygon => ({width: Math.max(...polygon.map(p => p.x)) - Math.min(...polygon.map(p => p.x)), length: Math.max(...polygon.map(p => p.y)) - Math.min(...polygon.map(p => p.y))});
export function spotCorners(spot) {
  if (!object(spot) || !['x', 'y', 'width', 'length', 'angle'].every(key => finite(spot[key]))) return [];
  const radians = spot.angle * Math.PI / 180, u = {x: Math.cos(radians), y: -Math.sin(radians)}, v = {x: Math.sin(radians), y: Math.cos(radians)};
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({x: spot.x + sx * spot.width / 2 * u.x + sy * spot.length / 2 * v.x, y: spot.y + sx * spot.width / 2 * u.y + sy * spot.length / 2 * v.y}));
}
// Corners alone are insufficient: a rectangle can bridge a concave notch.
const segmentInside = (a, b, polygon) => {
  if (!pointInPolygon(a, polygon) || !pointInPolygon(b, polygon)) return false;
  const dx = b.x - a.x, dy = b.y - a.y, cuts = [0, 1];
  for (const [c, d] of edges(polygon)) {
    const ex = d.x - c.x, ey = d.y - c.y, denominator = dx * ey - dy * ex;
    if (Math.abs(denominator) > EPS) {
      const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / denominator;
      const s = ((c.x - a.x) * dy - (c.y - a.y) * dx) / denominator;
      if (t >= -EPS && t <= 1 + EPS && s >= -EPS && s <= 1 + EPS) cuts.push(Math.max(0, Math.min(1, t)));
    } else {
      const lengthSquared = dx * dx + dy * dy;
      if (lengthSquared > EPS) for (const p of [c, d]) if (onSegment(p, a, b)) cuts.push(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared);
    }
  }
  cuts.sort((x, y) => x - y);
  for (let i = 1; i < cuts.length; i++) {const t = (cuts[i - 1] + cuts[i]) / 2;if (!pointInPolygon({x: a.x + t * dx, y: a.y + t * dy}, polygon)) return false;}
  return true;
};
const contained = (small, large) => small.length >= 3 && edges(small).every(([a, b]) => segmentInside(a, b, large));
const polygonsOverlap = (a, b) => {
  if (edges(a).some(([p, q]) => edges(b).some(([r, s]) => properIntersection(p, q, r, s)))) return true;
  if (a.some(p => strictlyInside(p, b)) || b.some(p => strictlyInside(p, a))) return true;
  // Also catches coincident rectangles. Edge contact alone is not overlap.
  const centerA = {x: a.reduce((s, p) => s + p.x, 0) / a.length, y: a.reduce((s, p) => s + p.y, 0) / a.length};
  return strictlyInside(centerA, b) || edges(a).some(([p, q]) => strictlyInside({x: (p.x + q.x) / 2, y: (p.y + q.y) / 2}, b)) || edges(b).some(([p, q]) => strictlyInside({x: (p.x + q.x) / 2, y: (p.y + q.y) / 2}, a));
};
const cleanPolygon = polygon => Array.isArray(polygon) && polygon.length <= 24 && polygon.every(point) ? polygon.map(p => ({x: p.x, y: p.y})) : null;
const normalize = input => {
  if (!object(input) || input.version !== PLANNER_VERSION || !['illustration', 'toronto', 'manual'].includes(input.source) || typeof input.address !== 'string' || input.address.length > 500 || typeof input.confirmed !== 'boolean' || !Number.isSafeInteger(input.nextSpot) || input.nextSpot < 1 || input.nextSpot > 1_000_000) return null;
  let anchor = null;
  if (input.anchor !== null) {
    if (!object(input.anchor) || !finite(input.anchor.lat) || !finite(input.anchor.lng) || Math.abs(input.anchor.lat) > 90 || Math.abs(input.anchor.lng) > 180) return null;
    anchor = {lat: input.anchor.lat, lng: input.anchor.lng};
  }
  const boundary = cleanPolygon(input.boundary);
  if (!boundary || !Array.isArray(input.exclusions) || input.exclusions.length > 8 || !Array.isArray(input.spots) || input.spots.length > MAX_PLANNER_SPOTS) return null;
  const exclusions = input.exclusions.map(cleanPolygon);
  if (exclusions.some(p => !p)) return null;
  const ids = new Set(), spots = [];
  for (const spot of input.spots) {
    if (!object(spot) || !/^space-[1-9]\d{0,5}$/.test(spot.id) || ids.has(spot.id) || spot.label !== spot.id.slice(6) || Number(spot.label) >= input.nextSpot || !['x', 'y', 'width', 'length', 'angle'].every(key => finite(spot[key])) || Math.abs(spot.x) > 1000 || Math.abs(spot.y) > 1000 || Math.abs(spot.width) > 50 || Math.abs(spot.length) > 50 || Math.abs(spot.angle) > 36000 || typeof spot.forRent !== 'boolean') return null;
    ids.add(spot.id);
    spots.push({id: spot.id, label: spot.label, x: spot.x, y: spot.y, width: spot.width, length: spot.length, angle: ((spot.angle % 360) + 360) % 360, forRent: spot.forRent});
  }
  return {version: PLANNER_VERSION, source: input.source, address: input.address, anchor, boundary, exclusions, spots, nextSpot: input.nextSpot, confirmed: input.confirmed};
};
export function validatePlan(input) {
  const plan = normalize(input), issues = [], spotIssues = {};
  if (!plan) return {valid: false, issues: ['This draft has invalid or incomplete layout data.'], spotIssues};
  const boundaryOK = plan.boundary.length >= 3 && polygonIsSimple(plan.boundary);
  if (!boundaryOK) issues.push('Outline a driveway with at least three points and no crossing edges.');
  else {
    const size = span(plan.boundary), sqm = Math.abs(area(plan.boundary));
    if (size.width > 80 + EPS || size.length > 80 + EPS || sqm < 4 - EPS || sqm > 6400 + EPS) issues.push('The usable driveway must cover 4–6,400 square metres and be no more than 80 metres across.');
  }
  const exclusionsOK = plan.exclusions.every(poly => poly.length >= 3 && polygonIsSimple(poly));
  if (!exclusionsOK) issues.push('Each keep-clear area needs at least three points and no crossing edges.');
  if (!plan.spots.length) issues.push('Add or generate at least one parking space.');
  if (plan.spots.length && !plan.spots.some(spot => spot.forRent)) issues.push('Select at least one space to offer for rent.');
  const addIssue = (spot, message) => {(spotIssues[spot.id] ||= []).push(message);};
  for (const spot of plan.spots) {
    if (spot.width < 1.8 || spot.width > 4 || spot.length < 3.5 || spot.length > 8) addIssue(spot, 'Use a width of 1.8–4 m and a length of 3.5–8 m for this review planner.');
    const corners = spotCorners(spot);
    if (boundaryOK && !contained(corners, plan.boundary)) addIssue(spot, 'Extends beyond the usable driveway.');
    if (exclusionsOK && plan.exclusions.some(poly => polygonsOverlap(corners, poly))) addIssue(spot, 'Overlaps a keep-clear area.');
  }
  for (let i = 0; i < plan.spots.length; i++) for (let j = i + 1; j < plan.spots.length; j++) {
    const a = plan.spots[i], b = plan.spots[j];
    if (polygonsOverlap(spotCorners(a), spotCorners(b))) {addIssue(a, `Overlaps space ${b.label}.`);addIssue(b, `Overlaps space ${a.label}.`);}
  }
  for (const spot of plan.spots) if (spotIssues[spot.id]) issues.push(...spotIssues[spot.id].map(message => `Space ${spot.label}: ${message}`));
  return {valid: issues.length === 0, issues, spotIssues};
}
const centerOf = polygon => {
  if (!polygon.length) return {x: 0, y: 0};
  const divisor = 6 * area(polygon);
  if (Math.abs(divisor) < EPS) return {x: 0, y: 0};
  let x = 0, y = 0;
  for (const [a, b] of edges(polygon)) {const c = a.x * b.y - b.x * a.y;x += (a.x + b.x) * c;y += (a.y + b.y) * c;}
  return {x: x / divisor, y: y / divisor};
};
const nextIdentity = number => ({id: `space-${number}`, label: String(number)});
export function addSpace(input, options = {}) {
  const plan = normalize(input);
  if (!plan) throw new TypeError('Invalid driveway draft.');
  if (plan.spots.length >= MAX_PLANNER_SPOTS || plan.nextSpot >= 1_000_000) return {...plan, confirmed: false};
  const spot = {...nextIdentity(plan.nextSpot), ...centerOf(plan.boundary), width: 2.7, length: 5.5, angle: 0, forRent: true};
  for (const key of ['x', 'y', 'width', 'length', 'angle']) if (finite(options[key]) && Math.abs(options[key]) <= (key === 'angle' ? 36000 : ['width', 'length'].includes(key) ? 50 : 1000)) spot[key] = options[key];
  if (typeof options.forRent === 'boolean') spot.forRent = options.forRent;
  spot.angle = ((spot.angle % 360) + 360) % 360;
  return {...plan, confirmed: false, nextSpot: plan.nextSpot + 1, spots: [...plan.spots, spot]};
}
export function updateSpace(input, id, patch) {
  const plan = normalize(input);
  if (!plan) throw new TypeError('Invalid driveway draft.');
  const allowed = {};
  if (object(patch)) {
    for (const key of ['x', 'y', 'width', 'length', 'angle']) if (finite(patch[key]) && Math.abs(patch[key]) <= (key === 'angle' ? 36000 : ['width', 'length'].includes(key) ? 50 : 1000)) allowed[key] = patch[key];
    if (typeof patch.forRent === 'boolean') allowed.forRent = patch.forRent;
  }
  if (finite(allowed.angle)) allowed.angle = ((allowed.angle % 360) + 360) % 360;
  return {...plan, confirmed: false, spots: plan.spots.map(spot => spot.id === id ? {...spot, ...allowed} : spot)};
}
export function removeSpace(input, id) {
  const plan = normalize(input);
  if (!plan) throw new TypeError('Invalid driveway draft.');
  return {...plan, confirmed: false, spots: plan.spots.filter(spot => spot.id !== id)};
}
export function generateSpaces(input, {width = 2.7, length = 5.5, angle = 0, gap = 0.25} = {}) {
  const plan = normalize(input);
  if (!plan) throw new TypeError('Invalid driveway draft.');
  const result = {...plan, spots: [], confirmed: false};
  if (![width, length, angle, gap].every(finite) || width < 1.8 || width > 4 || length < 3.5 || length > 8 || gap < 0 || gap > 5 || plan.boundary.length < 3 || !polygonIsSimple(plan.boundary) || plan.exclusions.some(poly => poly.length < 3 || !polygonIsSimple(poly))) return result;
  const size = span(plan.boundary);
  if (size.width > 80 + EPS || size.length > 80 + EPS || Math.abs(area(plan.boundary)) < 4 - EPS) return result;
  const radians = angle * Math.PI / 180, u = {x: Math.cos(radians), y: -Math.sin(radians)}, v = {x: Math.sin(radians), y: Math.cos(radians)};
  const projected = plan.boundary.map(p => ({x: p.x * u.x + p.y * u.y, y: p.x * v.x + p.y * v.y}));
  const minU = Math.min(...projected.map(p => p.x)), maxU = Math.max(...projected.map(p => p.x));
  const minV = Math.min(...projected.map(p => p.y)), maxV = Math.max(...projected.map(p => p.y));
  for (let row = maxV - length / 2; row >= minV + length / 2 - EPS; row -= length + gap) {
    for (let column = minU + width / 2; column <= maxU - width / 2 + EPS; column += width + gap) {
      if (result.spots.length >= MAX_PLANNER_SPOTS || result.nextSpot >= 1_000_000) return result;
      const spot = {...nextIdentity(result.nextSpot), x: column * u.x + row * v.x, y: column * u.y + row * v.y, width, length, angle: ((angle % 360) + 360) % 360, forRent: true};
      const corners = spotCorners(spot);
      if (contained(corners, plan.boundary) && !plan.exclusions.some(poly => polygonsOverlap(corners, poly))) {result.spots.push(spot);result.nextSpot++;}
    }
  }
  return result;
}
export function createExamplePlan() {
  const plan = generateSpaces({version: PLANNER_VERSION, source: 'illustration', address: '', anchor: null, boundary: [{x: -3.25, y: -6}, {x: 3.25, y: -6}, {x: 3.25, y: 6}, {x: -3.25, y: 6}], exclusions: [], spots: [], nextSpot: 1, confirmed: false});
  return {...plan, spots: plan.spots.map((spot, i) => ({...spot, forRent: i >= 2}))};
}
export function serializePlan(input) {
  const plan = normalize(input);
  if (!plan) throw new TypeError('This driveway draft cannot be saved.');
  if (plan.confirmed && !validatePlan(plan).valid) plan.confirmed = false;
  const json = JSON.stringify(plan);
  if (json.length > MAX_JSON) throw new RangeError('This driveway draft is too large.');
  return json;
}
export function parsePlan(json) {
  if (typeof json !== 'string' || json.length > MAX_JSON) return null;
  try {const plan = normalize(JSON.parse(json));if (plan?.confirmed && !validatePlan(plan).valid) plan.confirmed = false;return plan;} catch {return null;}
}
