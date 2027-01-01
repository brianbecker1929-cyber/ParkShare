import React from 'react';
import {worldToScreen} from '../lib/drivewayCamera.js';

// The artwork is a schematic backdrop, not a photograph of the Host's home.
// Its pavement bounds are 23–76% across and 16–82% down. Map those four
// corners to the measured driveway using the same projection as the spots.
export default function DrivewayIllustration({boundary, camera, viewport}) {
  if (!Array.isArray(boundary) || boundary.length !== 4 || !viewport || typeof viewport !== 'object') return null;
  const points = boundary.map(point => worldToScreen(point, camera, viewport));
  if (points.some(point => !point)) return null;
  const [frontLeft, frontRight, backRight, backLeft] = points;
  const edge = {x: frontRight.x - frontLeft.x, y: frontRight.y - frontLeft.y};
  const depth = {x: backLeft.x - frontLeft.x, y: backLeft.y - frontLeft.y};
  const width = Math.hypot(edge.x, edge.y), length = Math.hypot(depth.x, depth.y);
  const tolerance = Math.max(width, length, 1) * 1e-6;
  if (width < 1e-6 || length < 1e-6
    || Math.hypot(backRight.x - frontRight.x - depth.x, backRight.y - frontRight.y - depth.y) > tolerance
    || Math.abs(edge.x * depth.x + edge.y * depth.y) > width * length * 1e-6
    || edge.x * depth.y - edge.y * depth.x >= 0) return null;

  const x = {x: edge.x / 0.53, y: edge.y / 0.53};
  const y = {x: -depth.x / 0.66, y: -depth.y / 0.66};
  const origin = {x: frontLeft.x - x.x * 0.23 - y.x * 0.82,
    y: frontLeft.y - x.y * 0.23 - y.y * 0.82};
  const transform = `matrix(${x.x} ${x.y} ${y.x} ${y.y} ${origin.x} ${origin.y})`;
  return <g className="dp-driveway-illustration" aria-hidden="true" pointerEvents="none">
    <image href="/driveway-template.png" x="0" y="0" width="1" height="1"
      preserveAspectRatio="none" transform={transform}/>
  </g>;
}
