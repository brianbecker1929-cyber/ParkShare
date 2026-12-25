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
- Brian selected Option B on December 24: new scheduled stays of at least seven days (168 elapsed hours) require 24 hours' notice for a full refund including the service fee; shorter stays require one hour. Existing bookings and old in-flight checkouts keep their accepted one-hour terms. Extensions never replace an accepted policy. Book Now and Host cancellation eligibility are unchanged; later Driver requests need Support review.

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

## Option B: completed Recovery QA rollout; production pending

Brian approved and completed the Recovery QA rollout on December 24. The exact migration below was applied only to `heqxirlsorcztsawaldg` as hosted version `20261224153043`. PK-177 subsequently passed the monthly TEST payment and eligible full-refund acceptance under the accepted v2 policy. Current canonical QA serves reviewed application commit `de4f6137785e174d8307f4897e1b34b7e13a17ee`, deployment `dpl_BYFf38g8T1ScuCgbUAtiyUvLWrzf`, with all 17 readiness checks true. Production application and database rollout remain separately gated by the [production release plan](multi-rate-production-release-20261225.md).

| New migration, after the three files above | SHA-256 |
| --- | --- |
| 20261224150441_long_stay_cancellation_policy.sql | 6722b6968dea8f4bd7e5511f506c84a494cf11ba8ebf0af99c158e613253d13a |

- The shared booking policy module selects `scheduled-full-refund-24h-7d-v2` only for a new scheduled stay of at least 168 hours. Version `scheduled-full-refund-1h-v1`, null and legacy empty versions retain the existing one-hour interpretation. Unknown accepted versions require Support review.
- Checkout shows the terms before payment, sends the expected policy with its immutable request, rejects a stale long-stay page, and registers the server-selected version in its hold. Stripe Checkout repeats the notice. New long-stay payments fail closed unless the service-only database readiness marker reports v2.
- Settlement takes accepted policy only from the registered hold. Old in-flight holds without that field retain v1; an untrusted settlement payload cannot replace it. Both dashboards and original Driver/Host confirmations show the saved terms. Extensions retain the immutable version.
- The authenticated refund handler checks the saved policy. A database trigger also enforces the v2 deadline when a Driver cancellation or staff-verified eligible Driver refund operation is first reserved. The exact deadline is inclusive; a later request fails before a provider refund. Durable operations reserved on time can resume after the cutoff without creating another operation. Existing Host and approved staff exception paths are unchanged.
- The migration does not update or reprice any existing booking, extension, hold, refund or audit row. It adds a service-only readiness function, replaces the settlement function without changing its existing ACL, and adds a trigger to the existing service-only refund operation table. It grants no browser access and changes no cancellation version on existing data.

That QA sequence is complete: the Recovery project/database/Test-mode guards, preservation checks, exact migration, matching build, 17 readiness checks, PK-177 payment/refund, independent Stripe charge/application-fee reconciliation, background reimbursement and fixture cleanup are recorded in PR #277. The original automatic post-payment return/session observation for PK-177 was interrupted by a browser outage and remains an explicit evidence limit; it is not relabelled as observed. The earlier PK-176 automatic return was observed, and the trusted-origin routing source remains unchanged. Brian subsequently authorized the read-only production preflight and one additional QA TEST payment/full refund to observe return/session continuity. The production catalog/aggregate/ACL and current backup/PITR reads are recorded in the production plan. After Brian completed manual Driver authentication, the additional test completed as PK-178: the automatic canonical return and same signed-in session were observed, the CAD 287.50 TEST payment/full refund independently reconciled, and exact fixture rates were restored. See [the detailed acceptance evidence](multi-rate-return-test-20261225.md). Final production approval remains separate.

## Validation

- `node --test test/parking-pricing.test.js test/parking-pricing-preview.test.js test/listing-pricing.test.js`
- `node --test test/database/multi-rate-pricing.test.js`
- `node --test test/qa-cad-checkout-005156.test.js test/extension-price-preview.test.js`
- `node --test test/long-stay-cancellation.test.js test/database/long-stay-cancellation.test.js test/qa-upcoming-booking-cancellation-005166.test.js test/qa-cancellation-deadline.test.js`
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
- The hosted Step 4 payment acceptance below used `scheduled-full-refund-1h-v1`. The subsequent approved Option B Recovery QA rollout does not rewrite those accepted reservations. Book Now retains its existing Support review path after payment.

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

