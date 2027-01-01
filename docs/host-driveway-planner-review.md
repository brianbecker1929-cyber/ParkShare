# Simple Host driveway picker — review build

Open `/driveway-planner.html` on this branch's Preview deployment. It is a separate, noindex Vite entry excluded when `VERCEL_ENV=production`. It does not import the main App, Supabase, Stripe or Google Maps.

The design follows the current Host Spots step: one 320px aerial panel, Spot A/B labels, direct taps for For rent/Private, a single count and Save layout. One collapsed Adjust layout section handles whole-grid positioning, rotation and optional driveway measurements. There are no visible polygon tools, exclusion editors, coordinate fields, separate sidebar or detailed summary.

For a real Toronto address, two taps mark opposite driveway corners and generate up to eight suggested spaces. All new suggestions start private until selected by the Host. The editor uses the existing driveway artwork for its clearly labelled sample and imagery fallback. Aerial data is not real-time or survey proof; Host confirmation of vehicle fit and safe access remains necessary.

Simple drafts use the separate `parkshare:driveway-picker-review:v1` browser key. Earlier advanced drafts are preserved. Nothing is submitted to a Host application, live listing, public map, booking or payment service. Authenticated listing integration follows design review.

## Sources and scale

- [Toronto Web Map Services](https://open.toronto.ca/dataset/web-map-services/): `https://gis.toronto.ca/arcgis/rest/services/basemap/cot_ortho/MapServer`.
- [Toronto One Address Repository](https://open.toronto.ca/dataset/address-points-municipal-toronto-one-address-repository/): fixed CKAN resource `0b3756af-9caf-4f0f-ac28-9c6617adede4`, through a bounded preview-only endpoint that returns404 in Production.
- Both datasets use the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Attribution stays visible; City endorsement is not implied.

The wide aerial export uses the same aspect ratio as the 320px map. Web Mercator scale is corrected by latitude and both axes use equal ground metres per pixel. Images are not stretched from square imagery. Ground-metre geometry, overlap checks, IDs and storage validation remain in the shared geometry model.

Current public discovery omits private bay coordinates. Future integration must explicitly preserve permanent live spot identities, booked spaces and the intended public geometry projection; existing layouts must not be converted automatically.
