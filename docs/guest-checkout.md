# Guest checkout

Scope: allow signed-out visitors to browse the existing public parking map/list, select a listing and period, enter an email and complete booking vehicle, and pay through the existing Stripe Checkout integration. No driveway-specific QR work is included. Account creation, guest messaging, reviews and conversion of old guest reservations into account history are outside this change.

## Customer flow

1. Find Parking remains public; no account is needed for map, search or price comparison.
2. Open a bookable driveway, choose an available spot, and select **Continue as guest**. Sign-in remains available separately.
3. Supply an email, vehicle make/model/colour/plate, and booking-terms acknowledgment. Vehicle body type is optional. No account name, phone, password or Supabase registration is required.
4. Review the exact interval, saved tariff, cancellation terms and total including the existing 15% fee, then pay through Stripe.
5. Return to `/guest-booking`. The page shows pending payment until the signed webhook has applied the reservation. Return query parameters never establish success.
6. The Driver's confirmation/reminder/refund emails link to the guest reservation using a private URL fragment. The page exchanges this capability for a secure cookie and removes the fragment before further requests. Guests can read their reservation, review/purchase eligible additional time, request cancellation under accepted terms, or contact support without signing up.

The page separately handles unpaid initial and additional-time checkouts. Releasing either is explicit and uses the existing server/Stripe termination checks before inventory is freed.

## Identity and access

- `parkshare_private.booking_participants` stores reservation principals. Registered participant UUIDs remain equal to their existing profile IDs; a profile INSERT trigger creates future registered participants. Guest principals are separate UUIDs and create no `auth.users` or public profile rows.
- Five renter foreign keys now reference participants, retaining each original delete action. Existing monetary rows, accepted quotes and booking IDs are untouched.
- One guest principal is bound to one initial checkout/reservation. Its capability can authorize only the same reservation and eligible extensions. It cannot become a second unrelated booking, a registered Supabase session, staff access, messaging or a profile.
- The participant/contact and attempt tables have RLS enabled and no PUBLIC/anon/authenticated grants. New public RPCs are service-role-only.
- Guest access uses signed, versioned, expiring capabilities bound to database/project/environment. The cookie is `__Host-parkshare_guest`, Secure, HttpOnly, SameSite=Lax and Path=/, with no Domain attribute. POSTs require a matching same-origin Origin header.
- A supplied Authorization header always takes precedence; an invalid registered token never silently falls back to a guest cookie.
- Guest identity creation is throttled transactionally by digests of trusted client IP and normalized email, in addition to existing renter hold quotas. The platform's trusted forwarding header is used only on Vercel.
- An email management capability never enters Stripe metadata, a query string, Host notifications, browser storage or application logs. Host notification payloads do not receive Driver capabilities.
- Existing quote/availability/hold, Host verification, currency, application-fee, idempotency, refund and signed-webhook checks remain authoritative. Payment and guest management stay on the trusted canonical app origin so a host-only cookie survives the Stripe return.

## Configuration and rollout

New guest checkout is **disabled by default**. This branch does not launch it on Production.

Required server configuration:

- `GUEST_BOOKING_SECRET`: a dedicated high-entropy server secret of at least 32 bytes, separate from Stripe keys and webhook secrets. Never expose it using a `VITE_` prefix. Use different secrets in isolated test and Production environments.
- `GUEST_CHECKOUT_ENABLED=true`: enables new guest checkouts only after the schema is installed and the intended test/live environment is verified.
- Existing trusted `APP_URL`, Supabase, Stripe, signing and email settings remain required. The browser must enter guest checkout on that exact canonical origin.

The guest QA branch uses `https://parkshare-qa-git-feat-guest-checkout-20261231-eska-technologies.vercel.app` and a dedicated `GUEST_QA_WEBHOOK_SECRET`. Its guard requires the QA project, Preview, Recovery database and Stripe Test key. Other branches retain `STRIPE_WEBHOOK_SECRET`; the frozen Recovery alias and shared signing key are unchanged.

Apply `supabase/migrations/20261231142427_guest_booking_participants.sql` after both multi-rate/cancellation migrations. The guest participant resolver is used for registered webhook/email contact resolution too, so the schema must precede publication even when new guest checkout is disabled.

The migration briefly locks Auth and profile tables during its atomic backfill, trigger and foreign-key handover. Concurrent signups wait for that transaction; lock/statement timeouts abort the transaction if the database is busy. Include this step in the database release window before publishing the app.

Test in an isolated database with synthetic records and Stripe Test configuration before any requested Live release. Do not point test callbacks or keys at Production. No Production database/provider mutation is included in the development work.

Rollback new entry by disabling `GUEST_CHECKOUT_ENABLED`; retain the schema and signing secret so existing paid guest reservations remain manageable. Do not drop guest identities or retarget their foreign keys to profiles after guest financial records exist. Capability revocation/version changes must not erase financial/contact history needed for receipts.

## Verification

Automated tests cover actual public-map/discovery components, guest form/payment rendering, API authorization, quota/CSRF/expiry/revocation fences, signed webhook settlement, guest email privacy, pending/rejected display, additional-time review, stale callbacks and registered-flow regressions.

The guest migration suite runs against native PostgreSQL through `TEST_DATABASE_URL` in the existing Node 24/22 CI jobs and uses PGlite for local execution when native PostgreSQL is unavailable. It verifies legacy preservation, exact FK/delete behavior, no Auth/profile guest creation, service-only grants, transactional quotas, accepted prices, payment/free extension replay and one-reservation scope.

An automated test result is not evidence of a newly completed real-money payment or inbox delivery. Record hosted Stripe Test acceptance separately before publication.
