# Recovery QA monthly payment, automatic return and full-refund acceptance — PK-178

Observed December 25, 2026, America/Toronto. This is a synthetic QA acceptance run, with no live charge or production change. PR #277 remains draft.

## Guarded run

- Canonical Recovery QA only: https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app
- Reviewed runtime `de4f6137785e174d8307f4897e1b34b7e13a17ee`, deployment `dpl_BYFf38g8T1ScuCgbUAtiyUvLWrzf`; HTTP 200, ready=true and all 17 project/database/Test-mode/readiness checks true before payment.
- Existing Brian Test Driver session verified in the app after Brian completed manual authentication. No new account, credential read, token inspection or access change.
- At 13:44:30 UTC / 08:44:30 Toronto: zero checkout starts in two hours, eligible=true, zero active Driver holds. This run made one checkout start and one Pay submission; audit history was retained.
- Only synthetic listing 50, Driveway at 1 Yonge Street, was edited. Its verified property zone is America/Toronto, continuous availability; A/B are rentable, C is private. The app showed both rentable spots free for the full interval and C disabled. Spot B was selected without overriding a conflict.

## Exact fixture and receipt

The exact pre-test compatibility price was `5.0000000000000000`. The saved JSONB tariff was:

```json
{"version":1,"currency":"cad","serviceFeeBasisPoints":1500,"rates":{"hourly":500,"daily":null,"weekly":null,"monthly":null}}
```

A conditional write tied to that just-read price/tariff changed only listing 50's price to 250 and its tariff to:

```json
{"version":1,"currency":"cad","serviceFeeBasisPoints":1500,"rates":{"hourly":null,"daily":null,"weekly":null,"monthly":25000}}
```

Public discovery briefly served its cached hourly rate; no checkout was attempted from that stale display. After normal refresh and a fresh provider response, the real page displayed CAD 250/month. A shorter scheduled duration was rejected as below the shortest enabled option. The app's **One calendar month** control selected the exact dates below.

| Check | Observed result |
| --- | --- |
| Reservation / spot | PK-178 / Spot B |
| Arrival | December 27, 2026, 09:00 America/Toronto |
| Departure | January 27, 2027, 09:00 America/Toronto |
| Elapsed duration | 744 hours |
| Parking / fee / total | CAD 250.00 / CAD 37.50 / CAD 287.50 |
| Quote units | 1 calendar month price cap; no automatic renewal |
| Accepted policy | `scheduled-full-refund-24h-7d-v2` |
| Money storage | Original `subtotal=250`, `service_fee=37.5`, `total=287.5` in dollars; immutable quote has 25000/3750/28750 integer cents |

The application review and Stripe **Sandbox** displayed the same total and the approved 24-hour full-refund notice. Only the public Stripe TEST card was used. Save-information was unchecked at submission. No card details, Checkout session IDs, payment tokens or credentials are included in this record.

## Settlement and automatic return

- Signed `checkout.session.completed` processed on the reviewed canonical deployment at **13:45:29.864 UTC**; booking paid_at is **13:45:27.164 UTC**.
- Database result: `application_state=applied`, status confirmed, no rejection, exactly one matching reservation for this Driver/listing/arrival, and zero active Driver holds. Accepted/current monthly quotes were identical.
- The same browser tab automatically returned from Stripe to canonical QA **/my-bookings**, displaying **Brian Test / Driver**, PK-178 Upcoming, CAD 287.50, exact dates and Spot B. No manual return navigation or reauthentication occurred. Saved price breakdown showed CAD 250 + CAD 37.50.
- Confirmation-email sent timestamp was 13:45:29.645 UTC. This is an application send record; inbox delivery was not independently inspected.

## Application cancellation, ledger and provider reconciliation

The Driver used the application's Cancel booking flow once, with Other and the explicit reason: “Recovery QA only — authorized monthly TEST payment, automatic-return and full-refund acceptance check. Synthetic listing; no real parking stay.” The app confirmed eligibility for the full refund including its service fee. No cancellation policy was changed.

The signed `charge.refunded` and `refund.created` events processed at 13:47:10.993 and 13:47:11.929 UTC. Concurrent `refund.updated` first failed at 13:47:10.997 UTC with PT409/`refund_snapshot_stale`; the **same signed event** processed on automatic retry at 13:47:25.940 UTC. The ledger's reconciliation time/source event agrees with that retry. No manual replay, local ledger repair or duplicate refund was used.

| Reconciliation | Observed result |
| --- | --- |
| Booking status/application | refunded / applied |
| Refund ledger | Exactly one CAD 28750 integer-cent row, succeeded, livemode=false, no failure reason |
| Booking refund fields | refund_total_amount=287.50 dollars; refund_pending_amount=0 |
| Browser Transactions | PK-178 Refunded; CAD 287.50 original and CAD 287.50 refunded |
| Independent Stripe Test connected charge | amount=28750, paid=true, status=succeeded; after cancellation amount_refunded=28750, refunded=true, livemode=false |
| Independent platform application fee | amount=3750; before cancellation refunded=0; afterward amount_refunded=3750, refunded=true, livemode=false |
| Provider account | ParkShare Test context; fee belongs to the existing listing's connected Host account |

Independent provider verification used read-only **GET /v1/application_fees**, operation **GetApplicationFees**, filtered by this booking's saved charge, limit 2 and expanded charge. It returned one matching fee. These observations come from the Stripe connector in Test mode, separately from the UI and database.

## Background operation and cleanup

The existing background worker completed the durable cancellation operation after its lease expired. At **13:50:34.575 UTC / 08:50:34.575 Toronto**, the database operation was `complete`, refund_status=succeeded, processing_fee_cents=1094, fee_credit_cents=1094, transfer_present=true and review_code=null. The transfer attempt timestamp is 13:50:02.191 UTC. This is database/worker completion evidence for the Host processing-fee reimbursement, distinct from the independent Stripe application-fee refund verification above. No manual retry, transfer or provider write was performed.

- Exact original price/tariff restored through a conditional write that required the values to remain this run's temporary monthly fixture. No other listing, availability, capacity, permissions or schema was changed.
- Final database check after restoration: zero active Driver holds, zero active listing-50 holds, zero remaining hold rows created by this run, and exactly one retained checkout-start audit.
- PK-178's accepted/current monthly quotes remain identical after restoring listing 50 to hourly-only.
- Historical checks retain PK-174 original CAD 11.50 and accepted quote 1150 cents/current 1725 cents; PK-175 refunded CAD 11.50; PK-176 refunded CAD 287.50; PK-177 refunded CAD 287.50. PK-174–176 keep accepted v1 terms and PK-177 keeps v2. No historical financial or quota/audit rows were edited or deleted.
- Final canonical readiness remained HTTP 200, ready=true, exact de4f613 runtime and all 17 checks true. The browser's My Bookings showed PK-178 Cancelled; Transactions showed CAD 287.50 refunded with Brian Test still signed in.

## Disposition

**PASS for the additional guarded Recovery QA monthly TEST payment, automatic canonical return/same-session continuity, application full refund, independent Stripe Test charge/application-fee reconciliation and exact fixture cleanup.** The transient stale-snapshot callback was automatically recovered; this is not an all-callbacks-first-attempt-success claim.

The original PK-177 automatic return remains historically unobserved. PK-178 supplies the newly authorized observation on the same reviewed runtime and closes that release gate without rewriting earlier evidence. The source/application runtime and database schema were not changed for this run. Production publication, migrations, deployment controls and final approval remain separate in the [production plan](multi-rate-production-release-20261225.md).
