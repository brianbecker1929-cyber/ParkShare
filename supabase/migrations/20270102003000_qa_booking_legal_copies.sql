-- Preserve the accepted policy receipt and original booking details before the
-- existing settlement RPC releases its hold. No settlement function is changed.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

CREATE TABLE parkshare_private.booking_legal_copies(
 booking_id bigint PRIMARY KEY REFERENCES public.bookings(id) ON DELETE RESTRICT,
 subject_id uuid NOT NULL,
 acceptance_id uuid NOT NULL REFERENCES parkshare_private.legal_policy_acceptances(id) ON DELETE RESTRICT,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE parkshare_private.booking_legal_copies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parkshare_private.booking_legal_copies FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON parkshare_private.booking_legal_copies TO service_role;
CREATE TRIGGER preserve_booking_legal_copies BEFORE UPDATE OR DELETE ON parkshare_private.booking_legal_copies
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.reject_legal_policy_history_change();

CREATE FUNCTION parkshare_private.capture_booking_legal_copy() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE held public.booking_holds%rowtype; receipt parkshare_private.legal_policy_acceptances%rowtype;
 listing public.listings%rowtype; driver_name text; driver_email text; host_name text; starts timestamptz;
BEGIN
 SELECT * INTO held FROM public.booking_holds h WHERE h.stripe_checkout_session_id=NEW.stripe_checkout_session_id
  AND h.listing_id=NEW.listing_id AND h.renter_id=NEW.renter_id;
 IF NOT FOUND OR NOT coalesce(held.checkout_metadata ?| ARRAY['legal_acceptance_id','legal_release_id','legal_bundle_sha256','legal_accepted_at'],false)
 THEN RETURN NEW; END IF;
 IF held.checkout_metadata->>'legal_acceptance_id' IS NULL
  OR held.checkout_metadata->>'legal_acceptance_id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Booking legal receipt is missing'; END IF;
 SELECT * INTO receipt FROM parkshare_private.legal_policy_acceptances a
  WHERE a.id=(held.checkout_metadata->>'legal_acceptance_id')::uuid;
 IF NOT FOUND OR receipt.subject_id IS DISTINCT FROM NEW.renter_id OR receipt.role<>'driver'
  OR (receipt.subject_kind='registered' AND receipt.context<>'driver_checkout')
  OR (receipt.subject_kind='guest' AND receipt.context<>'guest_checkout')
  OR receipt.release_id IS DISTINCT FROM held.checkout_metadata->>'legal_release_id'
  OR receipt.bundle_sha256 IS DISTINCT FROM held.checkout_metadata->>'legal_bundle_sha256'
  OR receipt.accepted_at IS DISTINCT FROM (held.checkout_metadata->>'legal_accepted_at')::timestamptz
  OR held.checkout_metadata->>'hold_id' IS DISTINCT FROM held.id::text
  OR held.expected_connected_account_id IS DISTINCT FROM NEW.stripe_connected_account_id
  OR held.expected_total_cents IS DISTINCT FROM (NEW.total*100)::integer
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Booking legal receipt does not match its trusted checkout'; END IF;
 SELECT * INTO listing FROM public.listings l WHERE l.id=NEW.listing_id;
 SELECT p.name,p.email INTO driver_name,driver_email FROM public.profiles p WHERE p.id=NEW.renter_id;
 IF receipt.subject_kind='guest' THEN
  SELECT 'Guest Driver',p.contact_email INTO driver_name,driver_email
   FROM parkshare_private.booking_participants p WHERE p.id=NEW.renter_id AND p.kind='guest';
 END IF;
 SELECT p.name INTO host_name FROM public.profiles p WHERE p.id=listing.host_id;
 starts:=coalesce(NEW.scheduled_starts_at,NEW.paid_at);
 INSERT INTO parkshare_private.booking_legal_copies(booking_id,subject_id,acceptance_id,snapshot)
 VALUES(NEW.id,NEW.renter_id,receipt.id,jsonb_build_object(
  'booking',jsonb_build_object('id',NEW.id,'listing_id',NEW.listing_id,'renter_id',NEW.renter_id,
   'hours',NEW.hours,'total',NEW.total,'subtotal',NEW.subtotal,'service_fee',NEW.service_fee,
   'paid_at',NEW.paid_at,'created_at',NEW.created_at,'booking_date',NEW.booking_date,'start_hour',NEW.start_hour,
   'scheduled_starts_at',NEW.scheduled_starts_at,'property_time_zone',NEW.property_time_zone,'spot_label',NEW.spot_label,
   'vehicle_make',NEW.vehicle_make,'vehicle_model',NEW.vehicle_model,'vehicle_colour',NEW.vehicle_colour,'license_plate',NEW.license_plate,
   'accepted_pricing_quote',NEW.accepted_pricing_quote,'cancellation_policy_version',NEW.cancellation_policy_version),
  'listing',jsonb_build_object('title',listing.title,'address',listing.address,'instructions',listing.description),
  'driver',jsonb_build_object('name',coalesce(driver_name,'Driver'),'email',driver_email),
  'host',jsonb_build_object('name',coalesce(host_name,'Host')),
  'supplier',jsonb_build_object('name','ESKA Technologies Inc.','service','MyParkShare',
   'email','info@myparkshare.ca','phone','416-670-0559','city','Vaughan, Ontario'),
  'startsAt',starts,'endsAt',starts+(NEW.hours::text||' hours')::interval));
 RETURN NEW;
END $fn$;
CREATE TRIGGER capture_booking_legal_copy AFTER INSERT ON public.bookings
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.capture_booking_legal_copy();

CREATE FUNCTION public.read_booking_legal_copy(p_booking_id bigint,p_subject_id uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT jsonb_build_object('bookingId',c.booking_id,'subjectId',c.subject_id,'acceptanceId',a.id,
  'releaseId',a.release_id,'bundleSha256',a.bundle_sha256,'acceptedAt',a.accepted_at,
  'documents',r.documents,'snapshot',c.snapshot)
 FROM parkshare_private.booking_legal_copies c
 JOIN parkshare_private.legal_policy_acceptances a ON a.id=c.acceptance_id
 JOIN parkshare_private.legal_policy_releases r ON r.release_id=a.release_id
 WHERE c.booking_id=p_booking_id AND c.subject_id=p_subject_id;
$fn$;

CREATE FUNCTION public.booking_legal_copies_ready() RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT (SELECT c.relrowsecurity
   AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
   AND has_table_privilege('service_role',c.oid,'SELECT,INSERT')
   AND NOT has_table_privilege('service_role',c.oid,'UPDATE,DELETE')
  FROM pg_class c WHERE c.oid='parkshare_private.booking_legal_copies'::regclass)
 AND(SELECT count(*)=2 AND bool_and(t.tgenabled='O') FROM pg_trigger t
  WHERE(t.tgrelid='public.bookings'::regclass AND t.tgname='capture_booking_legal_copy')
   OR(t.tgrelid='parkshare_private.booking_legal_copies'::regclass AND t.tgname='preserve_booking_legal_copies'))
 AND NOT has_function_privilege('anon','public.read_booking_legal_copy(bigint,uuid)','EXECUTE')
 AND NOT has_function_privilege('authenticated','public.read_booking_legal_copy(bigint,uuid)','EXECUTE')
 AND has_function_privilege('service_role','public.read_booking_legal_copy(bigint,uuid)','EXECUTE');
$fn$;
REVOKE ALL ON FUNCTION parkshare_private.capture_booking_legal_copy(),public.read_booking_legal_copy(bigint,uuid),
 public.booking_legal_copies_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION parkshare_private.capture_booking_legal_copy(),public.read_booking_legal_copy(bigint,uuid),
 public.booking_legal_copies_ready() TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