The monthly-only provider gate completed on December 24 after a fresh read-only quota check. PK-176 reserved Spot B continuously from December 24, 2026 09:00 to January 24, 2027 09:00 Toronto, 744 hours. It charged CAD $250 parking + $37.50 service fee = $287.50 and retained identical accepted/current monthly quotes with the original one-hour policy. Signed Test-mode settlement applied once and released the hold. The app cancelled it under those accepted terms; signed refund callbacks reconciled one succeeded CAD 28,750-cent refund, zero pending, and booking refund_total_amount=$287.50 in dollars. Independent read-only Stripe application-fee evidence showed 3,750 cents fully refunded. Two concurrent refund callbacks initially returned PT409/refund_snapshot_stale and recovered on signed retry. Exact original listing rates were conditionally restored, no active Driver holds remained, and all financial/quota/audit history was retained. See PR #277 for the detailed acceptance record.

Later reviewed application commit `de4f6137785e174d8307f4897e1b34b7e13a17ee` passed 2,185 tests, the application build, both disposable schema rehearsals and the isolated payment-alert flow. Its canonical deployment `dpl_BYFf38g8T1ScuCgbUAtiyUvLWrzf` passes all 17 QA readiness checks. It includes the pricing-first Host editor, aligned price fields, Host wording/earnings spacing, separate mobile navigation and Account menus, and the static Transactions refund entry point. Brian explicitly confirmed the final Host/Driver phone review on December 25, including logo/footer, navigation/account menus, Message spacing, day/week/month controls and refund placement. The recovered refund callback is technically assessed as a successful safety/retry outcome with one settled refund; the missing original PK-177 automatic return observation remains documented. PR #277 stays draft. The explicitly authorized production read-only preflight found the expected PostgreSQL 17.12 baseline, 29 bookings/2 extensions, no active holds or pending refunds, and a current physical backup; PITR is off. All four fd1f388 documentation-candidate workflows completed successfully. The subsequent [production configuration review](production-configuration-review-20261225.md) verified the actual client/server database binding, Live platform/webhook, four Active cron jobs and both projects' automatic main publication controls. It found unconfigured production payment-alert variables/worker, an unverified write-only app key mode and a Node-22 production versus Node-24 QA/CI coverage difference. A separate production-node22 full-regression/build CI job was added while preserving the existing required Node-24 test job; release still requires its actual passing result. Those follow-ups, controlled publication/QA isolation and the fresh cutover baseline remain open in the [current production plan](multi-rate-production-release-20261225.md). The additionally authorized QA return/payment/full-refund test completed as PK-178 on the same reviewed runtime: one calendar month on Spot B, one CAD 287.50 TEST payment, automatic canonical return with the same Driver session, full signed-webhook/ledger and independent Stripe Test reconciliation, exact original rates restored and zero active holds. One concurrent refund.updated callback safely rejected a stale snapshot and processed on automatic retry; it is not claimed as first-attempt success. All four b3529622 documentation-candidate workflows also passed. No production migration or publication has been performed.

## Rollback

Before the first QA payment, return the QA Preview to its previous deployment if setup fails. The new database columns are additive; retain them and their financial snapshots rather than removing them. Once test payments exist, reconcile their booking and extension ledgers before rolling application code back. Do not delete original bookings or drop accepted pricing snapshots as a rollback shortcut.

For Option B, the migration is compatible with old in-flight v1 checkouts. Before any v2 booking exists, the prior application build can remain active while the additive policy migration is retained. Once v2 terms have been accepted, retain the v2-aware application/refund code or roll forward: an older UI can display an incorrect one-hour deadline, although the database trigger still blocks a late v2 Driver refund reservation. Do not remove the trigger, downgrade accepted versions, or loosen access as a rollback shortcut.
