# Multi-rate integration: Steps 3 and 4

The feature branch connects the Host pricing controls to onboarding and editing, publishes the enabled rates, and uses the shared calculator for Driver totals and server-authorized checkout. One continuous reservation is paid upfront. Search compares complete totals for selected arrival/departure dates, including the service fee. Driver and Host dashboards and confirmations show saved pricing snapshots; current Host rates never rewrite a paid booking.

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

The QA Recovery database lacks the Host application schema required by the current application. Brian approved the following exact files on December 23, 2026. All three were applied, in order, to ParkShare-QA-Recovery only. The first two files are existing main-branch migrations; they add ownership-document storage, staff approval and its service identity access. Their effect includes revoking direct listing inserts.

| Migration | SHA-256 |
| --- | --- |
| 20261122163447_host_listing_applications_staff_approval.sql | e767bac1919924b26d5f7f71c0eb4111e2384d9a1f53adb1a9cb66c7695b7602 |
| 20261122164153_host_application_service_identity_access.sql | 188f6e474de4f70c320bff8aacf1de2c2ad4191a096bf28ad05efbf8e5295cfa |
| 20261223153658_multi_rate_listing_and_booking_snapshots.sql | 5ddc1a4cfc852a8a089cffffe540d223a6ab1b374d21999805d56fd7b0088035 |

The initial automatic approval block was resolved by Brian's explicit approval. Hosted migration history records:

| File purpose | QA database version |
| --- | --- |
| Host documents and staff approval | 20261223161357 |
| Host application service identity access | 20261223161405 |
| Multi-rate listing and booking snapshots | 20261223161504 |

The pre-migration Recovery QA inventory is 173 bookings, 10 booking extensions and 36 listings. After application, the same counts and original-field digests were verified unchanged. All 36 listing tariffs were backfilled as hourly-only; no legacy booking was repriced. The document bucket is private, and browser roles cannot approve applications or execute priced-hold/free-extension operations. Post-migration issue checks show no new warnings. Preservation checks compare the original JSON fields, excluding only the additive pricing/approval columns. The local database rehearsal restores an isolated schema fixture and exercises the actual migration and RPCs with synthetic data.

## Validation

- `node --test test/parking-pricing.test.js test/parking-pricing-preview.test.js test/listing-pricing.test.js`
- `node --test test/database/multi-rate-pricing.test.js`
- `node --test test/qa-cad-checkout-005156.test.js test/extension-price-preview.test.js`
- `npm test`
- `npm run build`
- `VERCEL_ENV=production npm run build`

The database checks cover monthly storage, accepted rates after Host edits, 744/745-hour settlement, stale prices, continuous availability, paid extension deltas and duplicate callbacks, zero-cost extension replay, ownership, conflicts, original-money preservation and snapshot immutability. Provider tests use the real HTTP handlers with simulated Stripe responses. They are not evidence of a completed Stripe test payment.

The baseline commit `adc3082` passed 2,143 tests with zero skips, including 27 native-PostgreSQL suites in GitHub CI. Both schema rehearsals and the isolated payment-alert check passed. Step 4 adds actual date-form, search/detail propagation, cap-receipt and free-extension email checks. Record final Step 4 CI results in PR #277 before approving a release.

## Step 4 presentation

- Search dates are property-local wall-clock values. A listing needs a verified zone and a valid tariff to show a total. Total-price sorting stays disabled until dates are applied; unsupported durations stay visible with an explanation and sort after valid quotes. Availability is checked when choosing a space, not inferred from a price preview.
- The same arrival/departure selection reaches the real scheduled booking screen. Rate labels retain their units, and date totals include the 15% service fee. Quotes are memoized separately from walking-route responses and map movement.
- Both dashboards carry the saved original and current pricing quotes through the authenticated account endpoint. Receipts reconcile to the recorded charge total. Legacy/malformed snapshots retain the recorded amount without reverse engineering prices. Multi-day cards display the departure date explicitly.
- Booking emails use the immutable original quote. Extension emails label the new charge separately from the cumulative reservation price. A newly applied free extension sends a zero-charge receipt to the Driver and Host, with wording that no further payment was needed. Replaying the same free request does not resend it.
- Daily, weekly and monthly amounts are labelled as price caps. Access still ends at the selected departure; buying a cap does not grant unused time automatically. Host displays distinguish Driver charges from payouts. Refund emails retain their original payment-specific ledger amounts.
- Cancellation remains `scheduled-full-refund-1h-v1`: full automatic refund including the fee for scheduled Driver cancellations at least one hour before arrival; later requests need Support review. Book Now has no automatic in-app cancellation after payment. A potential longer-stay policy change is a separate product decision and must preserve existing accepted terms.

## Hosted QA evidence and remaining gate

Brian approved all three migrations above for Recovery QA only. The canonical app and Stripe Test webhook use:
`https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app`.
The earlier pricing-review hostname redirects to that same app so checkout returns retain the signed-in session.

Completed application tests on December 23, 2026 (America/Toronto):

| Scenario | Result |
| --- | --- |
| Day/week/month quotes | $17.25 / $86.25 / $287.50 including service fee. |
| PK-174 original payment | Two hours, $11.50 paid in Stripe Test mode; signed webhook settled once. |
| Paid extension with simulated 3DS | Two extra hours, $5.75; four hours and $17.25 cumulative. |
| Frozen prices after Host edit | Listing restored to hourly-only; accepted daily cap still priced the extension. |
| Free extension and duplicate replay | One extra hour, $0; five hours and $17.25 cumulative. Replay applied=false, no extra time/audit row. |
| Conflict | Disposable hold blocked another extension; no time or money granted. Hold removed. |
| PK-175 scheduled payment/refund | Two hours, $11.50, then cancelled at least one hour before arrival; full refund including fee succeeded. |
| Independent Stripe reads | Test-mode platform fee records match the initial/extension payments and refunded fee. |
| Cleanup | Original $5/hour-only listing restored. No active test holds. Financial/audit records retained. |

A fresh **monthly-only Stripe payment/refund** is still pending. Its UI and database checks passed, but checkout admission stopped it before Stripe at the existing four-starts-per-two-hours quota. The read-only audit gives the next eligible time as **December 24, 2026 at 00:15:54 America/Toronto**; resume after 00:16. Do not delete quota audits, reset limits or use another account to bypass this wait.

Step 4 still needs hosted browser checks on its final QA deployment and final cancellation-policy review. Keep the PR draft until the monthly provider test and these checks are complete. Production needs a separately reviewed release with matching migrations; this work does not authorize deployment to production.

## Rollback

Before the first QA payment, return the QA Preview to its previous deployment if setup fails. The new database columns are additive; retain them and their financial snapshots rather than removing them. Once test payments exist, reconcile their booking and extension ledgers before rolling application code back. Do not delete original bookings or drop accepted pricing snapshots as a rollback shortcut.
