-- Multi-rate integration, additive and rehearsed before any hosted application.
-- Existing booking amounts and legacy tariffs are not reconstructed or changed.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
CREATE SCHEMA IF NOT EXISTS parkshare_private;

CREATE OR REPLACE FUNCTION parkshare_private.parking_tariff_valid(t jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE unit text; cents numeric; enabled integer:=0;
BEGIN
 IF t IS NULL OR jsonb_typeof(t)<>'object' OR t->>'version' IS DISTINCT FROM '1' OR t->>'currency' IS DISTINCT FROM 'cad'
 OR t->>'serviceFeeBasisPoints' IS DISTINCT FROM '1500' OR jsonb_typeof(t->'rates')<>'object'
 OR (SELECT count(*) FROM jsonb_object_keys(t->'rates'))<>4 THEN RETURN false; END IF;
 FOREACH unit IN ARRAY ARRAY['hourly','daily','weekly','monthly'] LOOP
  IF NOT (t->'rates' ? unit) THEN RETURN false; END IF;
  IF t->'rates'->unit <> 'null'::jsonb THEN
   IF jsonb_typeof(t->'rates'->unit)<>'number' THEN RETURN false; END IF;
   cents:=(t->'rates'->>unit)::numeric;
   IF cents<>trunc(cents) OR cents<100 OR cents>9007199254740991 THEN RETURN false; END IF;
   enabled:=enabled+1;
  END IF;
 END LOOP;
 RETURN enabled>0;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $fn$;

CREATE OR REPLACE FUNCTION parkshare_private.parking_quote_valid(q jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE subtotal numeric; fee numeric; total numeric; hours numeric;
BEGIN
 IF q IS NULL OR jsonb_typeof(q)<>'object' OR q->>'pricingVersion' IS DISTINCT FROM '1' OR q->>'currency' IS DISTINCT FROM 'cad'
 OR NOT parkshare_private.parking_tariff_valid(q->'tariff') OR jsonb_typeof(q->'breakdown')<>'array'
 OR nullif(q->>'timeZone','') IS NULL THEN RETURN false; END IF;
 subtotal:=(q->>'subtotalCents')::numeric; fee:=(q->>'serviceFeeCents')::numeric;
 total:=(q->>'totalCents')::numeric; hours:=(q->>'hours')::numeric;
 IF subtotal IS NULL OR fee IS NULL OR total IS NULL OR hours IS NULL THEN RETURN false; END IF;
 RETURN coalesce(subtotal>=100 AND subtotal=trunc(subtotal) AND fee=round(subtotal*0.15) AND total=subtotal+fee
 AND total<=99999999 AND hours>=1 AND hours<=745 AND hours*4=trunc(hours*4)
 AND (q->>'endsAt')::timestamptz-(q->>'startsAt')::timestamptz=(hours::text||' hours')::interval,false);
EXCEPTION WHEN OTHERS THEN RETURN false;
END $fn$;

ALTER TABLE public.listings ADD COLUMN pricing_tariff jsonb;
UPDATE public.listings SET pricing_tariff=jsonb_build_object('version',1,'currency','cad','serviceFeeBasisPoints',1500,
 'rates',jsonb_build_object('hourly',round(price*100),'daily',null,'weekly',null,'monthly',null));
ALTER TABLE public.listings ADD CONSTRAINT listings_parking_tariff_valid CHECK(parkshare_private.parking_tariff_valid(pricing_tariff));

CREATE OR REPLACE FUNCTION parkshare_private.normalize_listing_pricing()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF NEW.pricing_tariff IS NULL THEN
  NEW.pricing_tariff:=jsonb_build_object('version',1,'currency','cad','serviceFeeBasisPoints',1500,
   'rates',jsonb_build_object('hourly',round(NEW.price*100),'daily',null,'weekly',null,'monthly',null));
 ELSIF TG_OP='UPDATE' AND NEW.pricing_tariff IS NOT DISTINCT FROM OLD.pricing_tariff AND NEW.price IS DISTINCT FROM OLD.price THEN
  IF NEW.pricing_tariff->'rates'->'daily'='null'::jsonb AND NEW.pricing_tariff->'rates'->'weekly'='null'::jsonb
   AND NEW.pricing_tariff->'rates'->'monthly'='null'::jsonb AND NEW.pricing_tariff->'rates'->'hourly'<>'null'::jsonb THEN
   NEW.pricing_tariff:=jsonb_set(NEW.pricing_tariff,'{rates,hourly}',to_jsonb(round(NEW.price*100)));
  ELSE RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Use the pricing options panel to edit these rates'; END IF;
 END IF;
 IF NOT parkshare_private.parking_tariff_valid(NEW.pricing_tariff) THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Enable at least one valid parking price'; END IF;
 NEW.price:=coalesce((NEW.pricing_tariff->'rates'->>'hourly')::numeric,(NEW.pricing_tariff->'rates'->>'daily')::numeric,
  (NEW.pricing_tariff->'rates'->>'weekly')::numeric,(NEW.pricing_tariff->'rates'->>'monthly')::numeric)/100;
 RETURN NEW;
END $fn$;
CREATE TRIGGER zz_normalize_listing_pricing BEFORE INSERT OR UPDATE ON public.listings
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.normalize_listing_pricing();

ALTER TABLE public.booking_holds ADD COLUMN pricing_quote jsonb;
ALTER TABLE public.bookings ADD COLUMN pricing_quote jsonb, ADD COLUMN accepted_pricing_quote jsonb,
 ADD COLUMN cancellation_policy_version text;
ALTER TABLE public.pending_booking_extensions ADD COLUMN pricing_quote jsonb, ADD COLUMN previous_pricing_quote jsonb;
ALTER TABLE public.booking_extensions ADD COLUMN pricing_quote jsonb;
ALTER TABLE public.booking_holds ADD CONSTRAINT holds_parking_quote_valid CHECK(pricing_quote IS NULL OR parkshare_private.parking_quote_valid(pricing_quote));
ALTER TABLE public.bookings ADD CONSTRAINT bookings_parking_quote_valid CHECK(pricing_quote IS NULL OR parkshare_private.parking_quote_valid(pricing_quote));
ALTER TABLE public.bookings ADD CONSTRAINT bookings_accepted_quote_valid CHECK(accepted_pricing_quote IS NULL OR parkshare_private.parking_quote_valid(accepted_pricing_quote));

CREATE FUNCTION parkshare_private.preserve_accepted_parking_price()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF NEW.accepted_pricing_quote IS DISTINCT FROM OLD.accepted_pricing_quote
 OR NEW.cancellation_policy_version IS DISTINCT FROM OLD.cancellation_policy_version THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='The accepted booking price and cancellation policy are immutable'; END IF;
 IF NEW.pricing_quote IS DISTINCT FROM OLD.pricing_quote THEN
  IF current_user NOT IN ('postgres','service_role','supabase_admin')
  OR OLD.pricing_quote IS NULL OR NEW.pricing_quote IS NULL
  OR NEW.pricing_quote->'tariff' IS DISTINCT FROM OLD.pricing_quote->'tariff'
  OR NEW.pricing_quote->>'startsAt' IS DISTINCT FROM OLD.pricing_quote->>'startsAt'
  OR (NEW.pricing_quote->>'hours')::numeric IS DISTINCT FROM NEW.hours
  OR (NEW.pricing_quote->>'totalCents')::numeric < (OLD.pricing_quote->>'totalCents')::numeric THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Only a validated extension may update the current quote'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER preserve_accepted_parking_price BEFORE UPDATE ON public.bookings
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.preserve_accepted_parking_price();
REVOKE ALL ON FUNCTION parkshare_private.preserve_accepted_parking_price() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION parkshare_private.preserve_accepted_parking_price() TO service_role;

CREATE OR REPLACE FUNCTION parkshare_private.assert_parking_quote_transition(current_quote jsonb,previous_quote jsonb,next_quote jsonb,
 ends_at timestamptz,total_delta integer,fee_delta integer)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF current_quote IS NULL OR current_quote IS DISTINCT FROM previous_quote
 OR NOT parkshare_private.parking_quote_valid(next_quote)
 OR next_quote->'tariff' IS DISTINCT FROM current_quote->'tariff'
 OR next_quote->>'startsAt' IS DISTINCT FROM current_quote->>'startsAt'
 OR next_quote->>'timeZone' IS DISTINCT FROM current_quote->>'timeZone'
 OR (next_quote->>'endsAt')::timestamptz IS DISTINCT FROM ends_at
 OR (next_quote->>'endsAt')::timestamptz <= (current_quote->>'endsAt')::timestamptz
 OR (next_quote->>'totalCents')::integer-(current_quote->>'totalCents')::integer IS DISTINCT FROM total_delta
 OR (next_quote->>'serviceFeeCents')::integer-(current_quote->>'serviceFeeCents')::integer IS DISTINCT FROM fee_delta
 OR total_delta<0 OR fee_delta<0 THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='The accepted parking quote changed'; END IF;
END $fn$;

CREATE OR REPLACE FUNCTION public.settle_initial_booking_checkout(p_hold_id uuid, p_booking jsonb, p_payment_reversed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 b public.bookings%ROWTYPE;
 existing public.bookings%ROWTYPE;
 h public.booking_holds%ROWTYPE;
 listing bigint;
 capacity integer;
 host uuid;
 starts timestamptz;
 intended tstzrange;
 rejected boolean:=false;
 reason text;
BEGIN
 IF jsonb_typeof(p_booking) IS DISTINCT FROM 'object' OR p_payment_reversed IS NULL OR p_hold_id IS NULL
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid checkout settlement'; END IF;
 b:=jsonb_populate_record(NULL::public.bookings,p_booking);
 IF b.id IS NOT NULL OR b.listing_id IS NULL OR b.renter_id IS NULL OR b.paid_at IS NULL
 OR b.stripe_checkout_session_id IS NULL OR b.stripe_checkout_session_id !~ '^cs_[A-Za-z0-9_]+$'
 OR b.stripe_payment_intent_id IS NULL OR b.stripe_payment_intent_id !~ '^pi_[A-Za-z0-9_]+$'
 OR b.stripe_charge_id IS NULL OR b.stripe_charge_id !~ '^ch_[A-Za-z0-9_]+$'
 OR b.stripe_connected_account_id IS NULL OR b.stripe_connected_account_id !~ '^acct_[A-Za-z0-9_]+$'
 OR b.total IS NULL OR b.total<0.5 OR b.subtotal IS NULL OR b.service_fee IS NULL
 OR b.subtotal<0 OR b.service_fee<0 OR b.total<>b.subtotal+b.service_fee
 OR b.total*100<>trunc(b.total*100) OR b.subtotal*100<>trunc(b.subtotal*100) OR b.service_fee*100<>trunc(b.service_fee*100)
 OR b.hours IS NULL OR b.hours<=0 OR b.hours>745 OR b.hours*4<>trunc(b.hours*4)
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid registered booking payment'; END IF;
 SELECT x.listing_id INTO listing FROM public.booking_holds x WHERE x.id=p_hold_id;
 listing:=coalesce(listing,b.listing_id);
 -- Same listing lock as reservation/extension RPCs, then own hold row lock.
 PERFORM pg_catalog.pg_advisory_xact_lock(listing);
 SELECT * INTO existing FROM public.bookings x WHERE x.stripe_checkout_session_id=b.stripe_checkout_session_id;
 IF FOUND THEN
  IF existing.listing_id IS DISTINCT FROM b.listing_id OR existing.renter_id IS DISTINCT FROM b.renter_id
   OR existing.stripe_payment_intent_id IS DISTINCT FROM b.stripe_payment_intent_id
   OR existing.stripe_charge_id IS DISTINCT FROM b.stripe_charge_id
   OR existing.stripe_connected_account_id IS DISTINCT FROM b.stripe_connected_account_id
   OR existing.total IS DISTINCT FROM b.total
  THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Checkout payment identity changed'; END IF;
  RETURN jsonb_build_object('applied',false,'refund_required',existing.application_state='rejected','booking',to_jsonb(existing));
 END IF;
 SELECT * INTO h FROM public.booking_holds x WHERE x.id=p_hold_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Registered booking hold missing'; END IF;
 IF h.listing_id IS DISTINCT FROM listing OR h.listing_id IS DISTINCT FROM b.listing_id
 OR h.renter_id IS DISTINCT FROM b.renter_id
 OR h.stripe_checkout_session_id IS DISTINCT FROM b.stripe_checkout_session_id
 OR h.expected_connected_account_id IS DISTINCT FROM b.stripe_connected_account_id
 OR h.expected_total_cents IS DISTINCT FROM (b.total*100)::integer
 OR h.checkout_metadata IS NULL
 OR (h.checkout_metadata->>'hold_id') IS DISTINCT FROM h.id::text
 OR (h.checkout_metadata->>'listing_id') IS DISTINCT FROM b.listing_id::text
 OR (h.checkout_metadata->>'renter_id') IS DISTINCT FROM b.renter_id::text
 OR (h.checkout_metadata->>'connected_account_id') IS DISTINCT FROM b.stripe_connected_account_id
 OR (h.checkout_metadata->>'total_cents')::numeric IS DISTINCT FROM b.total*100
 OR (h.checkout_metadata->>'subtotal_cents')::numeric IS DISTINCT FROM b.subtotal*100
 OR (h.checkout_metadata->>'service_fee_cents')::numeric IS DISTINCT FROM b.service_fee*100
 OR (h.checkout_metadata->>'hours')::numeric IS DISTINCT FROM b.hours
 OR h.ends_at-h.starts_at IS DISTINCT FROM (b.hours::text||' hours')::interval
 OR nullif(upper(trim(h.spot_label)),'') IS DISTINCT FROM nullif(upper(trim(b.spot_label)),'')
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Registered booking hold snapshot mismatch'; END IF;
 IF h.pricing_quote IS NOT NULL THEN
  IF NOT parkshare_private.parking_quote_valid(h.pricing_quote)
    OR (h.pricing_quote->>'startsAt')::timestamptz IS DISTINCT FROM h.starts_at
    OR (h.pricing_quote->>'endsAt')::timestamptz IS DISTINCT FROM h.ends_at
    OR (h.pricing_quote->>'totalCents')::numeric IS DISTINCT FROM b.total*100
    OR (h.pricing_quote->>'subtotalCents')::numeric IS DISTINCT FROM b.subtotal*100
    OR (h.pricing_quote->>'serviceFeeCents')::numeric IS DISTINCT FROM b.service_fee*100
  THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Registered parking quote mismatch'; END IF;
  IF NOT parkshare_private.parking_quote_valid(b.pricing_quote)
   OR b.pricing_quote->'tariff' IS DISTINCT FROM h.pricing_quote->'tariff'
   OR (b.pricing_quote->>'totalCents')::numeric IS DISTINCT FROM b.total*100
   OR (b.pricing_quote->>'subtotalCents')::numeric IS DISTINCT FROM b.subtotal*100
   OR (b.pricing_quote->>'serviceFeeCents')::numeric IS DISTINCT FROM b.service_fee*100
   OR (b.pricing_quote->>'startsAt')::timestamptz IS DISTINCT FROM coalesce(b.scheduled_starts_at,b.paid_at)
   OR (b.pricing_quote->>'hours')::numeric IS DISTINCT FROM b.hours
  THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Accepted booking quote mismatch'; END IF;
  b.accepted_pricing_quote:=b.pricing_quote;
  b.cancellation_policy_version:='scheduled-full-refund-1h-v1';
 END IF;
 SELECT greatest(coalesce(l.spaces,1),1),l.host_id INTO capacity,host FROM public.listings l WHERE l.id=listing;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Listing missing'; END IF;
 IF h.checkout_metadata->>'host_id' IS DISTINCT FROM host::text
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Booking Host changed'; END IF;
 IF b.scheduled_starts_at IS NOT NULL AND b.scheduled_starts_at IS DISTINCT FROM h.starts_at
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Scheduled booking differs from held instant'; END IF;
 starts:=coalesce(b.scheduled_starts_at,CASE WHEN b.booking_date IS NOT NULL AND b.start_hour IS NOT NULL
  THEN (b.booking_date::date+(b.start_hour::text||' hours')::interval) AT TIME ZONE 'UTC' ELSE b.paid_at END);
 intended:=tstzrange(starts,starts+(b.hours::text||' hours')::interval,'[)');
 rejected:=p_payment_reversed;
 IF rejected THEN reason:='payment_reversed'; END IF;
 IF NOT rejected AND (
   (SELECT count(*) FROM public.bookings x WHERE x.listing_id=listing AND x.status='confirmed' AND x.session_range && intended)
   +(SELECT count(*) FROM public.booking_holds x WHERE x.listing_id=listing AND x.id<>h.id AND x.expires_at>now()
     AND x.starts_at<upper(intended) AND x.ends_at>lower(intended))>=capacity
   OR nullif(trim(b.spot_label),'') IS NOT NULL AND (
    EXISTS(SELECT 1 FROM public.bookings x WHERE x.listing_id=listing AND x.status='confirmed'
     AND upper(trim(x.spot_label))=upper(trim(b.spot_label)) AND x.session_range && intended)
    OR EXISTS(SELECT 1 FROM public.booking_holds x WHERE x.listing_id=listing AND x.id<>h.id AND x.expires_at>now()
     AND upper(trim(x.spot_label))=upper(trim(b.spot_label)) AND x.starts_at<upper(intended) AND x.ends_at>lower(intended))
   )) THEN rejected:=true; reason:='booking_conflict'; END IF;
 LOOP
  BEGIN
   INSERT INTO public.bookings(
    listing_id,renter_id,hours,total,subtotal,service_fee,status,stripe_checkout_session_id,
    stripe_payment_intent_id,stripe_charge_id,stripe_connected_account_id,spot_label,
    booking_date,scheduled_starts_at,property_time_zone,start_hour,end_hour,
    vehicle_profile_id,vehicle_type,vehicle_make,vehicle_model,vehicle_colour,license_plate,
    event_id,event_name,event_category,event_venue_name,event_address,event_lat,event_lng,
    event_starts_at,event_ends_at,event_timezone,event_source,event_source_url,event_access_notes,event_closure_notice,
    paid_at,application_state,checkout_rejection_reason,pricing_quote,accepted_pricing_quote,cancellation_policy_version)
   VALUES(b.listing_id,b.renter_id,b.hours,b.total,b.subtotal,b.service_fee,
    CASE WHEN rejected THEN 'payment_failed' ELSE 'confirmed' END,b.stripe_checkout_session_id,
    b.stripe_payment_intent_id,b.stripe_charge_id,b.stripe_connected_account_id,b.spot_label,
    b.booking_date,b.scheduled_starts_at,b.property_time_zone,b.start_hour,b.end_hour,
    b.vehicle_profile_id,b.vehicle_type,b.vehicle_make,b.vehicle_model,b.vehicle_colour,b.license_plate,
    b.event_id,b.event_name,b.event_category,b.event_venue_name,b.event_address,b.event_lat,b.event_lng,
    b.event_starts_at,b.event_ends_at,b.event_timezone,b.event_source,b.event_source_url,b.event_access_notes,b.event_closure_notice,
    b.paid_at,CASE WHEN rejected THEN 'rejected' ELSE 'applied' END,reason,b.pricing_quote,b.accepted_pricing_quote,b.cancellation_policy_version) RETURNING * INTO b;
   EXIT;
  EXCEPTION WHEN exclusion_violation THEN
   IF rejected THEN RAISE; END IF;
   rejected:=true; reason:='booking_conflict';
  END;
 END LOOP;
 DELETE FROM public.booking_holds x WHERE x.id=h.id AND x.stripe_checkout_session_id=b.stripe_checkout_session_id;
 RETURN jsonb_build_object('applied',NOT rejected,'refund_required',rejected,'booking',to_jsonb(b));
END;
$function$;


CREATE OR REPLACE FUNCTION public.apply_paid_booking_extension(p_checkout_session_id text, p_booking_id bigint, p_renter_id uuid, p_added_hours numeric, p_expected_total_cents integer, p_payment_intent_id text, p_charge_id text, p_connected_account_id text, p_paid_at timestamp with time zone)
 RETURNS TABLE(applied boolean, resulting_hours numeric)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 p public.pending_booking_extensions%ROWTYPE;
 b public.bookings%ROWTYPE;
 e public.booking_extensions%ROWTYPE;
 v_own_hold public.booking_holds%ROWTYPE;
 v_listing_id bigint;
 v_capacity int;
 v_old_end timestamptz;
 v_new_end timestamptz;
 v_range tstzrange;
 v_spot text;
 v_other_bookings bigint;
 v_other_holds bigint;
BEGIN
 IF nullif(p_checkout_session_id,'') IS NULL
 OR nullif(p_payment_intent_id,'') IS NULL
 OR nullif(p_connected_account_id,'') IS NULL
 OR p_paid_at IS NULL OR p_booking_id IS NULL OR p_renter_id IS NULL
 OR p_expected_total_cents IS NULL OR p_expected_total_cents < 50
 OR p_added_hours IS NULL OR p_added_hours <= 0 OR p_added_hours > 24
 OR (p_added_hours * 4) <> trunc(p_added_hours * 4)
 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid extension parameters'; END IF;

 SELECT * INTO p FROM public.pending_booking_extensions x
 WHERE x.stripe_checkout_session_id=p_checkout_session_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='Registered extension missing'; END IF;
 IF p.booking_id <> p_booking_id OR p.renter_id <> p_renter_id
 OR p.added_hours <> p_added_hours
 OR p.expected_total_cents <> p_expected_total_cents
 OR p.expected_connected_account_id <> p_connected_account_id
 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Trusted extension snapshot mismatch'; END IF;

 SELECT x.listing_id INTO v_listing_id FROM public.bookings x WHERE x.id=p_booking_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='Booking missing'; END IF;
 -- Same listing-scoped lock used by create_booking_hold.
 PERFORM pg_catalog.pg_advisory_xact_lock(v_listing_id);
 SELECT * INTO b FROM public.bookings x WHERE x.id=p_booking_id FOR UPDATE;
 IF NOT FOUND OR b.listing_id<>v_listing_id OR b.renter_id<>p_renter_id
 OR b.stripe_connected_account_id IS DISTINCT FROM p_connected_account_id
 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Booking identity mismatch'; END IF;

 -- Idempotency is safe: earlier insert and hours update committed together.
 SELECT * INTO e FROM public.booking_extensions x
 WHERE x.stripe_checkout_session_id=p_checkout_session_id;
 IF FOUND THEN
   IF e.booking_id<>p_booking_id
   OR e.stripe_payment_intent_id IS DISTINCT FROM p_payment_intent_id
   OR e.stripe_connected_account_id IS DISTINCT FROM p_connected_account_id
   THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Extension identity conflict'; END IF;
   RETURN QUERY SELECT false,b.hours; RETURN;
 END IF;
 IF b.status <> 'confirmed' OR b.session_range IS NULL
 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Reconcile paid extension manually: booking no longer confirmed'; END IF;

 v_old_end:=upper(b.session_range);
 v_new_end:=v_old_end+(p_added_hours::text||' hours')::interval;
 v_range:=tstzrange(v_old_end,v_new_end,'[)');
 IF p.pricing_quote IS NOT NULL THEN
  PERFORM parkshare_private.assert_parking_quote_transition(b.pricing_quote,p.previous_pricing_quote,p.pricing_quote,
   v_new_end,p_expected_total_cents,p.expected_service_fee_cents);
 END IF;
 v_spot:=nullif(upper(trim(b.spot_label)),'');
 -- Checkout must already have reserved the EXACT extension interval.
 -- Never trust checkout metadata or a standalone Driver-provided hold ID.
 IF p.hold_id IS NULL THEN
  RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Registered extension is missing its reserved hold';
 END IF;
 SELECT * INTO v_own_hold FROM public.booking_holds x WHERE x.id=p.hold_id FOR UPDATE;
 IF NOT FOUND OR v_own_hold.listing_id IS DISTINCT FROM v_listing_id
  OR v_own_hold.renter_id IS DISTINCT FROM p_renter_id
  OR v_own_hold.stripe_checkout_session_id IS DISTINCT FROM p_checkout_session_id
  OR v_own_hold.starts_at IS DISTINCT FROM v_old_end
  OR v_own_hold.ends_at IS DISTINCT FROM v_new_end
  OR nullif(upper(trim(v_own_hold.spot_label)),'') IS DISTINCT FROM v_spot
 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Registered extension hold does not match booking and Checkout'; END IF;
 SELECT greatest(coalesce(l.spaces,1),1) INTO v_capacity FROM public.listings l WHERE l.id=v_listing_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='Listing missing'; END IF;
 SELECT count(*) INTO v_other_bookings FROM (
  SELECT coalesce('spot:' || nullif(upper(trim(x.spot_label)), ''), 'booking:' || x.id::text) AS inventory_key
  FROM public.bookings x WHERE x.listing_id=v_listing_id AND x.id<>p_booking_id
   AND x.status='confirmed' AND x.session_range && v_range
  UNION
  SELECT coalesce('spot:' || nullif(upper(trim(h.spot_label)), ''), 'hold:' || h.id::text)
  FROM public.booking_holds h WHERE h.listing_id=v_listing_id AND h.expires_at>now()
   AND h.id<>p.hold_id AND h.starts_at<v_new_end AND h.ends_at>v_old_end
 ) occupied_spots;
 v_other_holds := 0;
 IF v_other_bookings+v_other_holds>=v_capacity
 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Reconcile paid extension manually: capacity conflict'; END IF;
 IF v_spot IS NOT NULL AND (
 EXISTS (SELECT 1 FROM public.bookings x WHERE x.listing_id=v_listing_id
  AND x.id<>p_booking_id AND x.status='confirmed'
  AND upper(trim(x.spot_label))=v_spot AND x.session_range && v_range)
 OR EXISTS (SELECT 1 FROM public.booking_holds h WHERE h.listing_id=v_listing_id
  AND h.id<>p.hold_id AND h.expires_at>now() AND upper(trim(h.spot_label))=v_spot
  AND h.starts_at<v_new_end AND h.ends_at>v_old_end)
 ) THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Reconcile paid extension manually: spot conflict'; END IF;

 INSERT INTO public.booking_extensions
 (booking_id,added_hours,added_amount,stripe_checkout_session_id,
  stripe_payment_intent_id,stripe_charge_id,stripe_connected_account_id,status,paid_at,pricing_quote)
 VALUES (p_booking_id,p_added_hours,p_expected_total_cents::numeric/100,
 p_checkout_session_id,p_payment_intent_id,p_charge_id,p_connected_account_id,'confirmed',p_paid_at,p.pricing_quote);

 -- Trigger recalculates session_range; existing EXCLUDE constraint rejects
 -- conflicting parking slots. Both writes roll back if either fails.
 UPDATE public.bookings x SET hours=x.hours+p_added_hours,pricing_quote=coalesce(p.pricing_quote,x.pricing_quote)
 WHERE x.id=p_booking_id AND x.status='confirmed';
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Reconcile paid extension manually: booking changed'; END IF;
 -- Releasing the checkout hold happens in the same atomic transaction as
 -- extending the booking: Stripe replay uses the extension audit row instead.
 DELETE FROM public.booking_holds x WHERE x.id=p.hold_id;
 RETURN QUERY SELECT true,b.hours+p_added_hours;
END;
$function$;


CREATE TABLE public.zero_cost_booking_extensions(
 renter_id uuid NOT NULL REFERENCES public.profiles(id),request_id uuid NOT NULL,
 booking_id bigint NOT NULL REFERENCES public.bookings(id),added_hours numeric NOT NULL CHECK(added_hours>0),
 resulting_hours numeric NOT NULL,quote jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(renter_id,request_id));
CREATE INDEX zero_cost_booking_extensions_booking_id_idx ON public.zero_cost_booking_extensions(booking_id);
ALTER TABLE public.zero_cost_booking_extensions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zero_cost_booking_extensions FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.zero_cost_booking_extensions TO service_role;

CREATE OR REPLACE FUNCTION public.apply_zero_cost_booking_extension(p_booking_id bigint,p_renter_id uuid,p_request_id uuid,p_previous_quote jsonb,p_quote jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE b public.bookings%rowtype; saved public.zero_cost_booking_extensions%rowtype;
 listing bigint; additional numeric; reserved record;
BEGIN
 IF p_request_id IS NULL OR p_renter_id IS NULL OR p_booking_id IS NULL THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Booking extension identity required'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(5118,hashtext(p_renter_id::text));
 SELECT * INTO saved FROM public.zero_cost_booking_extensions WHERE renter_id=p_renter_id AND request_id=p_request_id;
 IF FOUND THEN
  IF saved.booking_id IS DISTINCT FROM p_booking_id OR saved.quote IS DISTINCT FROM p_quote THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Extension request identity changed'; END IF;
  RETURN jsonb_build_object('applied',false,'hours',saved.resulting_hours);
 END IF;
 SELECT listing_id INTO listing FROM public.bookings WHERE id=p_booking_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Booking missing'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(listing);
 SELECT * INTO b FROM public.bookings WHERE id=p_booking_id FOR UPDATE;
 IF NOT FOUND OR b.listing_id IS DISTINCT FROM listing OR b.renter_id IS DISTINCT FROM p_renter_id
 OR b.status<>'confirmed' OR NOT(lower(b.session_range)<=now() AND now()<upper(b.session_range)) THEN
  RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Booking is not active or does not belong to Driver'; END IF;
 PERFORM parkshare_private.assert_parking_quote_transition(b.pricing_quote,p_previous_quote,p_quote,(p_quote->>'endsAt')::timestamptz,0,0);
 additional:=(p_quote->>'hours')::numeric-b.hours;
 IF additional<0.25 OR additional>24 OR additional*4<>trunc(additional*4) THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid additional time'; END IF;
 SELECT * INTO reserved FROM public.reserve_extension_checkout_hold(b.id,p_renter_id,additional,now()+interval '5 minutes');
 INSERT INTO public.booking_extensions(booking_id,added_hours,added_amount,status,paid_at,pricing_quote)
 VALUES(b.id,additional,0,'confirmed',now(),p_quote);
 UPDATE public.bookings SET hours=hours+additional,pricing_quote=p_quote WHERE id=b.id;
 DELETE FROM public.booking_holds WHERE id=reserved.hold_id;
 INSERT INTO public.zero_cost_booking_extensions(renter_id,request_id,booking_id,added_hours,resulting_hours,quote)
 VALUES(p_renter_id,p_request_id,b.id,additional,b.hours+additional,p_quote);
 RETURN jsonb_build_object('applied',true,'hours',b.hours+additional);
END $fn$;

REVOKE ALL ON FUNCTION public.apply_zero_cost_booking_extension(bigint,uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_zero_cost_booking_extension(bigint,uuid,uuid,jsonb,jsonb) TO service_role;
REVOKE ALL ON FUNCTION parkshare_private.parking_tariff_valid(jsonb),parkshare_private.parking_quote_valid(jsonb),
 parkshare_private.normalize_listing_pricing(),parkshare_private.assert_parking_quote_transition(jsonb,jsonb,jsonb,timestamptz,integer,integer)
 FROM PUBLIC,anon,authenticated;
-- Constraint predicates and owner edits require these pure, data-free checks.
GRANT USAGE ON SCHEMA parkshare_private TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION parkshare_private.parking_tariff_valid(jsonb),parkshare_private.parking_quote_valid(jsonb),
 parkshare_private.normalize_listing_pricing() TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION parkshare_private.assert_parking_quote_transition(jsonb,jsonb,jsonb,timestamptz,integer,integer) TO service_role;
create or replace function public.enforce_host_listing_approval() returns trigger language plpgsql set search_path='' as $fn$
declare application parkshare_private.host_listing_applications%rowtype;
begin
 if TG_OP='UPDATE' then
   if NEW.host_application_id is distinct from OLD.host_application_id or NEW.host_id is distinct from OLD.host_id then
     raise exception using errcode='P0071',message='Listing ownership and approval cannot be reassigned';
   end if;
   if OLD.host_application_id is not null and (NEW.address is distinct from OLD.address or NEW.lat is distinct from OLD.lat or NEW.lng is distinct from OLD.lng) then
     raise exception using errcode='P0071',message='Submit a new application to change an approved property location';
   end if;
   return NEW;
 end if;
 if NEW.host_application_id is null then raise exception using errcode='P0071',message='Staff approval is required before a new listing can go live';end if;
 select * into application from parkshare_private.host_listing_applications where id=NEW.host_application_id for update;
 if not found or application.status<>'approved' or application.reviewed_by is null or application.host_id<>NEW.host_id or application.listing_id is not null then
   raise exception using errcode='P0071',message='A matching staff-approved application is required';
 end if;
 if (select jsonb_object_agg(key,value) from jsonb_each(to_jsonb(NEW)) where (key='pricing_tariff' and application.listing_payload ? 'pricing_tariff') or key in ('host_id','title','address','price','description','features','spaces','photos','img','spots','availability','lat','lng','time_zone')) is distinct from application.listing_payload then
   raise exception using errcode='P0071',message='Listing details must match the approved application';
 end if;
 return NEW;
end $fn$;

create or replace function public.host_listing_application(p_action text,p_actor_id uuid,p_application_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a parkshare_private.host_listing_applications%rowtype; attempt parkshare_private.host_application_attempts%rowtype; reviewer boolean; saved public.listings%rowtype; candidate public.listings%rowtype; new_id uuid; ext text; result jsonb;
begin
 select (raw_app_meta_data->>'parkshare_staff'='true' or raw_app_meta_data->>'parkshare_host_approver'='true'
   or (lower(email)='info@myparkshare.ca' and email_confirmed_at is not null)) and deleted_at is null and (banned_until is null or banned_until<=now())
 into reviewer from auth.users where id=p_actor_id;
 reviewer:=coalesce(reviewer,false);
 if p_action in ('list','get') then
   if coalesce((p_data->>'review')::boolean,false) and not reviewer then raise exception using errcode='42501',message='Staff review access required';end if;
   if p_action='get' then
     select * into a from parkshare_private.host_listing_applications where id=p_application_id;
     if not found or not (a.host_id=p_actor_id or (reviewer and a.status<>'draft')) then raise exception using errcode='42501',message='Application unavailable';end if;
     return to_jsonb(a)||(select jsonb_build_object('host_name',p.name,'host_email',u.email) from public.profiles p join auth.users u on u.id=p.id where p.id=a.host_id);
   end if;
   select coalesce(jsonb_agg(item),'[]'::jsonb) into result from (
     select jsonb_build_object('id',x.id,'status',x.status,'address',x.address,'submitted_at',x.submitted_at,'review_note',x.review_note,'listing_id',x.listing_id,
       'notification_sent_at',x.notification_sent_at,'notification_error',x.notification_error) as item
     from parkshare_private.host_listing_applications x
     where x.status<>'draft' and (case when coalesce((p_data->>'review')::boolean,false) then reviewer and (p_data->>'status'='all' or x.status=coalesce(p_data->>'status','submitted')) else x.host_id=p_actor_id end)
     order by x.submitted_at asc,x.id limit 50
   ) items;
   return result;
 end if;
 if p_action='start' then
   if not exists(select 1 from public.profiles where id=p_actor_id and role='host') then raise exception using errcode='42501',message='Host account required';end if;
   if (select count(*) from parkshare_private.host_listing_applications where host_id=p_actor_id and created_at>now()-interval '24 hours')>=20 then raise exception using errcode='P0073',message='Too many document upload attempts today. Contact ParkShare for help.';end if;
   if p_data->>'propertyKey' !~ '^[0-9a-f]{64}$' or length(coalesce(p_data->>'address','')) not between 5 and 500 then raise exception using errcode='22023',message='Confirm the property address';end if;
   ext:=case p_data->>'mime' when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' else null end;
   if ext is null then raise exception using errcode='22023',message='Unsupported ownership document';end if;
   new_id:=gen_random_uuid();
   insert into parkshare_private.host_listing_applications(id,host_id,property_key,address,document_type,document_path,document_mime,document_size)
   values(new_id,p_actor_id,p_data->>'propertyKey',p_data->>'address',p_data->>'documentType',p_actor_id::text||'/'||new_id::text||'.'||ext,p_data->>'mime',(p_data->>'size')::integer) returning * into a;
   return to_jsonb(a);
 end if;
 select * into a from parkshare_private.host_listing_applications where id=p_application_id for update;
 if not found then raise exception using errcode='42501',message='Application unavailable';end if;
 if p_action in ('confirm','submit') and a.host_id<>p_actor_id then raise exception using errcode='42501',message='Application unavailable';end if;
 if p_action='confirm' then
   if a.status<>'draft' then return to_jsonb(a);end if;
   if not exists(select 1 from storage.objects where bucket_id='host-ownership-documents' and name=a.document_path
     and (metadata->>'size')::bigint=a.document_size and metadata->>'mimetype'=a.document_mime) then raise exception using errcode='22023',message='Upload the ownership document first';end if;
   update parkshare_private.host_listing_applications set document_uploaded_at=coalesce(document_uploaded_at,now()) where id=a.id returning * into a;
   return to_jsonb(a);
 end if;
 if p_action='submit' then
   select * into attempt from parkshare_private.host_application_attempts where host_id=p_actor_id and request_id=(p_data->>'requestId')::uuid;
   if found then
     if attempt.application_id<>a.id or attempt.payload_hash is distinct from p_data->>'hash' then raise exception using errcode='P0061',message='Application request details cannot be changed';end if;
     if attempt.rejection is not null then return jsonb_build_object('rejected',true,'error',attempt.rejection);end if;
   end if;
   if a.status<>'draft' then
     if a.submission_request_id is distinct from (p_data->>'requestId')::uuid or a.payload_hash is distinct from p_data->>'hash' then raise exception using errcode='P0061',message='Submitted application details cannot be changed';end if;
     return to_jsonb(a);
   end if;
   if p_data->>'rejection' is not null then
     insert into parkshare_private.host_application_attempts(host_id,request_id,application_id,payload_hash,rejection)
       values(p_actor_id,(p_data->>'requestId')::uuid,a.id,p_data->>'hash',left(p_data->>'rejection',500));
     return jsonb_build_object('rejected',true,'error',left(p_data->>'rejection',500));
   end if;
   if a.document_uploaded_at is null or a.property_key is distinct from p_data->>'propertyKey' then raise exception using errcode='22023',message='Upload ownership proof for this property before submitting';end if;
   if not exists(select 1 from public.profiles where id=p_actor_id and role='host') or p_data->'listing'->>'host_id' is distinct from p_actor_id::text then raise exception using errcode='42501',message='Host account required';end if;
   if p_data->'notification'->'to' is distinct from '["info@myparkshare.ca"]'::jsonb then raise exception using errcode='22023',message='Invalid application review destination';end if;
   insert into parkshare_private.host_application_attempts(host_id,request_id,application_id,payload_hash)
     values(p_actor_id,(p_data->>'requestId')::uuid,a.id,p_data->>'hash');
   update parkshare_private.host_listing_applications set status='submitted',listing_payload=p_data->'listing',submission_request_id=(p_data->>'requestId')::uuid,payload_hash=p_data->>'hash',
     submitted_at=now(),notification_payload=p_data->'notification' where id=a.id returning * into a;
   return to_jsonb(a);
 end if;
 if p_action='review' then
   if not reviewer then raise exception using errcode='42501',message='Staff review access required';end if;
   if a.status=p_data->>'decision' and a.status in ('approved','rejected') then return to_jsonb(a);end if;
   if a.status<>'submitted' then raise exception using errcode='P0072',message='This application has already been reviewed';end if;
   if p_data->>'decision' not in ('approved','rejected') then raise exception using errcode='22023',message='Choose approve or reject';end if;
   if p_data->>'decision'='rejected' and length(trim(coalesce(p_data->>'note','')))<10 then raise exception using errcode='22023',message='Explain what the Host needs to correct';end if;
   if p_data->>'decision'='approved' and not exists(select 1 from public.profiles where id=a.host_id and role='host' and stripe_onboarding_complete and stripe_charges_enabled and stripe_payouts_enabled and exists(select 1 from auth.users u where u.id=a.host_id and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))) then raise exception using errcode='P0074',message='The Host must finish Stripe setup before approval';end if;
   if p_data->>'decision'='approved' and (a.document_uploaded_at is null or not exists(select 1 from storage.objects where bucket_id='host-ownership-documents' and name=a.document_path)) then
     raise exception using errcode='22023',message='Ownership proof is missing; request a corrected application';
   end if;
   if p_data->>'decision'='approved' and exists(select 1 from jsonb_array_elements_text(a.listing_payload->'photos') as photo(url)
     where not exists(select 1 from storage.objects o where o.bucket_id='listing-photos' and o.name=substring(photo.url from '/listing-photos/(.*)$'))) then
     raise exception using errcode='22023',message='A driveway photo is missing; request a corrected application';
   end if;
   update parkshare_private.host_listing_applications set status=p_data->>'decision',reviewed_by=p_actor_id,reviewed_at=now(),review_note=nullif(trim(p_data->>'note'),'') where id=a.id returning * into a;
   if a.status='approved' then
     select * into candidate from jsonb_populate_record(null::public.listings,a.listing_payload);
     insert into public.listings(host_id,title,address,price,description,features,spaces,photos,img,spots,availability,lat,lng,time_zone,host_application_id,pricing_tariff)
     values(a.host_id,candidate.title,candidate.address,candidate.price,candidate.description,candidate.features,candidate.spaces,candidate.photos,candidate.img,candidate.spots,candidate.availability,candidate.lat,candidate.lng,candidate.time_zone,a.id,candidate.pricing_tariff) returning * into saved;
     update parkshare_private.host_listing_applications set listing_id=saved.id where id=a.id returning * into a;
   end if;
   return to_jsonb(a);
 end if;
 raise exception using errcode='22023',message='Unknown application action';
end $fn$;

-- Match every local minute, including both sides of a clock change. Cache the
-- day's rules; this bounds a monthly check to at most 44,700 inexpensive steps.
CREATE FUNCTION parkshare_private.parking_window_open(schedule jsonb,zone text,starts timestamptz,ends timestamptz)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path='' AS $fn$
DECLARE cursor_at timestamptz:=starts; wall timestamp; day text; previous_day text;
 rule jsonb; windows jsonb; open_day boolean; minute integer; matched boolean;
BEGIN
 IF starts IS NULL OR ends IS NULL OR ends<=starts OR ends-starts>interval '32 days' THEN RETURN false; END IF;
 IF schedule IS NULL THEN RETURN true; END IF;
 IF nullif(zone,'') IS NULL THEN RETURN false; END IF;
 LOOP
  wall:=cursor_at AT TIME ZONE zone; day:=to_char(wall,'YYYY-MM-DD');
  IF day IS DISTINCT FROM previous_day THEN
   SELECT x.value INTO rule FROM jsonb_array_elements(coalesce(schedule->'exceptions','[]'::jsonb)) WITH ORDINALITY x(value,n)
    WHERE day>=x.value->>'startDate' AND day<=coalesce(x.value->>'endDate',x.value->>'startDate') ORDER BY n DESC LIMIT 1;
   IF rule IS NOT NULL THEN
    open_day:=rule->>'type'<>'unavailable';
    windows:=CASE WHEN rule->>'type'='available-all-day' THEN '[{"start":"00:00","end":"23:59"}]'::jsonb ELSE rule->'windows' END;
   ELSE
    rule:=schedule->'weekly'->(ARRAY['sun','mon','tue','wed','thu','fri','sat'])[extract(dow FROM wall)::integer+1];
    open_day:=coalesce((rule->>'enabled')::boolean,false);windows:=rule->'windows';
   END IF;
   previous_day:=day;
  END IF;
  IF NOT coalesce(open_day,false) THEN RETURN false; END IF;
  minute:=extract(hour FROM wall)::integer*60+extract(minute FROM wall)::integer;
  SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(windows,'[]'::jsonb)) w
    WHERE minute>=extract(epoch FROM (w->>'start')::time)/60
    AND minute<CASE WHEN w->>'end'='23:59' THEN 1440 ELSE extract(epoch FROM (w->>'end')::time)/60 END) INTO matched;
  IF NOT matched THEN RETURN false; END IF;
  IF cursor_at=ends-interval '1 microsecond' THEN RETURN true; END IF;
  cursor_at:=least(date_trunc('minute',cursor_at)+interval '1 minute',ends-interval '1 microsecond');
 END LOOP;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $fn$;

CREATE FUNCTION parkshare_private.check_priced_hold_schedule()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $fn$
DECLARE l public.listings%rowtype;
BEGIN
 SELECT * INTO l FROM public.listings WHERE id=NEW.listing_id FOR SHARE;
 IF NOT FOUND OR NOT parkshare_private.parking_window_open(l.availability,l.time_zone,NEW.starts_at,NEW.ends_at) THEN
  RAISE EXCEPTION USING ERRCODE='P0078',MESSAGE='The Host is not available throughout the requested time'; END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER booking_holds_continuous_schedule BEFORE INSERT ON public.booking_holds
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.check_priced_hold_schedule();

CREATE FUNCTION public.reserve_priced_booking_hold(p_listing_id bigint,p_renter_id uuid,p_spot_label text,
 p_starts_at timestamptz,p_ends_at timestamptz,p_expires_at timestamptz,p_quote jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE l public.listings%rowtype; hold uuid;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(5118,hashtext(p_renter_id::text));
 PERFORM pg_catalog.pg_advisory_xact_lock(p_listing_id);
 SELECT * INTO l FROM public.listings WHERE id=p_listing_id FOR SHARE;
 IF NOT FOUND OR NOT parkshare_private.parking_quote_valid(p_quote)
 OR p_quote->'tariff' IS DISTINCT FROM l.pricing_tariff
 OR (p_quote->>'startsAt')::timestamptz IS DISTINCT FROM p_starts_at
 OR (p_quote->>'endsAt')::timestamptz IS DISTINCT FROM p_ends_at
 OR p_quote->>'timeZone' IS DISTINCT FROM l.time_zone THEN
  RAISE EXCEPTION USING ERRCODE='P0077',MESSAGE='The parking price changed. Review it before paying'; END IF;
 hold:=public.create_booking_hold(p_listing_id,p_renter_id,p_spot_label,p_starts_at,p_ends_at,p_expires_at);
 UPDATE public.booking_holds SET pricing_quote=p_quote WHERE id=hold;
 RETURN hold;
END $fn$;
REVOKE ALL ON FUNCTION public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb),
 parkshare_private.parking_window_open(jsonb,text,timestamptz,timestamptz),parkshare_private.check_priced_hold_schedule() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb),
 parkshare_private.parking_window_open(jsonb,text,timestamptz,timestamptz),parkshare_private.check_priced_hold_schedule() TO service_role;

NOTIFY pgrst,'reload schema';
COMMIT;
