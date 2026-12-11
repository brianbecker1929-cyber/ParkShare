# Host earnings calculator and mailer QR

Public destination: https://www.myparkshare.ca/host-calculator

The landing page opens directly to an interactive estimate without requiring an account. Its Host CTA uses the existing Host signup, Driver account handoff and listing creation flow. The Host overview shares the estimator so the figures remain consistent.

The three controls are hourly price, available days per week and expected booked hours per day. Monthly parking income is rounded from price × days × booked hours × 4.33 weeks; annual income is that monthly figure × 12. The page explains that this is one space, before fees, processing charges and taxes, and that bookings and earnings are not guaranteed. The initial example is $12/hour, five days/week and three booked hours/day: $779/month and $9,348/year.

## Mailer artwork

- `ParkShare_Host_Calculator_QR.svg`: scalable vector, navy on white, including a four-module quiet zone.
- `ParkShare_Host_Calculator_QR.png`: 1640 × 1640 pixels, navy on white, including the same quiet zone.
- Encoded URL: the exact public destination above, with no third-party QR redirect or expiring subscription.
- Suggested printed size: at least 1.25 × 1.25 inches including the white quiet zone. Keep text and artwork outside that white border. Test the final printed proof with phones before a print run.
- Suggested caption: **What could your driveway earn?** / **Scan to try the Host earnings calculator.**

The QR decoder checks the PNG at 1640, 375, 250 and 180 pixels. Website validation covers the calculation, interactive controls, accessible labels, public route metadata and Host signup continuation. The existing official flyer has not been edited by this change.

Local validation: production build passed; 1,910 regression tests passed, with three skipped database-dependent tests.
