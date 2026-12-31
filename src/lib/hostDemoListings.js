import {createParkingTariff} from './parkingPricing.js';

// Display-only examples. These IDs cannot be interpreted as database listing
// IDs, and these illustrative map positions do not identify parking for rent.
export const HOST_DEMO_LISTINGS = Object.freeze([
  Object.freeze({
    id: 'example-driveway-1',
    title: 'Example everyday driveway',
    address: 'Illustrative Toronto location',
    lat: 43.6645,
    lng: -79.393,
    price: 4,
    pricingTariff: createParkingTariff({hourly: 4, daily: 20, weekly: 90, monthly: 280}),
    timeZone: 'America/Toronto',
    img: '/parkshare-driveway-photo-example.webp',
    photos: Object.freeze(['/parkshare-driveway-photo-example.webp', '/driveway-template.png']),
    photoAlt: 'Example driveway photograph used to demonstrate a listing',
    description: 'Show Drivers a clear photo of your driveway and describe the space they can reserve. This example shows how a simple, welcoming listing could look.',
    spaces: 2,
    features: Object.freeze(['Paved driveway', 'Outdoor parking', 'Clear arrival instructions']),
    accessInstructions: 'Example instructions: use the marked parking area, leave the entrance clear and respect the Host’s property.',
  }),
  Object.freeze({
    id: 'example-driveway-2',
    title: 'Example flexible parking space',
    address: 'Illustrative Toronto location',
    lat: 43.6541,
    lng: -79.384,
    price: 5,
    pricingTariff: createParkingTariff({hourly: 5, daily: 24, weekly: 110, monthly: 320}),
    timeZone: 'America/Toronto',
    img: '/driveway-template.png',
    photos: Object.freeze(['/driveway-template.png', '/parkshare-driveway-photo-example.webp']),
    photoAlt: 'Illustrative driveway layout showing the garage, parking area and road',
    description: 'A clear layout helps Drivers understand where to park. Hosts choose which hourly, daily, weekly and monthly options to offer, along with their own availability.',
    spaces: 1,
    features: Object.freeze(['Defined parking area', 'Flexible booking options', 'Host-set availability']),
    accessInstructions: 'Example instructions: check the listing’s parking layout and use only the space shown in your confirmed reservation.',
  }),
]);

export const HOST_DEMO_RATE_LABELS = Object.freeze([
  Object.freeze({unit: 'hourly', label: 'Hourly', suffix: 'hour'}),
  Object.freeze({unit: 'daily', label: 'Daily', suffix: 'day'}),
  Object.freeze({unit: 'weekly', label: 'Weekly', suffix: 'week'}),
  Object.freeze({unit: 'monthly', label: 'Monthly', suffix: 'month'}),
]);
