# Simple Host driveway picker — review build

Open `/driveway-planner.html` on this branch's Preview deployment. It is a separate, noindex Vite entry excluded when `VERCEL_ENV=production`. It does not import the main App, Supabase, Stripe or Google Maps.

The design follows the current Host Spots step: one 320px aerial panel, stable Spot A/B labels, direct taps for For rent/Private, a single count and Save layout. Add spot and Edit spots provide individual selection, dragging, quarter-metre arrows, 15-degree turns and removal. These editing controls remain collapsed until requested; whole-layout and driveway measurements remain under Adjust layout.

For a real Toronto address, three taps identify the full driveway's two corners at the road and a point on its garage-end edge. The photo and grid automatically centre, zoom and rotate, with the garage at the top and road at the bottom. Real aerials fit up to 88% of the canvas width and 82% of its height with uniform scale; the illustrated sample keeps its original template frame. This is Host-assisted identification followed by automatic framing, not automatic driveway recognition from an address.

New suggestions and manually added spaces start Private. Add spot only uses available marked ground; it does not expand the driveway, shrink spaces or move other spots. Individual edits reject overlaps, keep-clear conflicts and out-of-bound placements. Stable IDs and letter labels survive removal, addition and editing. Correct driveway area or changed measurements retain existing spaces and rental choices, while invalid layouts require correction before saving. The review model remains limited to eight spaces. Host confirmation of vehicle fit and safe access remains necessary.

Clean layout is an optional, labelled SVG drawing of the exact marked driveway, using the same camera and geometry as the aerial overlay. It contains no photographed vehicles. It does not retouch the aerial image or infer the surface hidden beneath cars, trees or other obstructions. Aerial photo restores the original image. No image is submitted to an AI service.

Device-only v2 drafts save the plan, camera bearing and optional clean/aerial display preference. Older v2 drafts without a display preference and simple v1 drafts remain readable; earlier advanced drafts are preserved. Nothing is submitted to a Host application, live listing, public map, booking or payment service. Authenticated listing integration follows design review.

## Sources and scale

- [Toronto Web Map Services](https://open.toronto.ca/dataset/web-map-services/): `https://gis.toronto.ca/arcgis/rest/services/basemap/cot_ortho/MapServer`.
- [Toronto One Address Repository](https://open.toronto.ca/dataset/address-points-municipal-toronto-one-address-repository/): fixed CKAN resource `0b3756af-9caf-4f0f-ac28-9c6617adede4`, through a bounded preview-only endpoint that returns 404 in Production.
- Both datasets use the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Attribution stays visible; City endorsement is not implied.

A padded north-up square image export covers the rotated viewport. The image rotates by the negative camera bearing and overlays use the same projection. The inverse projection handles taps, dragging and directional controls. Web Mercator scale is corrected by latitude. View changes do not alter physical geometry, rental choices or IDs. Empty taps retain responsive fitting; cancelled pans restore the initial view and cancelled individual drags restore the selected spot. Fit driveway restores framing after a deliberate pan or zoom.

Current public discovery omits private bay coordinates. Future integration must explicitly preserve permanent live spot identities, booked spaces and the intended public geometry projection; existing layouts must not be converted automatically.
