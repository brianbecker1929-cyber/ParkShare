# Host-assisted driveway planner — review build

Open `/driveway-planner.html` on this branch's Preview deployment. This separate Vite entry is excluded when `VERCEL_ENV=production` and has `noindex, nofollow` metadata. It does not import the main App, Supabase, Stripe or Google Maps.

The review workspace supports a Toronto address/aerial preview, Host-drawn boundary and keep-clear polygons, dimensioned suggestions, adjustable spaces and rentable/private selection. It includes an explicitly illustrated sample and a manual measured layout. Suggestions require Host measurement and independent-access confirmation; they do not determine legal capacity, survey accuracy or live vacancy.

Drafts are explicitly saved in the current browser only. They do not create/update Host applications, listings, public inventory, bookings, Stripe connections or payments. The UI must state this at the top and in its review summary. Existing listing/booking identities are untouched.

## Sources

- [Toronto Web Map Services](https://open.toronto.ca/dataset/web-map-services/): `https://gis.toronto.ca/arcgis/rest/services/basemap/cot_ortho/MapServer`.
- [Toronto One Address Repository](https://open.toronto.ca/dataset/address-points-municipal-toronto-one-address-repository/): CKAN resource `0b3756af-9caf-4f0f-ac28-9c6617adede4`, through a preview-only, fixed-upstream bounded API endpoint. No Google-derived coordinates or public Nominatim dependency.
- Both datasets use the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Display required attribution. The City does not endorse MyParkShare.
- The aerial service's rectangular extent only rejects clearly out-of-area requests; it does not prove usable imagery. Image errors, blank views, obstructions and Host-selected manual mode have an explicit measured-layout fallback. Never represent generic driveway artwork as the searched address.
- The current imagery service may change vintages. Do not label it live, survey accurate or universally leaf-off.

Geometry uses local ground metres, X east/Y north, with clockwise angles from north. Image exports correct Web Mercator scale by latitude. Polygon containment/intersection checks include concave boundaries, keep-clear regions and private spaces. IDs remain stable during edits/removals; regeneration is explicit.

## Integration after review

After design approval, integrate the reusable component into authenticated Host creation/editing with a versioned server-validated geometry model. Preserve permanent physical space identity and protect already-booked spaces. Explicitly decide the public geometry projection: current public discovery intentionally omits private bay coordinates. Do not automatically convert/publish old layouts.

Review phone/desktop interaction, stale address results, imagery failure, malformed drafts, save/reopen, concave/rotated geometry, exclusions and zero rentable spaces. Geometry tests use no live services.
