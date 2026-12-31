-- Guest customers are reservation principals, not registered auth/profile accounts.
-- No existing booking, financial amount, accepted quote or sequence is rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- Retargeting the legacy Auth renter foreign keys removes their referenced
-- RI triggers and needs ACCESS EXCLUSIVE on auth.users. Take that final mode
-- before profiles, following signup's Auth -> profile order and avoiding a
-- later lock upgrade while a signup holds Auth and waits for its profile.
LOCK TABLE auth.users IN ACCESS EXCLUSIVE MODE;
-- Keep profile creation behind the same transaction until its backfill and
-- INSERT trigger are both installed. Make this boundary explicit rather than
-- relying on the lock acquired by the new foreign key below.
LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE parkshare_private.booking_participants(
 id uuid PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN('registered','guest')),
 registered_profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
 contact_email text,
 vehicle jsonb,
 expires_at timestamptz,
 revoked_at timestamptz,
 access_version integer NOT NULL DEFAULT 1 CHECK(access_version>0),
 initial_hold_id uuid,
 booking_id bigint UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
 terms_version text,
 terms_accepted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT booking_participant_kind CHECK(
  (kind='registered' AND registered_profile_id IS NOT NULL AND registered_profile_id=id AND contact_email IS NULL AND vehicle IS NULL AND expires_at IS NULL AND terms_version IS NULL AND terms_accepted_at IS NULL)
  OR (kind='guest' AND registered_profile_id IS NULL AND contact_email IS NOT NULL AND vehicle IS NOT NULL AND length(contact_email) BETWEEN 3 AND 254
      AND jsonb_typeof(vehicle)='object' AND expires_at IS NOT NULL AND terms_version IS NOT NULL AND terms_version='guest-checkout-2026-12-31' AND terms_accepted_at IS NOT NULL))
);
CREATE INDEX booking_participants_guest_email ON parkshare_private.booking_participants(contact_email) WHERE kind='guest';
ALTER TABLE parkshare_private.booking_participants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parkshare_private.booking_participants FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON parkshare_private.booking_participants TO service_role;
INSERT INTO parkshare_private.booking_participants(id,kind,registered_profile_id)
 SELECT id,'registered',id FROM public.profiles;

CREATE FUNCTION parkshare_private.register_booking_participant() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 INSERT INTO parkshare_private.booking_participants(id,kind,registered_profile_id)
 VALUES(NEW.id,'registered',NEW.id);
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION parkshare_private.register_booking_participant() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER register_booking_participant AFTER INSERT ON public.profiles
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.register_booking_participant();

-- Preserve the previous ON DELETE semantics on each individual reference.
ALTER TABLE public.bookings DROP CONSTRAINT bookings_renter_id_fkey,
 ADD CONSTRAINT bookings_renter_id_fkey FOREIGN KEY(renter_id) REFERENCES parkshare_private.booking_participants(id) ON DELETE RESTRICT;
ALTER TABLE public.booking_holds DROP CONSTRAINT booking_holds_renter_id_fkey,
 ADD CONSTRAINT booking_holds_renter_id_fkey FOREIGN KEY(renter_id) REFERENCES parkshare_private.booking_participants(id) ON DELETE CASCADE;
ALTER TABLE public.booking_hold_attempts DROP CONSTRAINT booking_hold_attempts_renter_id_fkey,
 ADD CONSTRAINT booking_hold_attempts_renter_id_fkey FOREIGN KEY(renter_id) REFERENCES parkshare_private.booking_participants(id) ON DELETE CASCADE;
ALTER TABLE public.pending_booking_extensions DROP CONSTRAINT pending_booking_extensions_renter_id_fkey,
 ADD CONSTRAINT pending_booking_extensions_renter_id_fkey FOREIGN KEY(renter_id) REFERENCES parkshare_private.booking_participants(id) ON DELETE RESTRICT;
