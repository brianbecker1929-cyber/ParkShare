# Production payment-alert activation — December 25, 2026

Status: **approved diagnostics deployed; the worker is blocked because the production runtime uses Stripe Test mode. Production alert settings/schedule remain installed. PR #277 stays draft and pricing is unpublished.**

## Authorization and deployed change

Brian authorized production payment-alert configuration and scheduling the existing email-only worker, explicitly excluding the new pricing feature launch. He selected the operational recipient in chat. The public record uses “owner-approved mailbox” rather than publishing the destination.

Production-only settings were created without overwriting existing variables:
- PAYMENT_ALERTS_ENABLED=true
- PAYMENT_ALERTS_ENVIRONMENT=production
- PAYMENT_ALERT_EMAIL_TO=<owner-approved mailbox>

Existing Stripe, webhook, cron, Resend and Supabase credentials were retained as write-only references. No credential was retrieved, decrypted or copied. No shared or QA environment setting was changed.

The isolated ops/production-payment-alerts-20261225 branch started from the existing live/main baseline 63a231a9d4dd3e6362aa64dfd66e061702877bf8. Configuration commit [f5ebba6](https://github.com/brianbecker1929-cyber/ParkShare/commit/f5ebba606c27a1546c1fe3a8e89347ac0020f371) changes exactly one file, vercel.json: four added lines registering /api/send-payment-alerts with * * * * *. All application, migration and other configuration files match that baseline.

Vercel project parkshare-project / prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z, team eska-technologies, built the pinned ops branch commit with the existing production settings. Initial deployment dpl_DnF2Ua4QRFtnVb3u1ok38GnsMLHn reached READY and served www.myparkshare.ca; the approved diagnostic deployment below supersedes it. Immutable URL: https://parkshare-project-4bqqgzbo4-eska-technologies.vercel.app. Build completion was recorded at approximately 15:01:45 UTC / 10:01:45 Toronto. Main was not merged or changed.

## Initial configuration-build verification

| Check | Result |
| --- | --- |
| Deployment source | Production alias resolves to the alert-only f5ebba6 commit, not the pricing feature branch |
| Public website | HTTP 200 at 15:02:11 UTC; same /assets/index-DqZZEiaL.js application bundle as the preceding live build |
| Bounded public database read | /api/public-parking?cursor=1 returned HTTP 200/cache MISS at 15:02:17 UTC |
| Worker authentication | One unauthenticated public GET at 15:02:14 UTC returned HTTP 401 Unauthorized |
| Schedule registration | Authenticated Vercel Cron Jobs shows /api/send-payment-alerts Active, every minute, * * * * * UTC |
| Existing schedules | Photo cleanup, Host application mail, refund mail and reminders remain Active at their original cadences |
| Worker health | Scheduled request at 15:02:35.091 UTC returned 503; one Vercel-native Run check at 15:02:59.498 UTC also returned 503. No repeated manual Run attempts |
| Configuration references | Both new flags read back correctly, recipient reference is production-only, and Enable access to System Environment Variables is checked |
| Alert outbox | At 15:06:44.678 UTC / 10:06:44.678 Toronto: zero alert rows, pending alerts and blocked alerts; service_role retains SELECT permission |
| Production preservation | 29 bookings remain; neither pricing feature migration (20261223153658, 20261224150441) is recorded as applied |
| Canonical Recovery QA | Still dpl_BYFf38g8T1ScuCgbUAtiyUvLWrzf / de4f6137785e174d8307f4897e1b34b7e13a17ee; no canonical QA publication performed |

The initial handler returned a generic 503 for disabled/mismatched configuration or an unavailable queue. Its logs did not identify the failing check; the approved diagnostics below now do. **No successful production alert drain, runtime Stripe Live-key-mode proof or production email delivery is claimed.** The guard was not weakened, and no secret was opened to diagnose it. A zero queue is not monitoring-health evidence.

No synthetic production financial incident was inserted. No Live charge, refund, transfer, webhook replay, booking/listing edit, pricing migration or financial/audit cleanup was performed. Database queries were read-only.

## Approved diagnostic deployment and confirmed cause

After the initial automatic approval rejection, Brian explicitly approved publishing the tested credential-free diagnostic change. The same [551be19](https://github.com/brianbecker1929-cyber/ParkShare/commit/551be19e5fa1879f6020ce96cb50832d91195829) was deployed through Vercel to the production project, pinned to the isolated ops branch. No alternate route was used to bypass the rejection.

Current production deployment: **dpl_GJhSMe97WpmJXJk72fpTtwFAjgQn**, READY, serving www.myparkshare.ca. Immutable URL: https://parkshare-project-avrewjkva-eska-technologies.vercel.app. Node.js remains 22.x. Relative to main63a231a, only the alert cron entry, authenticated worker diagnostic logging and its focused tests differ. Four authentication/fail-closed/success-count/privacy tests passed before approval; no guard or financial behavior was changed.

At **16:02:35.200 UTC / 11:02:35.200 America/Toronto**, an automatic GET /api/send-payment-alerts on this exact production deployment logged:

| Diagnostic | Observed value |
| --- | --- |
| Refusal reason | environment_mismatch |
| Production project matches | true |
| Production runtime matches | true |
| Production database URL matches | true |
| Stripe key mode classification | **test** |
| Sender / recipient references present | true / true |
| Resend / service-role references present | true / true |

**Confirmed cause:** the production runtime's Stripe credential is classified as Test, while the production payment-alert guard requires Live. The guard correctly refuses the drain before reading or mutating the alert queue. The actual credential value was never read or logged.

Reference presence does not prove sender validity, provider-key validity, Stripe account identity or the webhook signing credential's correspondence. These remain separate checks. The existing Live connector account/webhook evidence does not override the application's directly observed Test-mode configuration. A successful production alert drain or email delivery is still **not verified**.

Post-deployment public checks: / returned HTTP 200 at 16:01:41 UTC, still serving /assets/index-DqZZEiaL.js; bounded /api/public-parking?cursor=1 returned HTTP 200/cache MISS at 16:01:43 UTC. At **16:03:47.113 UTC / 11:03:47.113 Toronto**, read-only production checks found 29 bookings, zero alert/pending/blocked rows and neither pricing feature migration applied. Canonical Recovery QA remains dpl_BYFf38g8T1ScuCgbUAtiyUvLWrzf / de4f613.

## Remaining configuration decision

Correcting production's Stripe credential/signing configuration can change real-payment behavior. No Stripe credential, webhook setting, financial record or mode guard was changed. Separate approval was requested in chat to proceed with secure Live configuration; any secrets must be entered directly by the owner in Vercel, never in chat or fetched by the agent. No charge, refund, transfer, manual webhook replay, pricing migration or feature launch is included.

After an approved correction, verify the intended ParkShare Live account and matching enabled Live webhook, then require an authenticated HTTP 200/aggregate worker result and honest provider-delivery evidence. Do not manufacture a production financial incident or infer delivery from a zero queue.

The feature draft carries the same fifth cron and exact approved diagnostic worker/test blobs so a future separately approved release retains this monitoring behavior. e0c022c passed all four workflows; the later draft head must pass its own checks. PR #277 remains draft and unmerged; main and pricing migrations remain untouched.
