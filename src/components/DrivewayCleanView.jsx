import React, {useId} from 'react';
import {worldToScreen} from '../lib/drivewayCamera.js';

// A drawing of the Host's marked area, never a retouched aerial photograph.
// The same projection as the spot overlays keeps its footprint and scale exact.
export default function DrivewayCleanView({boundary = [], camera, viewport}) {
  const textureId = `dp-clean-paving-${useId().replace(/:/g, '')}`;
  const points = boundary.map(point => worldToScreen(point, camera, viewport));
  if (points.length < 3 || points.some(point => !point)) {
    return <g className="dp-clean-drawing" aria-hidden="true" pointerEvents="none"/>;
  }
  const centre = {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
  const edgeLabel = (a, b, text) => {
    const midpoint = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
    const dx = midpoint.x - centre.x, dy = midpoint.y - centre.y;
    const distance = Math.hypot(dx, dy);
    if (!distance) return null;
    return <text key={text} x={midpoint.x + dx / distance * 14}
      y={midpoint.y + dy / distance * 14 + 3} textAnchor="middle"
      fontSize="10" fontWeight="600" fill="#68717a">{text}</text>;
  };
  return <g className="dp-clean-drawing" aria-hidden="true" pointerEvents="none">
    <defs>
      <pattern id={textureId} width="24" height="16" patternUnits="userSpaceOnUse">
        <rect width="24" height="16" fill="#e3e3dc"/>
        <path d="M0 0H24M0 8H24M12 0V8M0 8V16M24 8V16" fill="none" stroke="#d4d5ce" strokeWidth="0.6"/>
      </pattern>
    </defs>
    <polygon className="dp-clean-pavement" points={points.map(point => `${point.x},${point.y}`).join(' ')}
      fill={`url(#${textureId})`} stroke="#a5aba9" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    {points.length === 4 ? <>
      {edgeLabel(points[0], points[1], 'Road side')}
      {edgeLabel(points[2], points[3], 'Garage side')}
    </> : null}
  </g>;
}