ALTER TABLE public.zero_cost_booking_extensions DROP CONSTRAINT zero_cost_booking_extensions_renter_id_fkey,
 ADD CONSTRAINT zero_cost_booking_extensions_renter_id_fkey FOREIGN KEY(renter_id) REFERENCES parkshare_private.booking_participants(id) ON DELETE NO ACTION;

CREATE TABLE parkshare_private.guest_checkout_attempts(
 id uuid PRIMARY KEY,
 ip_digest text NOT NULL CHECK(ip_digest~'^[0-9a-f]{64}$'),
 email_digest text NOT NULL CHECK(email_digest~'^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guest_checkout_attempts_ip_time ON parkshare_private.guest_checkout_attempts(ip_digest,created_at DESC);
CREATE INDEX guest_checkout_attempts_email_time ON parkshare_private.guest_checkout_attempts(email_digest,created_at DESC);
ALTER TABLE parkshare_private.guest_checkout_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parkshare_private.guest_checkout_attempts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON parkshare_private.guest_checkout_attempts TO service_role;

CREATE FUNCTION public.guest_resolve_participant(p_id uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT jsonb_build_object('id',p.id,'kind',p.kind,'isGuest',p.kind='guest',
  'name',CASE WHEN p.kind='guest' THEN 'Guest driver' ELSE coalesce(u.name,'Driver') END,
  'email',CASE WHEN p.kind='guest' THEN p.contact_email ELSE u.email END,
  'vehicle',p.vehicle,'expiresAt',p.expires_at,'revokedAt',p.revoked_at,
  'version',p.access_version,'termsVersion',p.terms_version,'termsAcceptedAt',p.terms_accepted_at,'bookingId',p.booking_id,'initialHoldId',p.initial_hold_id)
 FROM parkshare_private.booking_participants p LEFT JOIN public.profiles u ON u.id=p.registered_profile_id WHERE p.id=p_id;
$fn$;

CREATE FUNCTION public.guest_create_participant(p_id uuid,p_email text,p_vehicle jsonb,p_ip_digest text,p_email_digest text,p_expires_at timestamptz)
 RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE ip_recent integer; ip_daily integer; email_recent integer; email_daily integer;
BEGIN
 IF p_id IS NULL OR p_email IS NULL OR p_email<>lower(btrim(p_email)) OR length(p_email)>254
  OR p_email~'[[:cntrl:]]' OR p_email!~'^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$'
  OR jsonb_typeof(p_vehicle) IS DISTINCT FROM 'object'
  OR coalesce(length(p_vehicle->>'vehicleMake'),0) NOT BETWEEN 1 AND 80
  OR coalesce(length(p_vehicle->>'vehicleModel'),0) NOT BETWEEN 1 AND 80
  OR coalesce(length(p_vehicle->>'vehicleColour'),0) NOT BETWEEN 1 AND 40
  OR coalesce(p_vehicle->>'licensePlate','')!~'^[A-Z0-9 -]{2,15}$'
  OR p_ip_digest IS NULL OR p_ip_digest!~'^[0-9a-f]{64}$'
  OR p_email_digest IS NULL OR p_email_digest!~'^[0-9a-f]{64}$'
  OR p_expires_at IS NULL OR p_expires_at<=now() OR p_expires_at>now()+interval '430 days'
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid guest checkout details'; END IF;
 -- Stable ordering and per-key transaction locks close concurrent quota races.
 PERFORM pg_catalog.pg_advisory_xact_lock(9571,pg_catalog.hashtext(p_ip_digest));
 PERFORM pg_catalog.pg_advisory_xact_lock(9572,pg_catalog.hashtext(p_email_digest));
 SELECT count(*) FILTER(WHERE created_at>now()-interval '2 hours'),count(*)
 INTO ip_recent,ip_daily FROM parkshare_private.guest_checkout_attempts WHERE ip_digest=p_ip_digest AND created_at>now()-interval '24 hours';
 SELECT count(*) FILTER(WHERE created_at>now()-interval '2 hours'),count(*)
 INTO email_recent,email_daily FROM parkshare_private.guest_checkout_attempts WHERE email_digest=p_email_digest AND created_at>now()-interval '24 hours';
 IF ip_recent>=12 OR ip_daily>=40 OR email_recent>=4 OR email_daily>=12
 THEN RAISE EXCEPTION USING ERRCODE='P0091',MESSAGE='Guest checkout temporarily limited'; END IF;
 DELETE FROM parkshare_private.guest_checkout_attempts WHERE created_at<now()-interval '48 hours';
 INSERT INTO parkshare_private.guest_checkout_attempts(id,ip_digest,email_digest) VALUES(p_id,p_ip_digest,p_email_digest);
 INSERT INTO parkshare_private.booking_participants(id,kind,contact_email,vehicle,expires_at,terms_version,terms_accepted_at)
 VALUES(p_id,'guest',p_email,p_vehicle,p_expires_at,'guest-checkout-2026-12-31',now());
 RETURN public.guest_resolve_participant(p_id);
END $fn$;

-- A guest capability may reserve one initial checkout. Once paid it can only
-- acquire exact extension intervals of that same reservation, never a new one.
CREATE FUNCTION parkshare_private.guard_guest_booking_hold() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE participant parkshare_private.booking_participants%rowtype; b public.bookings%rowtype; retry_at timestamptz;
BEGIN
 SELECT * INTO participant FROM parkshare_private.booking_participants WHERE id=NEW.renter_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23503',MESSAGE='Booking participant is missing'; END IF;
 IF participant.kind='registered' THEN RETURN NEW; END IF;
 -- Different guest UUIDs for one mailbox share the existing two-active-hold
 -- quota. Serialize at INSERT, after creation's transaction has committed, so
 -- concurrent guest identities cannot each observe the same free quota slot.
 PERFORM pg_catalog.pg_advisory_xact_lock(9573,pg_catalog.hashtext(participant.contact_email));
 SELECT h.expires_at INTO retry_at FROM public.booking_holds h
 JOIN parkshare_private.booking_participants p ON p.id=h.renter_id
 WHERE p.kind='guest' AND p.contact_email=participant.contact_email AND h.expires_at>now()
 ORDER BY h.expires_at DESC OFFSET 1 LIMIT 1;
 IF retry_at IS NOT NULL THEN
  RAISE EXCEPTION USING ERRCODE='P0058',MESSAGE='Parking checkout limit reached',
   DETAIL=jsonb_build_object('version',1,'reason','active_checkouts','limits',jsonb_build_array('active_checkouts'),'retry_at',retry_at)::text;
 END IF;
 IF participant.revoked_at IS NOT NULL OR participant.expires_at<=now() OR NEW.ends_at>participant.expires_at
 THEN RAISE EXCEPTION USING ERRCODE='P0092',MESSAGE='Guest reservation access expired'; END IF;
 IF participant.initial_hold_id IS NULL THEN
  UPDATE parkshare_private.booking_participants SET initial_hold_id=NEW.id WHERE id=participant.id;
 ELSIF participant.booking_id IS NULL THEN
  RAISE EXCEPTION USING ERRCODE='P0092',MESSAGE='This guest checkout is already associated with a reservation';
 ELSE
  SELECT * INTO b FROM public.bookings WHERE id=participant.booking_id;
  IF NOT FOUND OR b.renter_id IS DISTINCT FROM participant.id OR b.status IS DISTINCT FROM 'confirmed'
   OR b.listing_id IS DISTINCT FROM NEW.listing_id OR b.spot_label IS DISTINCT FROM NEW.spot_label
   OR NEW.starts_at IS DISTINCT FROM upper(b.session_range)
  THEN RAISE EXCEPTION USING ERRCODE='P0092',MESSAGE='Guest access is limited to the original reservation'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER guard_guest_booking_hold BEFORE INSERT ON public.booking_holds
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.guard_guest_booking_hold();

CREATE FUNCTION parkshare_private.bind_guest_booking() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE participant parkshare_private.booking_participants%rowtype;
BEGIN
 SELECT * INTO participant FROM parkshare_private.booking_participants WHERE id=NEW.renter_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23503',MESSAGE='Booking participant is missing'; END IF;
 IF participant.kind='guest' THEN
  IF participant.initial_hold_id IS NULL OR participant.booking_id IS NOT NULL AND participant.booking_id<>NEW.id
  THEN RAISE EXCEPTION USING ERRCODE='P0092',MESSAGE='Guest access is limited to one reservation'; END IF;
  UPDATE parkshare_private.booking_participants SET booking_id=NEW.id WHERE id=participant.id;
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER bind_guest_booking AFTER INSERT ON public.bookings
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.bind_guest_booking();

REVOKE ALL ON FUNCTION public.guest_resolve_participant(uuid),
 public.guest_create_participant(uuid,text,jsonb,text,text,timestamptz),
 parkshare_private.guard_guest_booking_hold(),parkshare_private.bind_guest_booking() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guest_resolve_participant(uuid),
 public.guest_create_participant(uuid,text,jsonb,text,text,timestamptz),
 parkshare_private.guard_guest_booking_hold(),parkshare_private.bind_guest_booking() TO service_role;


-- Read-only, non-identifying readiness signal for an isolated release guard.
CREATE FUNCTION public.guest_booking_participants_ready() RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT
  (SELECT count(*)=2 AND bool_and(c.relrowsecurity
   AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_any_column_privilege('anon',c.oid,'SELECT')
   AND NOT has_any_column_privilege('authenticated',c.oid,'SELECT'))
   FROM pg_class c WHERE c.oid IN(to_regclass('parkshare_private.booking_participants'),to_regclass('parkshare_private.guest_checkout_attempts')))
  AND NOT EXISTS(
   SELECT 1 FROM (VALUES('public.bookings','bookings_renter_id_fkey','r'),
    ('public.booking_holds','booking_holds_renter_id_fkey','c'),
    ('public.booking_hold_attempts','booking_hold_attempts_renter_id_fkey','c'),
    ('public.pending_booking_extensions','pending_booking_extensions_renter_id_fkey','r'),
    ('public.zero_cost_booking_extensions','zero_cost_booking_extensions_renter_id_fkey','a')) e(relation,name,delete_action)
   WHERE NOT EXISTS(SELECT 1 FROM pg_constraint c WHERE c.conrelid=to_regclass(e.relation)
    AND c.conname=e.name AND c.contype='f' AND c.confrelid=to_regclass('parkshare_private.booking_participants') AND c.confdeltype::text=e.delete_action))
  AND NOT EXISTS(
   SELECT 1 FROM (VALUES('public.profiles','register_booking_participant'),
    ('public.booking_holds','guard_guest_booking_hold'),('public.bookings','bind_guest_booking')) e(relation,name)
   WHERE NOT EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=to_regclass(e.relation) AND t.tgname=e.name AND NOT t.tgisinternal AND t.tgenabled IN('O','A')))
  AND NOT EXISTS(
   SELECT 1 FROM (VALUES('public.guest_create_participant(uuid,text,jsonb,text,text,timestamp with time zone)'),
    ('public.guest_resolve_participant(uuid)')) e(signature)
   WHERE NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(e.signature)
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND has_function_privilege('service_role',p.oid,'EXECUTE')))
  AND EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('parkshare_private.register_booking_participant()') AND p.prosecdef AND p.proconfig=ARRAY['search_path=""']::text[]);
$fn$;
REVOKE ALL ON FUNCTION public.guest_booking_participants_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guest_booking_participants_ready() TO service_role;

NOTIFY pgrst,'reload schema';
COMMIT;
