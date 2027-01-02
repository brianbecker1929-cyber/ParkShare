# Legal policy QA review — January 2, 2027

This branch prepares a replacement legal package for guest and registered Drivers, Hosts, and hourly, daily, weekly and monthly reservations. It preserves the reviewed `2027-01-01-draft` and earlier `2027-01-02` final archive, and prepares the separate immutable launch version `2027-01-11`. None is adopted for Production. The owner confirmed January 11, 2027 as the official launch/effective date, directed that ESKA’s business address remain unpublished, and supplied `customerservice@myparkshare.ca` as the customer-service contact. Final legal/tax review remains pending; this branch stays staged and does not schedule or perform a Production release.

## Review copy

The current functional staged website is at <https://parkshare-qa-env-refund-review-eska-technologies.vercel.app/terms>, isolated to Recovery QA and Stripe Test. Its navigation covers Terms, Payments, Cancellations and Refunds, Safety and Liability, Privacy, and the existing public website pages. The earlier read-only branded deployment at <https://parkshare-5qrhrv4q0-eska-technologies.vercel.app/terms> is a historical draft reference and is not the January 11 launch version. The read-only generator now selects the January 11 policies and account, booking and Host acceptance examples; it contains no booking, payment, sign-in or acceptance-submission service.

Rebuild its files with `node scripts/build-branded-legal-review.mjs`, which writes to the sibling `branded-legal-review` directory, or use `--json` for deployment-file input. The generator uses the actual public-page renderer, website styles, referenced brand artwork and agreement components. It ships no application JavaScript, APIs or provider configuration. The content security policy blocks scripts, connections and form submission while narrowly permitting the existing Poppins font provider.

Owner-confirmed decisions included in this draft:

- Full refunds for a Host cancellation before arrival or no usable parking; fair partial refunds for lost booked use; the corresponding service fee is refunded.
- No MyParkShare booking insurance or damage guarantee.
- Public telephone `416-670-0559`; customer-service email `customerservice@myparkshare.ca` for the launch version. Earlier archives retain their original contact details. Internal email routing, sender identities and owner QA inboxes are unchanged.
- ESKA Technologies Inc. GST/HST registration `799251640RT0001`, verified in the CRA registration confirmation attached to KLCA’s August 10, 2026 email (registration effective July 20, 2026). It is displayed as platform business identification on staged Contact, policy contact headers and final agreement summaries; it is not a Host tax identifier. Posting this number does not change tax calculations or complete the outstanding tax review.
- No public business/mailing address, as directed by the owner. An address is not inferred or substituted. Legal applicability is not treated as resolved by this content preference.

The policy reflects existing pricing and cancellation behavior. This branch does not change rate calculations, refund eligibility calculations, payout operations or existing reservations.

## Gates and acceptance

Browser features default off. `VITE_LEGAL_POLICY_PREVIEW=true` renders policies only in the identified QA project using Recovery, or an explicitly enabled local preview. `VITE_LEGAL_ACCEPTANCE_QA_ENABLED=true` enables the QA consent flow. `VITE_LEGAL_POLICY_VERSION=2027-01-11` selects the final preview and required guest receipt name. QA never displays the final version as published. A local review build uses `LEGAL_POLICY_LOCAL_PREVIEW=true` with no `VERCEL_ENV`.

The server defaults off. `LEGAL_POLICY_QA_ENABLED=true` is accepted only when all of the following identify the existing isolated test environment:

- `VERCEL_ENV=preview` and the `parkshare-qa` project ID.
- Both `SUPABASE_URL` and `VITE_SUPABASE_URL` are the Recovery project URL.
- `STRIPE_SECRET_KEY` is a Stripe Test key.

QA testing uses only the existing `refund-review` custom environment, the Recovery database and Stripe Test. Its legal review URL is pinned to `https://parkshare-qa-env-refund-review-eska-technologies.vercel.app`; legacy QA APP_URL settings are preserved. Do not enable acceptance on an unverified default Preview. No provider credentials are read or copied.

Production has a separate, default-off gate: both `LEGAL_POLICY_PRODUCTION_ENABLED=true` and `VITE_LEGAL_POLICY_PRODUCTION_ENABLED=true`, the exact Production project, matching server/browser Live database URLs, a Stripe Live secret or restricted key, and matching nonempty approved `LEGAL_SUPPLIER_ADDRESS`/`VITE_LEGAL_SUPPLIER_ADDRESS`. The current Live database was verified from the public application bundle and Supabase project metadata as `oyxrussraxjgqwzpwyca` (ParkShare, PostgreSQL17.12); `biydlfekindgaslgktsx` is an older QA database. Production flags and address configuration remain unset. The Production gates remain unchanged and off. Before any Production adoption, reconcile the address gate with the final legal-review outcome and the owner’s no-public-address instruction. No Production migration, configuration change or publication is performed by this update.

