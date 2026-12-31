# Multi-rate parking: pricing foundation

This implements the pricing foundation and Host/Driver preview for optional
hourly, daily, weekly and monthly Host prices. Step 3 now integrates these
rules into listing storage, real Host/Driver forms, checkout and extensions
on the feature branch. See [the integration and QA gate](multi-rate-pricing-integration.md)
for matching migrations, preservation rules and outstanding hosted testing.
The standalone preview below remains independent of backend writes.

## Interactive preview

Open `/pricing-preview.html` in a development or Vercel Preview build. The
standalone entry has its own stylesheet and does not load the marketplace's
authentication, database or payment clients. It is excluded from builds with
`VERCEL_ENV=production`, marked noindex and omitted from the public sitemap.

The Host controls enable individual rates and validate CAD prices. The Driver
panel immediately shows the lowest total for selected dates, with explicit
minimum-stay guidance, 15-minute time fields, quick duration choices and a
sample booking review. All dates use the sample driveway's Toronto time zone.

The page labels its prices and driveway as examples. Editing it makes no API
calls or persistent changes. The review dialog cannot create a reservation or
take a payment. The first release still concerns continuous parking; commuter
passes and recurring renewal remain future work.

For a manual review:

1. With the initial eight-hour stay, confirm the $15 daily cap and $17.25 total.
2. Change the daily price to $12 and confirm the total changes to $13.80.
3. Disable daily pricing and confirm eight hours at $3 totals $27.60.
4. Reset the example. Choose one week and confirm $86.25 including the fee.
5. Disable hourly, daily and weekly pricing. Confirm a shorter stay is blocked,
   then use the minimum-stay action to see the exact calendar-month dates.
6. Open and close the sample booking review with both keyboard and pointer.
7. Check the page on a narrow phone screen; use the section links to move
   between Host controls and Driver pricing.

## Contract

`src/lib/parkingPricing.js` exports:

- `createParkingTariff({hourly, daily, weekly, monthly})`: validate CAD dollar
  inputs and produce a versioned, immutable snapshot in integer cents. Omitted
  or null prices are disabled. At least one price must be enabled. The minimum
  rate is $1.00, consistent with the existing hourly minimum; this does not
  introduce an upper price ceiling or change the existing new-listing limit.
- `parkingCalendarMonthEnd(startsAt, timeZone)`: same local clock time next
  month, clamped to the last day when necessary. Reuses the existing local-time
  resolver to reject nonexistent or ambiguous target times.
- `parkingStayLimits({tariff, startsAt, timeZone})`: explicit minimum and
  maximum departure instants for date controls.
- `quoteParking({tariff, startsAt, endsAt, timeZone})`: cheapest eligible price
  breakdown, parking subtotal, 15% service fee and total, all in integer cents.
- `quoteParkingExtension({previousQuote, endsAt})`: new whole-reservation quote
  and the difference owed, using the accepted tariff. A zero-cost extension is
  identified without initiating any payment or reservation.

Input timestamps must be Dates or valid ISO strings with explicit offsets.
The driveway's verified time zone is mandatory. Seconds and milliseconds can
be retained for future Book Now integration; the elapsed duration must still
use 15-minute increments.

Each longer price is a cap: 24 elapsed hours, 168 elapsed hours, or one local
calendar month. A cap may cover an unfinished final unit, but access always
ends at the Driver's chosen departure. The shortest enabled rate determines
the minimum whole-reservation length: one hour, 24 hours, 168 hours or one
calendar month. A monthly discount cannot bypass a monthly-only minimum.

The supported maximum is the later of the existing 744-hour bound and one
valid calendar month when monthly pricing is enabled. This admits a 745-hour
autumn month without enabling unrestricted multi-month stays. A calendar
boundary that cannot be resolved is never silently shifted; other enabled
rate types can still quote a valid shorter stay.

## Calculation and rounding

The quote compares all reachable combinations on a bounded 15-minute grid.
It charges the cheapest combination rather than selecting the longest unit
first. Calendar-month length is evaluated at the relevant package start.
When exact costs tie, it favors less unused cap time, then fewer units.

Costs are compared using BigInt quarter-cent numerators so an hourly amount
is rounded once, rather than rounding each quarter-hour. The resulting
subtotal is rounded half-up to cents. The existing 15% fee is then rounded
once on that subtotal. BigInt is internal; the returned quote is JSON-safe.

Extensions compare cumulative amounts, including cumulative fee rounding.
For example, extending a $1/hour stay from 1.5 to 1.75 hours changes the
subtotal from 150 to 175 cents and the fee from 23 to 26 cents: 28 cents is
owed, not 29. An extension inside an already-paid daily cap can owe zero.

## Integration requirements for later stages

The server must load or reproduce the accepted tariff from trusted storage.
This module is a calculator, not proof of payment or a source of authority.
The next stages must:

1. Connect the reusable Host pricing controls to listing storage and the real
   onboarding/editing screens, preserving legacy hourly listings. Remove
   hourly-only assumptions from search, map labels and booking date controls.
2. Check continuous Host availability, date exceptions and selected-spot
   capacity separately, then reserve the exact interval atomically.
3. Persist the server-authorized quote and tariff with registered checkout.
   Recheck stale quotes, settled payments, retries and webhook identity.
4. Handle zero-cost extensions through an idempotent reservation operation;
   they must not bypass authorization or capacity checks.
5. Keep legacy booking money intact and define its explicit extension path.
6. Update dashboards and emails to show date ranges and the accepted breakdown.
7. Resolve longer-stay cancellation terms before release. This foundation
   does not alter the existing cancellation or refund policy.

Weekday commuter passes, recurring billing and multiple full calendar months
remain separate future work.

## Validation

Run `node --test test/parking-pricing.test.js test/parking-pricing-preview.test.js`.
The cases cover
the agreed example totals, an independent exhaustive package-price oracle,
existing hourly results, fractional-cent rounding, monthly-only minimums,
month-end and leap-year dates, multiple time zones and clock changes, invalid
snapshots, immutable quotes, mixed calendar stays, extension deltas, accessible
Host controls, immediate Driver totals, invalid-state clearing, exact review
dates and focus restoration. UI interactions also assert that no backend or
local-storage writes occur.

Run `npm test` and `npm run build` for repository regression and build checks.
Check a separate `VERCEL_ENV=production` build to confirm the preview HTML and
entry assets are excluded.
Database, Stripe test-mode, concurrency and end-to-end availability checks
are required when the new calculator is integrated into those flows.
