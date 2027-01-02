# Legal policy QA review — January 1, 2027

This branch prepares a replacement legal package for guest and registered Drivers, Hosts, and hourly, daily, weekly and monthly reservations. The release ID is `2027-01-01-draft`; it has no effective date and is not adopted for Production.

## Review copy

The branded staged website is at <https://parkshare-5qrhrv4q0-eska-technologies.vercel.app/terms>. Its navigation covers Terms, Payments, Cancellations and Refunds, Safety and Liability, Privacy, and the existing public website pages. <https://parkshare-5qrhrv4q0-eska-technologies.vercel.app/policy-placement> shows the prepared account, booking and Host acceptance wording. It contains no booking, payment, sign-in or acceptance-submission service. The review deployment has no aliases and does not replace the existing QA application.

Rebuild its files with `node scripts/build-branded-legal-review.mjs`, which writes to the sibling `branded-legal-review` directory, or use `--json` for deployment-file input. The generator uses the actual public-page renderer, website styles, referenced brand artwork and agreement components. It ships no application JavaScript, APIs or provider configuration. The content security policy blocks scripts, connections and form submission while narrowly permitting the existing Poppins font provider.

Owner-confirmed decisions included in this draft:

- Full refunds for a Host cancellation before arrival or no usable parking; fair partial refunds for lost booked use; the corresponding service fee is refunded.
- No MyParkShare booking insurance or damage guarantee.
- Public telephone `416-670-0559`; existing support email `info@myparkshare.ca`.
- No public mailing address for now. An address is not inferred or substituted.

The policy reflects existing pricing and cancellation behavior. This branch does not change rate calculations, refund eligibility calculations, payout operations or existing reservations.

## Gates and acceptance

Both browser features default off. `VITE_LEGAL_POLICY_PREVIEW=true` renders the proposed policies only in the identified QA project using the Recovery database, or an explicitly enabled local preview. `VITE_LEGAL_ACCEPTANCE_QA_ENABLED=true` additionally enables the proposed consent flow. Production refuses both features even if those flags are set. A local review build uses `LEGAL_POLICY_LOCAL_PREVIEW=true` with no `VERCEL_ENV`.

The server defaults off. `LEGAL_POLICY_QA_ENABLED=true` is accepted only when all of the following identify the existing isolated test environment:

- `VERCEL_ENV=preview` and the `parkshare-qa` project ID.
- Both `SUPABASE_URL` and `VITE_SUPABASE_URL` are the Recovery project URL.
- `STRIPE_SECRET_KEY` is a Stripe Test key.

No keys or remote environment settings are changed by this branch. The QA project's default preview configuration was observed to reference the live database, so the hosted deliverable is deliberately static. Do not turn on acceptance in that default environment.

`20270101235000_qa_legal_policy_acceptance.sql` and `20270102003000_qa_booking_legal_copies.sql` are prepared but have not been applied remotely. Apply both only to the isolated Recovery database before hosted acceptance testing. They create private, service-only append-only acceptance records, validate archived release hashes, support atomic guest creation plus acceptance, and link new Host applications to their acceptance receipt. A booking-insert trigger binds a new versioned booking to its validated receipt and freezes its original booking/contact details before the existing settlement process releases its hold. Legacy guest creation, legacy bookings and submitted Host application retries remain supported. Authenticated signups record a receipt after ownership and profile checks; unconfirmed signups accept again at their first protected booking or Host submission. Existing sign-in and booking management are not blanket-blocked by new terms.

New versioned Driver confirmations include a retainable TXT containing the original booking/contact summary and all five accepted policies, plus exact-version public links. The webhook bundles and verifies the archive files; later profile, listing, extension or policy changes cannot replace this original copy. Host notifications do not receive the Driver's agreement attachment. Matching paid-webhook retries can resend an unsent copy while the reservation remains current, with a final cancellation/refund/expiry check before sending. This is not an automatic email retry worker: initial email errors remain non-blocking after successful booking settlement, so a provider failure alone does not require Stripe to redeliver the webhook. Verify inbox receipt and define monitoring/manual resend for missing confirmations before adoption.

Draft contracts link to exact versioned HTML. When only policy preview is enabled, legacy agreements link to the captured legacy policies instead of silently accepting replacement text. The legacy archive captures the actual January 1 source UI and identifies the original guest policy version; it is not a reconstruction of every earlier release.

`node scripts/generate-legal-archive.mjs` verifies the five immutable draft files and release manifest. It refuses to overwrite different archived bytes. Changes require a new release ID and matching source, archive and server manifest.

## Validation and adoption work

The full local suite passed with 2,327 tests passing, four skipped and no failures. Regression tests cover signup ownership, guest checkout, pending Host requests, frozen booking agreement copies and confirmation retry eligibility. Builds verify both the local QA mode and the Production guard. Database integration tests apply the new migrations to a local PostgreSQL-compatible test engine and exercise grants, immutability, atomic guest acceptance, Host binding and booking-copy capture before hold deletion. The final preview-only skip-link styling correction also passed the six focused generator checks. No remote database or real payment was used.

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
2. Verify delivery of the prepared retainable agreement copies and required booking/contact details. Define monitoring and manual resend for missing confirmations; the webhook change does not guarantee eventual email delivery. Reconcile remaining draft/legacy summaries when changing the effective version.
3. Obtain accounting review of GST/HST and digital-platform reporting, including seller information requirements. The policy does not implement a tax reporting workflow.
4. Assign support/privacy responsibility and implement retention/deletion procedures for guest records, financial history and sensitive Host documents.
5. Run hosted guest, registered Driver and Host acceptance tests in Recovery/Stripe Test, including stale release rejection, cancellations, partial refunds, retries and confirmation content. Set a final effective version and plan the coordinated database/application release. Preserve existing reservation terms.

Production activation requires a separate reviewed change; removing the QA restrictions is not part of this draft.
