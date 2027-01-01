# Illustrated Host driveway picker — review build

Open `/driveway-planner.html` on this branch's Preview deployment. The review now opens directly into the illustrated driveway the user selected. There is no address lookup, aerial-image requirement, three-tap outline exercise or map-provider dependency in this entry. The garage, gardens and road use the existing `/driveway-template.png` artwork; the original asset is unchanged.

The compact 320px panel keeps stable Spot A/B labels and direct For rent/Private controls. Four initial spaces start Private. Add spot and Edit spots support selection, individual dragging, quarter-metre arrows, 15-degree turns and removal. Detailed controls remain collapsed until requested. Adjust layout accepts the usable driveway width and length; its illustration and overlays automatically refit without moving existing physical spots or changing rental choices.

The artwork's pavement region maps to the measured rectangular driveway using the shared camera projection. Parking geometry retains real dimensions and equal ground scale; decorative garage and garden proportions may stretch for different driveway shapes. This remains a schematic illustration, not a photograph or survey of the Host's property. Hosts must check vehicle fit, safe access and their actual driveway before confirming.

Additions start Private and use unused marked ground. Placement rejects overlaps, keep-clear conflicts and positions outside the usable area. The model remains limited to eight spaces. Stable IDs and letter labels survive removal and addition. Resizing never silently shrinks spaces or expands the driveway to force a fit; invalid geometry requires correction before saving. Cancelled drags restore the selected spot, and finishing a drag does not swallow the next rental-choice tap.

Illustrated review drafts use `parkshare:illustrated-driveway-review:v1`. They do not overwrite or automatically convert the earlier aerial, simple-picker or advanced draft keys. Reopening rechecks the layout and clears confirmation. No draft is submitted to a Host application, live listing, public map, booking or payment service.

The previous aerial components and tests remain isolated for possible future work, but are not imported by the active review entry. This entry remains noindex and excluded when `VERCEL_ENV=production`. The production Host listing flow, existing inventory, accounts, Stripe connections and booking history are unchanged. Authenticated listing integration follows design review.

Future integration must preserve permanent live spot identities, booked spaces and the intended public geometry projection; existing live layouts must not be converted automatically.