The following original migrations are applied to Recovery QA only: `20270101235000_qa_legal_policy_acceptance.sql`, `20270102003000_qa_booking_legal_copies.sql`, and `20270102055844_legal_published_release_and_guest_name.sql`. Readiness for audits, retained copies and the exact final release passed. The existing 182 bookings and 14 extensions were unchanged. The final migration SHA-256 is `15bfab62d0cea5100ec2a99100800e133848caeb49f31b15bc316c54145dccda`.

The additive `20270102141023_legal_launch_jan11_release.sql` is also applied to Recovery QA only (SHA-256 `a8cc4213b44626de117d94afbf7c71545393ccdbd1e63cd4211392ab0b445a68`). It registers the exact January 11 archive and keeps January 2 checks, names and frozen contacts compatible. Both January 2 and January 11 readiness probes pass; the existing 182 bookings, 14 extensions and zero holds remain unchanged. Only the two legal-version values in the QA custom environment were advanced to January 11.

They create private, service-only append-only acceptance records, validate archived release hashes, support atomic guest creation plus acceptance, and link new Host applications to their receipt. A booking-insert trigger freezes original booking/contact details before settlement releases the hold. Final guests supply a private immutable name; final registered Drivers must have a valid stored Profile name before payment. The validated registered name is frozen in trusted checkout metadata so later Profile edits cannot break paid settlement. The legacy guest function with six arguments, the draft function with nine arguments, earlier reservations and submitted Host retries are preserved. Unconfirmed signups accept again at their first authenticated protected action.

New versioned Driver confirmations include a retainable TXT containing the original booking/contact summary and all five accepted policies, plus exact-version public links. The webhook bundles and verifies the archive files; later profile, listing, extension or policy changes cannot replace this original copy. Host notifications do not receive the Driver's agreement attachment. Matching paid-webhook retries can resend an unsent copy while the reservation remains current, with a final cancellation/refund/expiry check before sending. This is not an automatic email retry worker: initial email errors remain non-blocking after successful booking settlement, so a provider failure alone does not require Stripe to redeliver the webhook. Verify inbox receipt and define monitoring/manual resend for missing confirmations before adoption.

Draft contracts link to exact versioned HTML. When only policy preview is enabled, legacy agreements link to the captured legacy policies instead of silently accepting replacement text. The legacy archive captures the actual January 1 source UI and identifies the original guest policy version; it is not a reconstruction of every earlier release.

`node scripts/generate-legal-archive.mjs` verifies the immutable draft. `node scripts/generate-legal-published-archive.mjs` verifies the separate final files and manifest. Both refuse to overwrite different archived bytes. Launch-version changes add the confirmed January 11 date and customer-service contact to the previously prepared name/disclosure changes; commercial rules remain the approved rules. The January 11 manifest bundle SHA256 is `c2ab3f1b7fa0871e16f66dee119817992fd7ce88229b724c1c732725c83f2a55`. The January 2 archive retains bundle `aedc3711088664a4bb8ba644c5fad2ccdaac5fcf0a6b1c929f39172b08f2573f` byte for byte.

## Validation and adoption work

The later GST/HST business-identification addition passed 81 existing focused UI/contact checks and preserves all archived policy bytes and migration files.

The January 11 content/version update passed the full suite: 2,371 passing, four skipped and no failures (2,375 total). It also passed 16 policy-page/branding/archive checks, 108 backend/database checks and 74 adjacent UI/contact checks. The final QA build passes. The official date is recorded; it does not create a scheduled deployment or publish the policies early. The hosted deployment commit and latest readiness result are recorded in draft PR #289.

The earlier January 2 full suite passed with 2,362 tests passing, four skipped and no failures (2,366 total). January 11’s full-suite result is recorded above. Regression tests cover signup ownership, guest checkout, pending Host requests, frozen booking agreement copies and confirmation retry eligibility. The local final QA build passes; guard tests verify Production stays off without the separately approved configuration. Database integration tests apply the migrations to a local PostgreSQL-compatible test engine and exercise grants, immutability, atomic guest acceptance, Host binding and booking-copy capture before hold deletion. The immutable draft and final archive generators both verify their existing bytes.

The functional staged application is at <https://parkshare-qa-env-refund-review-eska-technologies.vercel.app/terms>. Its `refund-review` deployment is Preview only. All 23 hosted `/api/qa-release-status` checks passed after the Recovery-only migrations. Hosted checkout rejects a missing consumer name with HTTP 400 and a stale release with HTTP 409, without setting a guest cookie. Recovery still contains 182 bookings, 14 extensions and zero holds after these negative checks. No real payment was used.

