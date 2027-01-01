// Local ground metres: X east, Y north. Bearings rotate clockwise from north.
// Only the camera rotates; persisted driveway/spot coordinates stay unchanged.
export const DRIVEWAY_TEMPLATE_ASPECT = 1065 / 1477;
const EPS = 1e-8;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const validPoint = point => point && finite(point.x) && finite(point.y)
  && Math.abs(point.x) <= 1000 && Math.abs(point.y) <= 1000;
const normalizedAngle = angle => ((angle % 360) + 360) % 360;
const dot = (a, b) => a.x * b.x + a.y * b.y;
const axes = bearing => {
  const a = bearing * Math.PI / 180;
  return {right: {x: Math.cos(a), y: -Math.sin(a)}, up: {x: Math.sin(a), y: Math.cos(a)}};
};
const viewportOK = ({width, height}) => finite(width) && finite(height)
  && width >= 100 && width <= 4000 && height >= 100 && height <= 4000;
const cameraOK = camera => camera && validPoint(camera) && finite(camera.span)
  && camera.span > EPS && camera.span <= 10_000 && finite(camera.bearing);

// The two road-edge corners establish width. The garage point establishes the
// perpendicular depth and which end faces the garage; it may be anywhere along
// the rear edge. Reversing the first two taps does not reverse the driveway.
export function drivewayFromAnchors(left, right, garage) {
  if (![left, right, garage].every(validPoint)) return null;
  const edge = {x: right.x - left.x, y: right.y - left.y};
  const width = Math.hypot(edge.x, edge.y);
  if (width < 2.7 - EPS || width > 25 + EPS) return null;
  const midpoint = {x: (left.x + right.x) / 2, y: (left.y + right.y) / 2};
  const relative = {x: garage.x - midpoint.x, y: garage.y - midpoint.y};
  const tangent = {x: edge.x / width, y: edge.y / width};
  let up = {x: -tangent.y, y: tangent.x};
  const signedDepth = dot(relative, up);
  if (signedDepth < 0) up = {x: -up.x, y: -up.y};
  const length = Math.abs(signedDepth);
  // A misplaced garage tap far beyond either side is not a reliable frame.
  if (length < 5.5 - EPS || length > 40 + EPS || Math.abs(dot(relative, tangent)) > width / 2 + 1) return null;
  const east = {x: up.y, y: -up.x};
  const frontLeft = {x: midpoint.x - east.x * width / 2, y: midpoint.y - east.y * width / 2};
  const frontRight = {x: midpoint.x + east.x * width / 2, y: midpoint.y + east.y * width / 2};
  const backRight = {x: frontRight.x + up.x * length, y: frontRight.y + up.y * length};
  const backLeft = {x: frontLeft.x + up.x * length, y: frontLeft.y + up.y * length};
  const boundary = [frontLeft, frontRight, backRight, backLeft];
  if (!boundary.every(validPoint)) return null;
  return {boundary, width, length, angle: normalizedAngle(Math.atan2(up.x, up.y) * 180 / Math.PI),
    centre: {x: midpoint.x + up.x * length / 2, y: midpoint.y + up.y * length / 2}};
}

