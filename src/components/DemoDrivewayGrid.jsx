import React from 'react';

// Display-only sample positions, never listing spot IDs or bookable inventory.
// The boxes leave clearance inside the artwork's paved area (250–814, 242–1164).
const POSITIONS = Object.freeze([
  Object.freeze({label: 'A', x: 285, y: 270}),
  Object.freeze({label: 'B', x: 548, y: 270}),
  Object.freeze({label: 'C', x: 285, y: 716}),
  Object.freeze({label: 'D', x: 548, y: 716}),
]);

export default function DemoDrivewayGrid({rentableCount = 1, className = ''}) {
  const offered = Number.isSafeInteger(rentableCount) ? Math.max(0, Math.min(2, rentableCount)) : 0;
  const spots = POSITIONS.map((spot, index) => ({...spot, forRent: index === 2 && offered >= 1 || index === 3 && offered >= 2}));
  const summary = spots.map(spot => `Spot ${spot.label}: ${spot.forRent ? 'for rent in this example' : 'private'}`).join('. ');
  return <svg className={`ps-demo-driveway-grid ${className}`.trim()} viewBox="0 0 1065 1477"
    preserveAspectRatio="xMidYMid meet" role="img"
    aria-label={`Sample driveway grid with four parking spots. ${summary}. Example only, unavailable to book.`}>
    <g aria-hidden="true">
      <image href="/driveway-template.png" x="0" y="0" width="1065" height="1477"/>
      {spots.map(spot => <g key={spot.label} className={`ps-demo-grid-spot ${spot.forRent ? 'is-rentable' : 'is-private'}`} data-example-spot={spot.label}>
        <rect x={spot.x} y={spot.y} width="232" height="422" rx="3"
          fill={spot.forRent ? '#FFC107' : '#BBC1C4'} fillOpacity={spot.forRent ? '.83' : '.9'}
          stroke={spot.forRent ? '#0E1B2E' : '#737D80'} strokeWidth="9"/>
        <text x={spot.x + 116} y={spot.y + 64} fill="#0E1B2E" textAnchor="middle"
          fontFamily="Poppins, Arial, sans-serif" fontWeight="800" fontSize="54">Spot {spot.label}</text>
        {spot.forRent ? <image href="/car-icon.png" x={spot.x + 66} y={spot.y + 152} width="100" height="100"/> :
          <text x={spot.x + 116} y={spot.y + 237} fill="#566268" textAnchor="middle"
            fontFamily="Arial, sans-serif" fontWeight="700" fontSize="94">×</text>}
        <text x={spot.x + 116} y={spot.y + 385} fill="#0E1B2E" textAnchor="middle"
          fontFamily="Poppins, Arial, sans-serif" fontWeight="800" fontSize="35">{spot.forRent ? 'FOR RENT' : 'PRIVATE'}</text>
      </g>)}
    </g>
  </svg>;
}
