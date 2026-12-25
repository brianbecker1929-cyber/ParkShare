import React from 'react';
import { createRoot } from 'react-dom/client';
import ParkingPricingPreview from './components/ParkingPricingPreview.jsx';
import './parkingPricingPreview.css';

createRoot(document.getElementById('root')).render(<React.StrictMode><ParkingPricingPreview /></React.StrictMode>);
