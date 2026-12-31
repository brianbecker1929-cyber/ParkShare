# New Host booking verification

This verification covers a fresh Host with no saved Stripe connection, a newly
approved driveway, and hourly, daily, weekly and calendar-month bookings for
registered Drivers and guests. It adds test coverage; it changes no application
code, Production settings, listings or payment data.

## Evidence boundaries

The fresh-Host tests run the application handlers and database rules in a
disposable local database, with explicit simulated Stripe, Auth-service, object
storage and email boundaries. They do not create a real Stripe account, accept
Stripe terms, verify a person's identity or bank account, send email, or charge a
card. These results must not be described as a newly completed hosted Stripe
onboarding or Live payment.

Earlier hosted QA acceptance separately completed real Stripe **Test-mode**
payments for guest hourly, daily, weekly and monthly bookings (PK-179–182), paid
and free extensions, eligible refunds and delivered receipts. Those payments
used an existing temporary Host and ready Test connected account. They establish
provider/payment evidence for the payment path, rather than fresh-Host onboarding
evidence.

The tested application source is the tree deployed by merge
`1fc3e0a00fa4cdbbc04d7e51b924f5c840257f6e`. GitHub comparison with the local
reviewed head `ae42b37718187e7367542181a9f7f7687401c15e` reports zero changed
files. The test additions are kept on a separate branch.

## Fresh Stripe connection contracts

`test/new-host-stripe-onboarding.test.js` executes the current onboarding and
status handlers with controlled adapters. It checks:

- A verified application session and authoritative Host profile are required.
- A Host without a Stripe connection creates the existing integration's Canadian
  connected-account configuration, persists its owner link, and receives only a
  trusted-origin onboarding link.
- Request-body identifiers and guest cookies cannot select another Host.
- Incomplete Stripe states remain unready. A simulated ready response refreshes
  the correct Host's cached status.
- Repeated sequential requests reuse the saved account. Creation, link,
  persistence and status-read failures do not issue successful onboarding access.
- Missing redirect configuration and wrong HTTP methods fail before resource
  creation.

These tests do not assert cross-request account-creation idempotency, real key
permissions, or successful bank/identity verification. The current readiness
refresh also does not independently validate a failed cache write; staff approval
and payment recheck current Stripe readiness separately.

## Booking integration coverage

`test/new-host-booking-integration.test.js` connects fresh registration, Stripe
readiness, ownership application approval, publication and eight booking cases
inside the disposable database. The new driveway must retain all four configured
rates; a rate does not override its availability calendar. Long bookings require
continuous availability for the selected interval.

Guest cases must preserve the email/vehicle and one-reservation authorization
scope without adding Auth users or profiles. Registered cases retain their
registered participant. Accepted quotes, the 15% service fee, connected-account
routing and duplicate-settlement protection remain server-owned.

The same new driveway is used for all eight cases below, once per registered
Driver and once per guest. Amounts are simulated CAD test values.

| Booking length | Parking | Service fee | Total |
| --- | ---: | ---: | ---: |
| One hour | $12.00 | $1.80 | $13.80 |
| One day (24 hours) | $20.00 | $3.00 | $23.00 |
| One week (168 hours) | $80.00 | $12.00 | $92.00 |
| One calendar month (January 15 to February 15, 744 hours) | $200.00 | $30.00 | $230.00 |

The final isolated state contains one newly published driveway, eight bookings,
four private guest participants, zero guest Auth/profile accounts and zero holds.
Changing the Host's rates afterward leaves all eight accepted quotes unchanged.

The integration executes the checkout handler and internal payment-settlement
service/RPC. It constructs the settlement row in the test; it does not exercise
the external webhook HTTP signature or its row-building layer. Existing webhook
tests and the earlier hosted Test payments provide that separate evidence.

Run the added tests with:

```sh
node --test --test-concurrency=1 test/new-host-stripe-onboarding.test.js test/new-host-booking-integration.test.js
```

The combined independent local run passed **24 tests**, with **zero failures or
skips**. Broader existing onboarding, ownership, pricing, guest and privacy tests
also passed. Fresh-Host provider boundaries remain simulated as described above.

## First genuine Host verification

1. The property owner signs up through the Host flow using their own email and
   completes the account's email confirmation and applicable terms.
2. The Host completes Stripe-hosted onboarding using their true identity,
   business and bank details. A return URL by itself does not establish readiness.
3. The Host supplies their own property's ownership evidence, photos, rentable
   spaces, availability and selected rates. Authorized staff reviews the
   application. Publication requires confirmed Auth and current Stripe readiness.
4. Verify public availability and all four quotes, signed-in and guest checkout,
   signed webhook settlement, Host/Driver receipts and the platform fee. Any
   real payment or refund needs separate authorization with a specified amount.

Until a genuine Host completes these steps, the result is technical test
verification, not certification that a particular person can receive Live
payments. Existing temporary Production listings are not used as substitutes
for a genuine Host's verification.
