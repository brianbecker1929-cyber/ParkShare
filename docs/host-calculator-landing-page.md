# Host earnings calculator and mailer QR

Public destination: https://www.myparkshare.ca/host-calculator

The landing page opens directly to an interactive estimate without requiring an account. Its Host CTA uses the existing Host signup, Driver account handoff and listing creation flow. The Host overview shares the estimator so the figures remain consistent.

The controls are hourly price per spot, available days per week, expected booked hours per day and a dropdown for 1–10 parking spots, initially set to one. Monthly income per spot is rounded from price × days × booked hours × 4.33 weeks; the displayed monthly total is that amount × the selected number of spots, and annual income is the monthly total × 12. The same pricing and booking estimates apply to each spot. Figures are before fees, processing charges and taxes, and bookings and earnings are not guaranteed. The initial example is $12/hour, five days/week and three booked hours/day: $779/month and $9,348/year for one spot, or $1,558/month and $18,696/year for two.

## Mailer artwork

- `ParkShare_Host_Calculator_QR.svg`: scalable vector, navy on white, including a four-module quiet zone.
- `ParkShare_Host_Calculator_QR.png`: 1640 × 1640 pixels, navy on white, including the same quiet zone.
- Encoded URL: the exact public destination above, with no third-party QR redirect or expiring subscription.
- Suggested printed size: at least 1.25 × 1.25 inches including the white quiet zone. Keep text and artwork outside that white border. Test the final printed proof with phones before a print run.
- Suggested caption: **What could your driveway earn?** / **Scan to try the Host earnings calculator.**

The QR decoder checks the PNG at 1640, 375, 250 and 180 pixels. Website validation covers the calculation, interactive controls, accessible labels, public route metadata and Host signup continuation. The existing official flyer has not been edited by this change.

Validation: automated checks cover per-spot rounding, multiple-space totals, the accessible dropdown and its interaction with every slider, zero booked hours, and Host signup continuation. The release also requires the repository's regression and deployment checks.