// Preserve the illustration's pavement framing by default. Real aerials may use
// the larger driveway frame; both modes preserve dimensions with uniform scale.
export function fitDrivewayCamera(boundary, {width, height = 320, angle = 0, framing = 'template'} = {}) {
  if (!viewportOK({width, height}) || !finite(angle) || !Array.isArray(boundary)
    || boundary.length < 3 || boundary.length > 24 || !boundary.every(validPoint)
    || !['template', 'driveway'].includes(framing)) return null;
  const worldWidth = Math.max(...boundary.map(p => p.x)) - Math.min(...boundary.map(p => p.x));
  const worldHeight = Math.max(...boundary.map(p => p.y)) - Math.min(...boundary.map(p => p.y));
  const signedArea = boundary.reduce((sum, p, i) => {
    const next = boundary[(i + 1) % boundary.length];
    return sum + p.x * next.y - next.x * p.y;
  }, 0) / 2;
  if (worldWidth > 80 + EPS || worldHeight > 80 + EPS || Math.abs(signedArea) < 4 - EPS) return null;
  const bearing = normalizedAngle(angle), {right, up} = axes(bearing);
  const projected = boundary.map(p => ({x: dot(p, right), y: dot(p, up)}));
  const minX = Math.min(...projected.map(p => p.x)), maxX = Math.max(...projected.map(p => p.x));
  const minY = Math.min(...projected.map(p => p.y)), maxY = Math.max(...projected.map(p => p.y));
  const drivewayWidth = maxX - minX, drivewayLength = maxY - minY;
  if (drivewayWidth < 2.7 - EPS || drivewayLength < 5.5 - EPS) return null;
  const artHeight = Math.min(height, width / DRIVEWAY_TEMPLATE_ASPECT), artWidth = artHeight * DRIVEWAY_TEMPLATE_ASPECT;
  const targetWidth = framing === 'driveway' ? width * 0.88 : artWidth * 0.53 * 0.95;
  const targetHeight = framing === 'driveway' ? height * 0.82 : artHeight * 0.66 * 0.95;
  const pixelsPerMetre = Math.min(targetWidth / drivewayWidth, targetHeight / drivewayLength);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  // Template pavement: left23%, right24%, top16%, bottom18%.
  // Aerials centre the actual driveway; the illustration retains its offset.
  const cameraX = cx + (framing === 'template' ? artWidth * 0.005 / pixelsPerMetre : 0);
  const cameraY = cy - (framing === 'template' ? artHeight * 0.01 / pixelsPerMetre : 0);
  const camera = {x: cameraX * right.x + cameraY * up.x, y: cameraX * right.y + cameraY * up.y,
    span: width / pixelsPerMetre, bearing};
  return cameraOK(camera) ? camera : null;
}

export function worldToScreen(point, camera, {width, height = 320} = {}) {
  if (!validPoint(point) || !cameraOK(camera) || !viewportOK({width, height})) return null;
  const {right, up} = axes(camera.bearing), relative = {x: point.x - camera.x, y: point.y - camera.y};
  const pixelsPerMetre = width / camera.span;
  return {x: width / 2 + dot(relative, right) * pixelsPerMetre,
    y: height / 2 - dot(relative, up) * pixelsPerMetre};
}

export function screenToWorld(point, camera, {width, height = 320} = {}) {
  if (!point || !finite(point.x) || !finite(point.y) || !cameraOK(camera) || !viewportOK({width, height})) return null;
  const {right, up} = axes(camera.bearing), metresPerPixel = camera.span / width;
  const east = (point.x - width / 2) * metresPerPixel, north = (height / 2 - point.y) * metresPerPixel;
  const world = {x: camera.x + east * right.x + north * up.x, y: camera.y + east * right.y + north * up.y};
  return validPoint(world) ? world : null;
}

// A north-up square source image must cover the rotated viewport, not only the
// unrotated camera span. This avoids blank corners when the photo is rotated.
// Feed {x,y,span,aspect} directly to the licensed aerial export utility.
export function boundsForCameraImage(camera, {width, height = 320} = {}) {
  if (!cameraOK(camera) || !viewportOK({width, height})) return null;
  const corners = [{x:0,y:0},{x:width,y:0},{x:width,y:height},{x:0,y:height}]
    .map(point => screenToWorld(point, camera, {width, height}));
  if (corners.some(point => !point)) return null;
  const half = Math.max(...corners.flatMap(point => [Math.abs(point.x - camera.x), Math.abs(point.y - camera.y)])) * 1.02;
  const span = half * 2;
  return {x:camera.x, y:camera.y, span, aspect:1,
    bounds:{west:camera.x-half, east:camera.x+half, south:camera.y-half, north:camera.y+half}};
}
