# Production configuration review — December 25, 2026

> Subsequent authorized work: production alert settings/schedule and approved diagnostics are installed. The worker identifies Stripe Test mode in the production runtime and refuses the Live-only alert drain. See [activation evidence and remaining Live-configuration approval](production-payment-alerts-activation-20261225.md) for the current state. The observations below describe the earlier read-only review.

Scope: read-only inspection of the live database connection, Stripe Live configuration, schedules and deployment controls. PR #277 remains draft and unmerged. This record does not authorize production changes.

## Verified connection and provider configuration

| Check | Observed result |
| --- | --- |
| Live release | www.myparkshare.ca serves dpl_FKWrDsQnjRXQH8EDH4xiGFSsyuNN, parkshare-project, main commit 63a231a9d4dd3e6362aa64dfd66e061702877bf8 |
| Database project | ParkShare oyxrussraxjgqwzpwyca, ACTIVE_HEALTHY, PostgreSQL 17.12 |
| Client binding | Served public bundle /assets/index-DqZZEiaL.js contains the expected production Supabase project URL. Credential values were not printed or saved |
| Server connection | Bounded GET /api/public-parking?cursor=1 returned HTTP 200/cache MISS at 13:59:59 UTC. Production Vercel log at 13:59:59.309 corresponds to the project-scoped Supabase public_parking_page RPC at 13:59:59.360: expected production host, Node client, HTTP 200. This public read returned zero listing rows |
| Pending work | At 14:17:58 UTC / 09:17:58 Toronto: zero unsent/unblocked or blocked payment alerts, unsent/unblocked or blocked refund emails, unsent reminders, due photo cleanup rows and incomplete refund operations |
| Stripe Live account | ParkShare acct_1Trzsc1FxWZlqoOQ: charges_enabled=true, payouts_enabled=true, details_submitted=true, no currently-due requirements |
| Live webhook | One enabled Live endpoint: https://www.myparkshare.ca/api/stripe-webhook, livemode=true, existing API version 2026-06-24.dahlia |

The Live webhook subscribes to checkout completion/async success/async failure/expiry, account.updated, charge.refunded, charge.dispute.created, refund.created, refund.updated and refund.failed. The account/webhook reads used the explicitly requested Live connector context. QA verification remains separate and Test-mode-only.

Vercel production has write-only STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET references. **Their presence and the connector's Live account do not independently prove the stored application key's runtime mode.** No processed production webhook appeared in the bounded 24-hour log search. Runtime key-mode verification remains open. No key, signing secret, JWT or browser storage was retrieved, and no Live financial action or callback replay was performed.

## Production schedules

The authenticated Vercel dashboard shows Cron Jobs enabled and all four registered jobs Active:

| Route | UTC schedule | Evidence |
| --- | --- | --- |
| /api/cleanup-listing-photos | 0 3 * * * | Active, invocation count displayed |
| /api/send-host-application-notifications | */5 * * * * | Active, invocation count displayed |
| /api/send-refund-notifications | * * * * * | Active; recent completion logs, failed=0 |
| /api/send-reminders | * * * * * | Active; recent reminder/message completion logs, failed=0 |

The new Schedules page shows an empty setup state. The candidate vercel.json retains the same four jobs. No job was manually run, created, disabled or rescheduled. Host-application/photo-cleanup handlers do not emit the same successful no-op messages as reminders/refund mail; their absence from the short text-log search was not treated as failure.

### Finding: production payment alerts are not configured in Vercel

None of PAYMENT_ALERTS_ENABLED, PAYMENT_ALERTS_ENVIRONMENT or PAYMENT_ALERT_EMAIL_TO appears in production project configuration. The Shared tab explicitly shows **No shared variables linked**. Neither the registered Cron Jobs nor the empty new Schedules list includes /api/send-payment-alerts.

The source implementation is opt-in. Its GitHub integration workflow runs on pull requests with an isolated database; it is not a production schedule. A zero backlog does not establish active monitoring. Production alert enablement and retry delivery are **not ready/verified**; the isolated QA/CI alert PASS is valid testing evidence, not proof of production activation.

## Deployment controls

| Control | Production project | QA project |
| --- | --- | --- |
| Production branch | main | main |
| Ignored Build Step | Automatic | Automatic |
| Auto-assign Production domains | Enabled | Enabled |
| Relevant domain | www.myparkshare.ca | parkshare-qa.vercel.app |
| Configured Node.js | 22.x | 24.x |

Production has no Vercel Deployment Checks configured and rolling releases are disabled. Git is connected; no deploy hooks are configured. Protected-main rules remain active: PR required, no force push/deletion, required test and both Vercel project statuses, no listed bypass actor. Both Vercel statuses and all four CI workflows passed on 5c971eaa114219ec448ee03279ab80211d534b88.

A main merge can build/publish on both projects. The final release must control production publication and keep the QA project's Production/main path isolated. Canonical Recovery QA remains its reviewed custom preview deployment. Freezing QA and then blindly restoring Automatic/main would leave the same future-main publication risk; agree a continuing isolation policy before release.

QA and regression/integration workflows use Node 24. Production is configured for Node 22; its existing server log reports Node 22.24.0. Neither baseline nor candidate package.json declares an engines override. The automatic candidate preview built successfully in the production project; this is not a full Node-22 regression result. The draft now adds a separate production-node22 CI job running the full regression suite, native PostgreSQL fixture and application build on Node 22. The existing required test job remains unchanged on Node 24. Exact-head results must be recorded in PR #277 before release; an added job alone is not a PASS. This verification keeps production on Node 22 and changes no runtime setting.

## Proposed follow-up package — not executed

1. **Monitoring:** select an owner-approved operational mailbox. Review production-only PAYMENT_ALERTS_ENABLED=true, PAYMENT_ALERTS_ENVIRONMENT=production and PAYMENT_ALERT_EMAIL_TO=<owner-approved mailbox>, plus scheduling the existing email-only /api/send-payment-alerts worker. Proposed cadence: every minute. Retain existing credential references and financial handlers.
2. **Live-mode signal:** the existing worker rejects disabled/mismatched configuration with HTTP 503. Its guard requires the correct project/database/production environment and Stripe Live-key prefix; an authorized, controlled HTTP 200 invocation could supply a non-secret runtime signal. Activation and the exact supported invocation method must be reviewed before execution. No cron secret was retrieved and no worker invoked here.
3. **Runtime:** require a successful production-node22 full-regression/build result on the final candidate while retaining the existing Node-24 required test job. A Node-24 production setting change remains a separate option requiring approval.
4. **Publication:** review holding production domain assignment while staging/verifying the release and a continuing QA isolation policy. The QA build menu offers Only build pre-production; verify its intended effect before including it in approval. Preserve old QA and canonical Recovery QA.
5. **Cutover:** reconfirm recovery scope, capture the fresh preservation baseline and obtain separate approval for the exact two reviewed migrations and matching main release. Apply/verify the database first, then publish the matching application. Preserve financial, accepted-policy and audit records.

These are reviewable proposals, not active configuration. The only executable-file change is the additional draft CI job; production data, settings, deployments, schema, access controls and financial operations were not changed. Backup availability was verified earlier; PITR is off. No new restore rehearsal or zero-loss guarantee is claimed.
