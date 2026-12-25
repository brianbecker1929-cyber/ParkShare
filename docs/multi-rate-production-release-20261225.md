# Multi-rate production release plan — December 25, 2026

Status: **QA acceptance complete; production connection/provider/controls inspected and Node-22/24 coverage passed on a6424ed7. Production alert settings/schedule and approved diagnostics are installed; the worker identifies Stripe Test mode and refuses the Live-only production drain. Healthy activation, final-candidate checks and cutover approval remain open. PR #277 stays draft.**

This combines hourly/daily/weekly/monthly pricing, immutable booking quotes and accepted cancellation terms, the Host pricing editor/copy/layout work, mobile navigation and Account menus, and the static Transactions refund control. One continuous reservation is paid upfront; this does not introduce recurring monthly renewal.

## Release identity and observed baseline

| Item | Verified evidence |
| --- | --- |
| Reviewed runtime | `de4f6137785e174d8307f4897e1b34b7e13a17ee`, feature branch `feat/long-stay-pricing-foundation-20261223` |
| Current canonical QA | `dpl_BYFf38g8T1ScuCgbUAtiyUvLWrzf`; Recovery project `heqxirlsorcztsawaldg`; HTTP 200, ready=true and all 17 checks true |
| Automated application evidence | [2,185 tests and build](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51729054875), zero failures/skips |
| Supporting CI | [QA schema](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51729054636), [disposable production schema](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51729054653), [payment alerts](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51729054683): passed |
| Phone review | Brian explicitly confirmed all requested Host/Driver phone checks on December 25 |
| Live website baseline | Vercel resolved `www.myparkshare.ca` to production deployment `dpl_FKWrDsQnjRXQH8EDH4xiGFSsyuNN`, project `prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z`, branch `main`, commit `63a231a9d4dd3e6362aa64dfd66e061702877bf8` |
| Production database identity | Provider project metadata identifies ParkShare `oyxrussraxjgqwzpwyca`, reported PostgreSQL 17.12, ACTIVE_HEALTHY; this release does not require another engine upgrade |
| Production catalog/rows | Explicit read-only permission received December 25; PostgreSQL 17.12, 29 bookings, 13 listings and 2 booking extensions. Expected baseline objects and service-only mutation ACLs; no partial pricing columns and no invalid legacy-price aggregates |
| Production queues | At 13:23:32 UTC: zero active booking/extension holds, pending-refund bookings, refund operations, unsent reminders, unsent unblocked refund emails and blocked refund emails. A later 14:17:58 UTC read also found zero unsent/blocked payment alerts or due photo cleanup rows |
| Current production backup | Authenticated Supabase dashboard: 8 available physical backups, December 18–25; latest December 25, 12:47:02 UTC / 07:47:02 America/Toronto. PITR is not enabled. No restore performed |
| Documentation candidate CI | `fd1f388817fe96ba242d5489ed7d704e599d312d`: [Tests/build](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51791174335), [QA schema](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51791174320), [disposable production schema](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51791174291) and [payment alerts](https://github.com/brianbecker1929-cyber/ParkShare/actions/runs/51791174358) all completed successfully |

A separate owner-authorized alert-only production build now serves the live domain: dpl_DnF2Ua4QRFtnVb3u1ok38GnsMLHn, isolated ops branch commit f5ebba606c27a1546c1fe3a8e89347ac0020f371. Relative to the preceding live/main baseline, only vercel.json changed to add the existing payment-alert worker every minute. Production-only alert settings are saved; the later explicitly approved diagnostic build dpl_GJhSMe97WpmJXJk72fpTtwFAjgQn / 551be19 now serves the domain and identifies Stripe Test mode in the actual production runtime. Live-credential correction remains a separate approval and must precede healthy alert activation. The pricing feature and its two migrations remain unpublished. See [activation evidence](production-payment-alerts-activation-20261225.md). The original live/main row above is the pre-activation baseline.

Documentation-only follow-up commits do not publish a new QA application. Before release, prove that any later candidate differs only by the documented files, recheck the final branch/head checks, and use the actual approved main/merge commit for production.

## Payment review and exact evidence limits

PK-177 reserved one calendar month under `scheduled-full-refund-24h-7d-v2`: CAD 250 parking + 37.50 fee = 287.50. The fresh Recovery read confirms one succeeded `cad` refund of 28,750 integer cents, `livemode=false`, booking refund total 287.50 dollars, zero pending, identical accepted/current quotes and a complete refund operation. Its 1,094-cent processing-fee reimbursement is recorded complete/transferred. Earlier independent Test-mode Stripe evidence reconciled the 28,750-cent charge and the fully refunded 3,750-cent application fee. That provider evidence is historical; the fresh query was a database read, not another provider verification.

The concurrent `refund.created` PT409/`refund_snapshot_stale` was a deliberate revision check under the booking row lock. A stale financial snapshot throws before committing, the webhook returns HTTP 500 for retry, and the signed automatic retry completed. Review disposition: **accepted recovered concurrency observation, not an outstanding unreconciled refund and not a first-attempt-success claim**. Monitor persistent failed callbacks, pending refunds and review operations after release. Stripe documents [automatic retry, unordered delivery and duplicate handling](https://docs.stripe.com/webhooks#event-delivery-behaviors).

PK-177's original automatic Stripe-to-QA return/session continuity was not observed during the browser outage. PK-176's return was observed; current trusted-origin helper, `api/_lib.js` and `vercel.json` match the previously reviewed `8e06e8a` blobs, and success/cancel URL construction is unchanged. This is compensating source/prior-flow evidence, **not a replacement observation of PK-177**. Brian explicitly authorized one additional Recovery-QA-only app-driven Stripe TEST payment/full refund of CAD 287.50 to observe the complete automatic return and same-session continuity. The permission does not include a live charge.

The initial Driver sign-in failed and was stopped. Brian completed manual sign-in, then confirmed it in this chat. The real app's visible profile identified the existing Brian Test Driver. Fresh December 25 readiness returned HTTP 200, ready=true, exact reviewed runtime and all 17 checks true. Immediately before checkout, the 13:44:30 UTC quota read showed zero starts in two hours and zero active Driver holds.

**PK-178 completed the additional observation.** The app's calendar-month control selected Spot B from December 27, 2026 09:00 through January 27, 2027 09:00 America/Toronto, 744 hours. The review and Stripe Sandbox both showed CAD 250 parking + 37.50 fee = 287.50, with the accepted 24-hour v2 terms. One TEST payment was submitted; the browser automatically returned to canonical QA `/my-bookings` with the same Brian Test Driver session and the new reservation, without manual navigation or reauthentication.

Signed `checkout.session.completed` processing applied one reservation and released the hold. The app then cancelled PK-178 with a QA-only reason. Signed refund processing reconciled one succeeded CAD 28,750-cent Test refund, zero pending; `bookings.refund_total_amount` is 287.50 dollars. Transactions shows CAD 287.50 refunded. The existing worker also completed the durable cancellation and 1,094-cent Host processing-fee reimbursement, with a transfer recorded and no review code. Fresh independent Stripe Test reads before and after cancellation verify the 28,750-cent connected charge and 3,750-cent application fee both fully refunded, `livemode=false`. A concurrent `refund.updated` first returned PT409/`refund_snapshot_stale` at 13:47:10 UTC and the same event processed successfully at 13:47:25 UTC; this is a recovered safety/retry outcome, not first-attempt success. No manual webhook replay or Stripe connector write was used.

Listing 50's exact pre-test price `5.0000000000000000` and original version-1 CAD tariff (15% fee, hourly 500 cents, other rates null) were saved and conditionally restored only while its values still matched this run's temporary monthly fixture. Final cleanup found zero active Driver and listing holds, with the one new checkout audit retained. Historical PK-174–177 original money and accepted policies remain as recorded. PK-178's accepted/current monthly quotes remain intact after restoring Host rates. The missing original PK-177 return remains an honest historical limit; the newly observed PK-178 flow closes the release's return/session gate. See [PK-178 acceptance evidence](multi-rate-return-test-20261225.md) for times, reconciliation and background-operation disposition.

This preparation performed one explicitly authorized Recovery QA TEST payment/refund and temporary fixture-rate edit/restoration. No production write/deployment, new schema migration, live charge, provider setting/access change or manual callback replay occurred.

## Exact database package

Production migration history returned the two existing Host prerequisites below. The authorized catalog read subsequently confirmed the expected Host application tables and service-only Host mutation ACL. Recheck history and the full agreed preservation baseline immediately before any separately approved cutover.

| Already recorded in production; do not reapply | Version |
| --- | --- |
| Host listing applications/staff approval | `20261122163447` |
| Host application service identity access | `20261122164153` |

Only the following two feature migrations are proposed, in this order. Their exact SHA-256 values were recomputed from the fetched reviewed source and match the approved QA files.

| Order | Source file | SHA-256 |
| --- | --- | --- |
| 1 | [20261223153658_multi_rate_listing_and_booking_snapshots.sql](../supabase/migrations/20261223153658_multi_rate_listing_and_booking_snapshots.sql) | `5ddc1a4cfc852a8a089cffffe540d223a6ab1b374d21999805d56fd7b0088035` |
| 2 | [20261224150441_long_stay_cancellation_policy.sql](../supabase/migrations/20261224150441_long_stay_cancellation_policy.sql) | `6722b6968dea8f4bd7e5511f506c84a494cf11ba8ebf0af99c158e613253d13a` |

Both scripts are transactional, with 5-second lock and 60-second statement timeouts. The first adds the pricing/snapshot schema and backfills existing listings as hourly-only; it does not invent daily/weekly/monthly offers. The second preserves existing accepted v1 terms and adds v2 settlement/deadline protections. Existing original payments, extensions, refunds, audit/quota history and access controls must be preserved. Never run the entire QA migration directory against production. Do not edit a migration or add IF NOT EXISTS clauses to force past drift. If existing objects/history disagree, stop and review.

## Read-only production preflight — permission received and evidence recorded

Brian explicitly authorized schema/function/ACL and aggregate row/queue checks, current backup/PITR metadata and existing deployment/payment-mode configuration. This resolved the earlier Recovery-QA-only scope block. The authorization does not permit production writes, maintenance, settings changes, restores, deployments, merges, credentials, accounts or charges.

Completed read-only observations:
1. At 13:21:56 UTC / 08:21:56 America/Toronto, the [prepared catalog/count query](../deployment/multi-rate-production/preflight-readonly.sql) returned PostgreSQL 17.12, 29 bookings, 13 listings and 2 extensions. The baseline booking/listing/hold/refund/extension and Host application tables exist; the feature-specific zero-cost-extension table and pricing columns are absent as expected before these migrations. No fractional-cent, below-one-dollar/null or unsupported-high legacy-price aggregates were found. Existing settlement, paid extension, Host application and refund-reconciliation functions deny execution to anon/authenticated and permit the service role.
2. The narrow queue read returned zero active booking and extension holds, pending-refund bookings, refund operations, unsent reminders, unsent unblocked refund emails and blocked refund emails. The later 14:17:58 UTC queue read also found zero unaccepted/unblocked or blocked payment alerts, zero due photo cleanup rows and zero incomplete refund operations. No `cron` schema is installed; this alone says nothing about external Vercel schedules or worker state.
3. Vercel reconfirmed the unchanged production main/commit/deployment and verified domain mappings. Production-target Supabase, Stripe secret/webhook, cron, Resend, email and app URL references are present in masked environment metadata. No value was decrypted or printed. Reference presence alone was not treated as proof. The subsequent [production configuration review](production-configuration-review-20261225.md) verified the served client binding and correlated a bounded server read with the production project's Supabase API log. Explicitly authorized Live-context Stripe reads verified the platform account and enabled production webhook; QA Test reads remain separate. The application's stored Stripe key is write-only and its actual runtime mode remains unverified.
4. Authenticated Supabase production Scheduled backups lists 8 available physical backups for December 18–25, latest December 25 at 12:47:02 UTC / 07:47:02 America/Toronto. PITR displays the enable-add-on offer and is **not enabled**. No Restore or Enable action was selected. These are current availability observations, not a new successful restore rehearsal or a zero-loss recovery guarantee. Database backups exclude Storage object bytes; [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups) describes that scope.

Initial authenticated provider inspection verified all four previously registered production cron jobs Active, an empty new Schedules list, and Automatic/main/auto-domain-assignment enabled on both Vercel projects. Production has no Vercel Deployment Checks configured. The initial review found production payment-alert opt-in variables and the worker schedule absent, including Shared variables; the later authorized activation installed them but returned HTTP 503, as recorded above. Full evidence and proposed follow-up actions are in the [configuration review](production-configuration-review-20261225.md).

Remaining release checks:
1. Verify the final PR/main candidate and required checks. Main rules require `test`, `Vercel – parkshare-project` and `Vercel – parkshare-qa`; retain all protections. All four workflows and both Vercel statuses passed on 5c971eaa; any later head needs its own checks.
2. Review/approve production payment-alert enablement, recipient and worker schedule, then obtain a non-secret runtime Live-mode signal through the reviewed guard. The platform account/webhook PASS does not prove the deployed application's key mode. Do not fetch protected credentials or create a Live charge as a workaround.
3. Close runtime coverage using the new separate production-node22 CI job. It runs the full regression suite/native PostgreSQL fixture/build while retaining the existing Node-24 test job and current Node-22 production setting. Require both exact-head results before release; do not treat job configuration as a pass or silently change the runtime.
4. Agree exact production publication controls and continuing QA isolation. Both projects currently track main and auto-assign Production domains with Automatic build behavior. A merge must not replace old QA with an unapproved build. Any temporary control/restoration and continuing isolation policy must be included in production approval.
5. Confirm a usable recovery checkpoint and account for PITR being off. Do not enable a paid add-on, create a clone or restore without authorization. Historical November restore evidence is not a current rehearsal.
6. Capture the final preservation baseline and compare original listing fields, booking money/accepted terms, extensions, refund/audit records, sequence positions and permissions immediately before change under agreed controls. Planning counts are not a stopped-write cutover baseline. Review any maintenance/write-pause control before requesting a concrete window.

## Proposed execution after a separate production approval

The later approval must name the exact two migration hashes, final reviewed application/main commit, production targets, runtime choice, any approved monitoring configuration, deployment/automation controls, any agreed maintenance window and reversal, rollback/stop conditions, and post-release checks. Current permission to prepare this document is not that approval.

1. Freeze the reviewed release identity and verify all gates above. Stage source/build work only through supported deployment controls. Do not promote the QA preview or build the feature branch with production settings: its trusted-origin guard intentionally requires the Recovery QA project and Test mode. Production must use the approved main/merge commit with the existing production configuration.
2. Reconfirm a usable current backup/recovery checkpoint and capture the agreed preservation baseline immediately before change. Reconcile or retain in-flight holds under their original accepted terms. Apply any explicitly approved traffic/worker controls and record how to restore them.
3. Apply only migration 1 to production; verify original-field preservation, hourly-only backfill, constraints and ACLs. Apply only migration 2; verify the v2 marker, trigger/ACLs, accepted-v1 preservation and retained financial records. If either transaction fails or preservation differs, stop before publishing the application.
4. Once the matching database is verified, perform the approved PR/main merge and production publication under the verified automation controls. Database-before-application ordering prevents automatic main deployment from shipping against missing schema. Preserve draft state until the separate release approval actually authorizes the merge.
5. Verify the actual production deployment commit/branch/domain/database binding and established Live configuration. Verify public pages, authorized Host editor, Driver quotes, calendar-month dates, old booking receipts/terms, Transactions/refund-entry placement, existing cron/notification paths and payment alerts. The QA-only readiness endpoint is not a production readiness certificate. Do not use a public Test card on production or initiate a live charge/refund without separate authorization.
6. Restore any approved temporary controls, monitor failed signed callbacks, pending refunds and background delivery operations, and record the result with only observed PASS claims.

## Stop and rollback rules

- Failed project/branch/mode/URL/schema checks, stale head, missing backup proof, unsupported legacy prices, drift, unexpected financial changes or required-check failure block the release.
- Before publication, retain the current application if migrations fail. Each transaction should fail closed; do not relax timeouts, TLS, policies or grants to force completion.
- Keep additive pricing/accepted-policy columns and all financial/audit records. Do not delete QA or production money records, quota history or new snapshots.
- Once any v2 terms or multi-rate snapshot exists, do not blindly roll back to the old main application: it may show the wrong cancellation deadline or lack receipt support. Use a reviewed v2-aware/pricing-compatible fallback or roll forward. Do not remove the enforcement trigger or downgrade accepted versions.
- Never restore an older database over newer payments as an app rollback. A restore, new paid recovery project, live financial action, provider/access change or longer outage needs its own authorization.

## Current approval checklist

- [x] Brian's final phone review.
- [x] Reviewed QA runtime, 2,185 tests/build, schema rehearsals, payment alerts and all 17 QA guards.
- [x] Payment/refund/provider reconciliation and recovered callback assessment.
- [x] Explicit permission for one additional QA TEST full-payment/full-refund return observation.
- [x] Additional QA TEST return/payment/full-refund observation completed as PK-178; exact fixture rates restored, no orphaned active hold.
- [x] Permission for and completion of production catalog/aggregate/ACL, current physical-backup/PITR and masked deployment-reference reads.
- [x] Actual production client/server database binding, Live platform/webhook and current deployment/domain/cron controls inspected.
- [ ] Production payment-alert configuration/worker activation and non-secret application Live-mode signal verified.
- [ ] Final-candidate production-node22 full-regression/build job passed alongside the unchanged Node-24 required test job; retain current production runtime.
- [ ] Final cutover preservation baseline and verified deployment/maintenance controls.
- [ ] Separate approval to change the production database and publish the reviewed release.

No production database migration, production deployment or live charge is performed by this plan.
