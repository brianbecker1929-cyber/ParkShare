# Multi-rate production release plan — December 25, 2026

Status: **Prepared for review; not authorization to deploy. PR #277 stays draft.**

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
| Production catalog/rows/backups | **Not verified.** Automatic approval review rejected the read-only production SQL request because the earlier database authorization was Recovery-QA-only. No workaround, backup-page access or alternate production query was attempted |

Documentation-only follow-up commits do not publish a new QA application. Before release, prove that any later candidate differs only by the documented files, recheck the final branch/head checks, and use the actual approved main/merge commit for production.

## Payment review and exact evidence limits

PK-177 reserved one calendar month under `scheduled-full-refund-24h-7d-v2`: CAD 250 parking + 37.50 fee = 287.50. The fresh Recovery read confirms one succeeded `cad` refund of 28,750 integer cents, `livemode=false`, booking refund total 287.50 dollars, zero pending, identical accepted/current quotes and a complete refund operation. Its 1,094-cent processing-fee reimbursement is recorded complete/transferred. Earlier independent Test-mode Stripe evidence reconciled the 28,750-cent charge and the fully refunded 3,750-cent application fee. That provider evidence is historical; the fresh query was a database read, not another provider verification.

The concurrent `refund.created` PT409/`refund_snapshot_stale` was a deliberate revision check under the booking row lock. A stale financial snapshot throws before committing, the webhook returns HTTP 500 for retry, and the signed automatic retry completed. Review disposition: **accepted recovered concurrency observation, not an outstanding unreconciled refund and not a first-attempt-success claim**. Monitor persistent failed callbacks, pending refunds and review operations after release. Stripe documents [automatic retry, unordered delivery and duplicate handling](https://docs.stripe.com/webhooks#event-delivery-behaviors).

PK-177's original automatic Stripe-to-QA return/session continuity was not observed during the browser outage. PK-176's return was observed; current trusted-origin helper, `api/_lib.js` and `vercel.json` match the previously reviewed `8e06e8a` blobs, and success/cancel URL construction is unchanged. This is compensating source/prior-flow evidence, **not a replacement observation of PK-177**. Before final release approval, Brian must choose either:
- authorize one additional app-driven Stripe TEST payment/full refund on Recovery QA to observe the complete automatic return and same-session continuity; or
- explicitly accept this documented evidence limit based on the prior observed flow and unchanged routing.

No new payment, hold, rate edit, refund, provider write or manual webhook replay was performed in this preparation.

## Exact database package

Production migration history returned the two existing Host prerequisites below. Their presence in history is not a substitute for a catalog/ACL drift check, which is still blocked pending permission.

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

## Permission-gated read-only production preflight

Request explicit permission for production schema/function/ACL and aggregate row/queue checks, plus current backup/PITR metadata. It does not authorize writes, maintenance, restores, deployment, new accounts, credentials, charges or changes to Stripe/webhook settings.

After permission:
1. Reconfirm production project, existing main deployment, final PR head and required checks. Current main rules require `test`, `Vercel – parkshare-project` and `Vercel – parkshare-qa`; retain those protections.
2. Run the [prepared read-only catalog/count preflight](../deployment/multi-rate-production/preflight-readonly.sql). Validate required baseline objects and exact migration history, absence of unexpected partial pricing objects, legacy price validity and service-only mutation ACLs. Inspect unresolved holds/payment/refund work using verified column definitions and aggregate-only output.
3. Verify existing production domain, database binding and Live payment configuration without fetching or printing protected credentials. The QA Test connector and QA environment are not production configuration evidence.
4. Inspect current provider backup status, latest successful recovery checkpoint, retention and PITR availability/restore window. Historical November backup/restore records are not current proof. Do not assume PITR is enabled, create a paid clone, export customer data or trigger a restore. [Supabase's backup guidance](https://supabase.com/docs/guides/platform/backups) notes that database backups do not include Storage object bytes; review recovery scope accordingly.
5. Verify the exact automation/domain/worker controls for both Vercel projects before scheduling a merge. The main merge can trigger application builds. Do not let a QA automatic deployment/domain assignment or worker change affect old QA or overwrite canonical Recovery QA. Any temporary freeze and its restoration must be explicitly included in the later release approval.
6. Prepare the final preservation baseline and compare method for original listing fields, booking money/accepted terms, extensions, refund/audit records, sequence positions and permissions. Planning counts are not a stopped-write cutover baseline. If a maintenance/write pause is needed, identify and review its existing control before asking for a concrete window.

## Proposed execution after a separate production approval

The later approval must name the exact two migration hashes, final reviewed application/main commit, production targets, deployment/automation controls, any agreed maintenance window and reversal, rollback/stop conditions, and post-release checks. Current permission to prepare this document is not that approval.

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
- [ ] Explicit choice for the missing original PK-177 browser-return observation.
- [ ] Permission for, and completion of, production catalog/row/ACL/backups/provider preflight.
- [ ] Final cutover preservation baseline and verified deployment/maintenance controls.
- [ ] Separate approval to change the production database and publish the reviewed release.

No production database migration, production deployment or live charge is performed by this plan.
