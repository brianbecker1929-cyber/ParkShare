# Legal policy QA review — January 1, 2027

This branch prepares a replacement legal package for guest and registered Drivers, Hosts, and hourly, daily, weekly and monthly reservations. The release ID is `2027-01-01-draft`; it has no effective date and is not adopted for Production.

## Review copy

The isolated static review is at <https://parkshare-djtgghugy-eska-technologies.vercel.app/terms>. Its navigation covers Terms, Payments, Cancellations and Refunds, Safety and Liability, Privacy, and acceptance wording. It contains no booking, payment, sign-in or acceptance-submission service. The review deployment has no aliases and does not replace the existing QA application.

Rebuild its files with `node scripts/build-legal-review.mjs`, which writes to the sibling `static-legal-review` directory, or use `--json` for deployment-file input. The generator uses the checked-in policy archives and the actual agreement component. The static deployment's content security policy blocks network connections and form submission.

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

`20270101235000_qa_legal_policy_acceptance.sql` is prepared but has not been applied remotely. Apply it only to the isolated Recovery database before hosted acceptance testing. It creates private, service-only append-only acceptance records, validates archived release hashes, supports atomic guest creation plus acceptance, and links new Host applications to their acceptance receipt. Legacy guest creation and submitted Host application retries remain supported. Authenticated signups record a receipt after ownership and profile checks; unconfirmed signups accept again at their first protected booking or Host submission. Existing sign-in and booking management are not blanket-blocked by new terms.

Draft contracts link to exact versioned HTML. When only policy preview is enabled, legacy agreements link to the captured legacy policies instead of silently accepting replacement text. The legacy archive captures the actual January 1 source UI and identifies the original guest policy version; it is not a reconstruction of every earlier release.

`node scripts/generate-legal-archive.mjs` verifies the five immutable draft files and release manifest. It refuses to overwrite different archived bytes. Changes require a new release ID and matching source, archive and server manifest.

## Validation and adoption work

The full local suite passed with 2,287 tests passing, four skipped and no failures before the final acceptance edge-case fixes. Focused regression tests cover the additional signup and pending Host receipt paths. Builds verify both the local QA mode and the Production guard. Database integration tests apply the new migration to a local PostgreSQL-compatible test engine and exercise grants, immutability, atomic guest acceptance and Host binding. No remote database or real payment was used.

Before adopting a final release:

1. Complete Canadian legal review of consumer disclosures, the liability cap and exclusions, indemnities, parking permission language, omitted mailing address and guest-name requirements. The fee-based liability cap ordinarily leaves Hosts at CAD $100 because Drivers pay the service fee.
2. Deliver a retainable accepted agreement and required booking/contact details in confirmations. A private audit receipt alone is not the customer copy. Reconcile conflicting legacy summaries when changing the effective version.
3. Obtain accounting review of GST/HST and digital-platform reporting, including seller information requirements. The policy does not implement a tax reporting workflow.
4. Assign support/privacy responsibility and implement retention/deletion procedures for guest records, financial history and sensitive Host documents.
5. Run hosted guest, registered Driver and Host acceptance tests in Recovery/Stripe Test, including stale release rejection, cancellations, partial refunds, retries and confirmation content. Set a final effective version and plan the coordinated database/application release. Preserve existing reservation terms.

Production activation requires a separate reviewed change; removing the QA restrictions is not part of this draft.