The owner’s Recovery QA listing reports incomplete Host payment setup, with cached onboarding, charges and payouts readiness all false. Therefore no Test Checkout payment, automatic webhook settlement, inbox delivery or self-service refund has been verified for this final release. Do not mark those end-to-end checks complete. The new Preview URL also showed a Google Maps load error; the list and legal pages remained usable. Registered Driver and Host browser acceptance still need authenticated QA sessions; local/API/database regression coverage is not a substitute for those hosted role tests.

The existing guest Stripe Test webhook `we_1Usl3X1FxWZlqoOQUlXE63Xw` now targets the isolated `refund-review` API, preserving its existing signing secret and subscribed events. Live webhooks are unchanged. Production `www.myparkshare.ca` and the root domain were independently verified against the existing READY main deployment at commit `31fb1c362f83a5e71b8e618039f10aac39ace657`. PR #289 remains open, draft and unmerged. No Production database migration, environment switch or publication occurred.

The post-migration Recovery catalog review found no material security issue in the new legal schema. The three private tables have RLS and no anonymous/authenticated privileges; all 15 scoped functions remain service-only with a fixed empty search path; all six retention/binding triggers are enabled. Advisors report informational private-table RLS and unindexed-foreign-key follow-ups. Unrelated existing warning-level notices were not changed, and no saved pre-migration advisor baseline was available for a measured comparison.

## Placement in the existing website

The owner approved the wording and requested preparation of the live website update on January 2, 2027, preserving the existing MyParkShare brand. The application source uses the current Header, HomeFooter, Poppins typography, navy and amber palette, logo and responsive layout. The staged website shows this integration before any Production switch.

| Website location | Prepared content |
| --- | --- |
| Legal pages | Five separate policy destinations with shared legal navigation and section links. |
| Footer | Links to Terms, Privacy, Payments and Host Payouts, Cancellations and Refunds, and Safety and Liability. |
| Help and Trust | Relevant policy links and aligned guest, booking, refund and safety explanations. |
| Contact | Confirmed support email and public business telephone; no mailing address is inserted. |
| Account creation | Role-appropriate summary and linked policy acceptance before account creation. |
| Guest details | Email/vehicle privacy explanation and notice that booking terms are accepted before payment. |
| Final booking review | Explicit acceptance linked to the versioned policies, after reviewing the selected space, times, price and cancellation deadline. |
| Host application | Host responsibility and policy acceptance at final submission, with safe handling of older pending requests. |

Preparation is not publication. The draft version, default-off Production guards and existing reservation protections remain in place until the final effective-version release is coordinated. The read-only branded staging site has no account, booking or payment services.

Before adopting a final release:

1. Complete Canadian legal review of consumer disclosures, the liability cap and exclusions, indemnities, parking permission language, omitted mailing address and guest-name requirements. The fee-based liability cap ordinarily leaves Hosts at CAD $100 because Drivers pay the service fee.
2. Confirm with a qualified commercial insurance broker what ESKA’s own policy covers for this paid-parking marketplace, including vehicle/property damage claims and legal defence costs. No booking insurance/damage guarantee is promised; that does not establish whether ESKA has separate suitable corporate insurance. The terms do not guarantee immunity or insurance coverage. Host onboarding insurance attestation is not independent coverage verification.
3. Verify delivery of the prepared retainable agreement copies and required booking/contact details. Define monitoring and manual resend for missing confirmations; the webhook change does not guarantee eventual email delivery. Reconcile remaining draft/legacy summaries when changing the effective version.
4. Obtain accounting review of GST/HST and digital-platform reporting, including seller information requirements. The policy does not implement a tax reporting workflow.
5. Assign support/privacy responsibility and implement retention/deletion procedures for guest records, financial history and sensitive Host documents.
6. Run hosted guest, registered Driver and Host acceptance tests in Recovery/Stripe Test, including stale release rejection, cancellations, partial refunds, retries and confirmation content. Use the confirmed January 11 effective version and plan the coordinated database/application release after pending review and testing. Preserve existing reservation terms.

The owner has directed no address publication and will return with legal/tax review details. That review remains outstanding, along with assignment of privacy responsibility and retention/deletion procedures; the customer-service email alone does not establish those procedures. Ontario O.Reg17/05 ss32–33 prescribe supplier business-premises contact information and the consumer name for covered internet agreements; CPA2002 s2(2)(f) has a real-property transaction exception whose application to parking permission and separate platform services is unresolved here. No mandatory lawyer-signature requirement is asserted. Guest-name capture is implemented; an address is not inferred or invented. Keep the launch version staged pending the remaining review and hosted checks. January 11, 2027 is the confirmed official launch date; this update does not imply that the review is complete or that deployment has been scheduled.
