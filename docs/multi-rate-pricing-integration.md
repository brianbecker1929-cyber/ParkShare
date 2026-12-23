# Multi-rate integration: Step 3

The feature branch connects the Host pricing controls to onboarding and editing, publishes the enabled rates, and uses the shared calculator for Driver totals and server-authorized checkout. One continuous reservation is paid upfront. Search labels show the first enabled price with its actual unit; date-dependent search sorting, dashboards and communications remain Step 4 work.

## Money and reservation rules

- Listings store a versioned `pricing_tariff` in integer cents. `price` is a compatibility display amount: the first enabled rate, never an invented hourly offer. Legacy listings backfill as hourly-only.
- Checkout validates the displayed tariff and total, then reserves the exact interval under the existing Driver and listing locks. Its hold stores the server quote before Stripe is called. A price edit racing reservation fails with a reviewable conflict.
- Scheduled dates use the property's verified time zone and an explicit departure date. Monthly bookings cover one calendar month, including a 745-hour autumn month.
- A minute-by-minute schedule check, with cached day rules, rejects overnight gaps and special-date closures. It runs inside hold admission as well as the application checks. Existing spot and capacity locking remains in place.
- Settlement stores immutable accepted pricing and cancellation-policy snapshots. The current quote advances only with a validated extension. Existing booking `total`, `subtotal` and `service_fee` remain the original payment amounts; extension payments stay in their existing ledger.
- Book Now retains its payment-time start. At settlement the frozen tariff is reproduced for that actual interval. An amount mismatch enters the existing integrity-rejection/refund path rather than silently charging or granting different time.
- Extra time is the difference between the old and extended whole-reservation quotes. A zero difference uses a service-only, atomic reservation with a per-Driver request ID; it creates no Stripe payment. Paid extensions retain the existing registered hold, payment verification and refund protections.
- Legacy reservations use their recorded original subtotal and original hours, subtracting already-applied extension hours. Ambiguous or incomplete legacy money requires support review. A Host's current prices never reconstruct an older booking's tariff.
- The existing cancellation terms remain unchanged. The stored policy label is `scheduled-full-refund-1h-v1`. Longer-stay cancellation terms and the corresponding final checkout/communications review remain required before release.

## Database rollout order

The QA Recovery database lacks the Host application schema required by the current application. Apply the following exact files, in order, only after the QA prerequisite approval is received. The first two files are existing main-branch migrations; they add ownership-document storage, staff approval and its service identity access. Their effect includes revoking direct listing inserts.

| Migration | SHA-256 |
| --- | --- |
| 20261122163447_host_listing_applications_staff_approval.sql | e767bac1919924b26d5f7f71c0eb4111e2384d9a1f53adb1a9cb66c7695b7602 |
| 20261122164153_host_application_service_identity_access.sql | 188f6e474de4f70c320bff8aacf1de2c2ad4191a096bf28ad05efbf8e5295cfa |
| 20261223153658_multi_rate_listing_and_booking_snapshots.sql | 5ddc1a4cfc852a8a089cffffe540d223a6ab1b374d21999805d56fd7b0088035 |

Automatic approval review rejected the first hosted QA application because these staff-approval and access-control prerequisites exceeded the pricing-only authorization. **No hosted migration from this release has been applied.** Do not retry by indirect SQL or an alternate tool. Obtain explicit approval for these exact QA prerequisites before continuing.

The pre-migration Recovery QA inventory is 173 bookings, 10 booking extensions and 36 listings. After the automatic rejection, the same counts and original-field digests were verified unchanged. Preservation checks compare the original JSON fields, excluding only the additive pricing/approval columns. The local database rehearsal restores an isolated schema fixture and exercises the actual migration and RPCs with synthetic data.

## Validation

- `node --test test/parking-pricing.test.js test/parking-pricing-preview.test.js test/listing-pricing.test.js`
- `node --test test/database/multi-rate-pricing.test.js`
- `node --test test/qa-cad-checkout-005156.test.js test/extension-price-preview.test.js`
- `npm test`
- `npm run build`
- `VERCEL_ENV=production npm run build`

The database checks cover monthly storage, accepted rates after Host edits, 744/745-hour settlement, stale prices, continuous availability, paid extension deltas and duplicate callbacks, zero-cost extension replay, ownership, conflicts, original-money preservation and snapshot immutability. Provider tests use the real HTTP handlers with simulated Stripe responses. They are not evidence of a completed Stripe test payment.

Local verification: the full regression run passed 1,969 tests and reported 3 individual tests skipped. Native-PostgreSQL suites were also skipped because a disposable `TEST_DATABASE_URL` is not configured; the actual pricing migration was exercised separately in isolated PGlite. The final additional checks passed 12 isolated database cases and 5 asynchronous quote-preview cases; focused payment checks also pass. The production build passes and excludes the standalone preview page. The skipped native-database concurrency suites and real provider/browser QA remain outstanding evidence.

## Remaining QA gate

1. Approve the exact QA prerequisite migrations above, apply them to `ParkShare-QA-Recovery` only, and verify the preservation digests.
2. Configure this branch's QA Preview to use that Recovery database and the appropriate test-only credentials. The current generic QA Preview lacks current schema columns and reports incomplete email/Maps configuration.
3. Add ParkShare **Test mode** to the ChatGPT Stripe connection. The confirmed ChatGPT connection is currently the live account with read-only access.
4. Complete application-driven test-card checkout, webhook settlement, paid/free extension, conflict and refund checks in QA, with Stripe read access for independent verification. No third-party testing is required.

Keep the PR draft until these QA checks and the later search/dashboard/communications work are complete. Publishing requires a separate reviewed release with matching migrations; this change does not authorize a production rollout.

## Rollback

Before the first QA payment, return the QA Preview to its previous deployment if setup fails. The new database columns are additive; retain them and their financial snapshots rather than removing them. Once test payments exist, reconcile their booking and extension ledgers before rolling application code back. Do not delete original bookings or drop accepted pricing snapshots as a rollback shortcut.
