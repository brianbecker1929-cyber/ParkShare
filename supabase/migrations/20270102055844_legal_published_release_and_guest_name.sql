-- Additive final-policy readiness. Activation remains default-off in application
-- configuration; installing this file does not adopt policies or change bookings.
-- Historical draft/legacy receipts, contacts, prices and reservations are retained.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

CREATE FUNCTION parkshare_private.valid_legal_release_documents(p_release_id text,p_documents jsonb) RETURNS boolean
 LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE item jsonb; ids text[]='{}';
BEGIN
 IF p_release_id='2027-01-01-draft' THEN RETURN parkshare_private.valid_qa_legal_documents(p_documents); END IF;
 IF p_release_id IS DISTINCT FROM '2027-01-02' OR p_documents IS NULL OR jsonb_typeof(p_documents)<>'array' THEN RETURN false; END IF;
 IF jsonb_array_length(p_documents)<>5 THEN RETURN false; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_documents) LOOP
  IF jsonb_typeof(item)<>'object' OR item->>'id' IS NULL OR item->>'id'!~'^[a-z][a-z0-9-]{0,59}$'
   OR item->>'id'=ANY(ids) OR item->>'sha256' IS NULL OR item->>'sha256'!~'^[0-9a-f]{64}$'
   OR item->>'url' IS DISTINCT FROM '/legal/versions/2027-01-02/'||(item->>'id')||'.html'
  THEN RETURN false; END IF;
  ids=array_append(ids,item->>'id');
 END LOOP;
 RETURN ids=ARRAY['terms','payments','cancellations','liability','privacy'];
END $fn$;

ALTER TABLE parkshare_private.legal_policy_releases DROP CONSTRAINT legal_policy_releases_release_id_check,
 ADD CONSTRAINT legal_policy_releases_release_id_check CHECK(release_id IN('2027-01-01-draft','2027-01-02'));
ALTER TABLE parkshare_private.legal_policy_releases DROP CONSTRAINT legal_policy_releases_documents_check,
 ADD CONSTRAINT legal_policy_releases_documents_check CHECK(parkshare_private.valid_legal_release_documents(release_id,documents));
ALTER TABLE parkshare_private.legal_policy_releases DROP CONSTRAINT legal_policy_releases_review_status_check,
 ADD CONSTRAINT legal_policy_releases_review_status_check CHECK(
  (release_id='2027-01-01-draft' AND review_status='qa_draft') OR(release_id='2027-01-02' AND review_status='approved'));

ALTER TABLE parkshare_private.booking_participants ADD COLUMN contact_name text;
ALTER TABLE parkshare_private.booking_participants DROP CONSTRAINT booking_participant_kind;
ALTER TABLE parkshare_private.booking_participants ADD CONSTRAINT booking_participant_kind CHECK(
 (kind='registered' AND registered_profile_id IS NOT NULL AND registered_profile_id=id AND contact_email IS NULL AND contact_name IS NULL
  AND vehicle IS NULL AND expires_at IS NULL AND terms_version IS NULL AND terms_accepted_at IS NULL)
 OR(kind='guest' AND registered_profile_id IS NULL AND contact_email IS NOT NULL AND vehicle IS NOT NULL AND length(contact_email) BETWEEN 3 AND 254
  AND jsonb_typeof(vehicle)='object' AND expires_at IS NOT NULL AND terms_version IS NOT NULL AND terms_accepted_at IS NOT NULL
  AND((terms_version IN('guest-checkout-2026-12-31','2027-01-01-draft') AND contact_name IS NULL)
   OR(terms_version='2027-01-02' AND contact_name IS NOT NULL AND contact_name=btrim(contact_name) AND length(contact_name) BETWEEN 1 AND 120
    AND contact_name!~'[[:cntrl:]]' AND strpos(contact_name,chr(8232))=0 AND strpos(contact_name,chr(8233))=0))));

CREATE OR REPLACE FUNCTION parkshare_private.preserve_guest_legal_acceptance() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF NEW.terms_version IS DISTINCT FROM OLD.terms_version OR NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at
  OR NEW.contact_name IS DISTINCT FROM OLD.contact_name THEN
  -- A freshly created legacy principal can graduate once within its creation
  -- transaction. Older principals and already accepted names never change.
  IF OLD.kind<>'guest' OR OLD.created_at<>now() OR OLD.initial_hold_id IS NOT NULL OR OLD.booking_id IS NOT NULL
   OR OLD.terms_version<>'guest-checkout-2026-12-31' OR NEW.terms_version NOT IN('2027-01-01-draft','2027-01-02')
   OR OLD.contact_name IS NOT NULL OR NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at
   OR EXISTS(SELECT 1 FROM parkshare_private.legal_policy_acceptances WHERE subject_id=OLD.id AND subject_kind='guest')
  THEN RAISE EXCEPTION USING ERRCODE='55000',MESSAGE='Accepted guest legal terms and name are immutable'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
DROP TRIGGER preserve_guest_legal_acceptance ON parkshare_private.booking_participants;
CREATE TRIGGER preserve_guest_legal_acceptance BEFORE UPDATE OF terms_version,terms_accepted_at,contact_name ON parkshare_private.booking_participants
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.preserve_guest_legal_acceptance();

CREATE OR REPLACE FUNCTION public.guest_resolve_participant(p_id uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT jsonb_build_object('id',p.id,'kind',p.kind,'isGuest',p.kind='guest',
  'name',CASE WHEN p.kind='guest' THEN coalesce(p.contact_name,'Guest driver') ELSE coalesce(u.name,'Driver') END,
  'email',CASE WHEN p.kind='guest' THEN p.contact_email ELSE u.email END,
  'vehicle',p.vehicle,'expiresAt',p.expires_at,'revokedAt',p.revoked_at,
  'version',p.access_version,'termsVersion',p.terms_version,'termsAcceptedAt',p.terms_accepted_at,'bookingId',p.booking_id,'initialHoldId',p.initial_hold_id)
 FROM parkshare_private.booking_participants p LEFT JOIN public.profiles u ON u.id=p.registered_profile_id WHERE p.id=p_id;
$fn$;

CREATE OR REPLACE FUNCTION public.record_legal_policy_acceptance(p_subject_id uuid,p_subject_kind text,p_role text,p_context text,
 p_release_id text,p_bundle_sha256 text,p_documents jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE account_role text; participant parkshare_private.booking_participants%rowtype;
 release parkshare_private.legal_policy_releases%rowtype; receipt parkshare_private.legal_policy_acceptances%rowtype;
BEGIN
 IF p_subject_id IS NULL OR p_subject_kind IS NULL OR p_subject_kind NOT IN('registered','guest')
  OR p_role IS NULL OR p_role NOT IN('driver','host') OR p_context IS NULL
  OR (p_release_id IS NULL OR p_release_id NOT IN('2027-01-01-draft','2027-01-02')) OR p_bundle_sha256 IS NULL OR p_bundle_sha256!~'^[0-9a-f]{64}$'
  OR NOT parkshare_private.valid_legal_release_documents(p_release_id,p_documents)
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid legal policy acceptance'; END IF;
 IF p_subject_kind='registered' THEN
  SELECT role INTO account_role FROM public.profiles WHERE id=p_subject_id;
  IF account_role IS NULL OR account_role NOT IN('driver','host') OR(p_role='host' AND account_role<>'host')
   OR(p_role='driver' AND p_context NOT IN('driver_terms','driver_checkout','account_signup'))
   OR(p_role='host' AND p_context NOT IN('host_terms','host_onboarding','host_application','account_signup'))
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Registered legal acceptance is not permitted'; END IF;
 ELSE
  SELECT * INTO participant FROM parkshare_private.booking_participants WHERE id=p_subject_id;
  IF NOT FOUND OR participant.kind<>'guest' OR participant.revoked_at IS NOT NULL OR participant.expires_at<=now()
   OR participant.terms_version IS DISTINCT FROM p_release_id OR participant.terms_accepted_at IS NULL
   OR p_role<>'driver' OR p_context<>'guest_checkout'
   OR(p_release_id='2027-01-02' AND nullif(btrim(participant.contact_name),'') IS NULL)
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Guest legal acceptance is not permitted'; END IF;
 END IF;
 -- First use pins the exact server manifest. A reused release ID with changed
 -- bytes fails before it can create or claim an acceptance.
 INSERT INTO parkshare_private.legal_policy_releases(release_id,bundle_sha256,documents,review_status)
 VALUES(p_release_id,p_bundle_sha256,p_documents,CASE WHEN p_release_id='2027-01-02' THEN 'approved' ELSE 'qa_draft' END) ON CONFLICT DO NOTHING;
 SELECT * INTO release FROM parkshare_private.legal_policy_releases WHERE release_id=p_release_id;
 IF release.bundle_sha256 IS DISTINCT FROM p_bundle_sha256 OR release.documents IS DISTINCT FROM p_documents
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Archived legal release does not match its saved manifest'; END IF;
 INSERT INTO parkshare_private.legal_policy_acceptances(subject_id,subject_kind,role,context,release_id,bundle_sha256)
 VALUES(p_subject_id,p_subject_kind,p_role,p_context,p_release_id,p_bundle_sha256) ON CONFLICT DO NOTHING;
 SELECT * INTO receipt FROM parkshare_private.legal_policy_acceptances WHERE subject_id=p_subject_id AND subject_kind=p_subject_kind
  AND role=p_role AND context=p_context AND release_id=p_release_id;
 RETURN jsonb_build_object('id',receipt.id,'subjectId',receipt.subject_id,'subjectKind',receipt.subject_kind,
  'role',receipt.role,'context',receipt.context,'releaseId',receipt.release_id,'bundleSha256',receipt.bundle_sha256,'acceptedAt',receipt.accepted_at);
END $fn$;

CREATE OR REPLACE FUNCTION public.bind_host_application_legal_acceptance(p_actor_id uuid,p_application_id uuid,p_acceptance_id uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE application parkshare_private.host_listing_applications%rowtype;
 receipt parkshare_private.legal_policy_acceptances%rowtype;
BEGIN
 SELECT * INTO application FROM parkshare_private.host_listing_applications WHERE id=p_application_id FOR UPDATE;
 IF NOT FOUND OR application.host_id<>p_actor_id OR application.status<>'draft'
 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Draft Host application is not available'; END IF;
 SELECT * INTO receipt FROM parkshare_private.legal_policy_acceptances WHERE id=p_acceptance_id;
 IF NOT FOUND OR receipt.subject_id<>p_actor_id OR receipt.subject_kind<>'registered' OR receipt.role<>'host'
  OR receipt.context<>'host_application' OR receipt.release_id NOT IN('2027-01-01-draft','2027-01-02')
 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Host legal acceptance does not match this application'; END IF;
 IF application.legal_acceptance_id IS NOT NULL AND application.legal_acceptance_id<>p_acceptance_id
 THEN RAISE EXCEPTION USING ERRCODE='55000',MESSAGE='Host application legal acceptance is immutable'; END IF;
 UPDATE parkshare_private.host_listing_applications SET legal_acceptance_id=p_acceptance_id WHERE id=p_application_id;
 RETURN true;
END $fn$;

-- The six-argument legacy and nine-argument draft creators keep their signatures.
-- A separate final-release creator requires the consumer name, avoiding optional
-- overload ambiguity in PostgREST and retaining all original transactional quotas.
CREATE FUNCTION public.guest_create_participant_with_named_legal(p_id uuid,p_email text,p_vehicle jsonb,p_ip_digest text,p_email_digest text,p_expires_at timestamptz,
 p_release_id text,p_bundle_sha256 text,p_documents jsonb,p_contact_name text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE receipt jsonb;
BEGIN
 IF p_release_id IS DISTINCT FROM '2027-01-02' OR p_contact_name IS NULL OR p_contact_name<>btrim(p_contact_name)
  OR length(p_contact_name) NOT BETWEEN 1 AND 120 OR p_contact_name~'[[:cntrl:]]'
  OR strpos(p_contact_name,chr(8232))>0 OR strpos(p_contact_name,chr(8233))>0
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='A consumer name is required for this legal release'; END IF;
 IF NOT EXISTS(SELECT 1 FROM parkshare_private.legal_policy_releases r WHERE r.release_id=p_release_id
  AND r.bundle_sha256=p_bundle_sha256 AND r.documents=p_documents AND r.review_status='approved')
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='The published legal archive is not registered'; END IF;
 PERFORM public.guest_create_participant(p_id,p_email,p_vehicle,p_ip_digest,p_email_digest,p_expires_at);
 UPDATE parkshare_private.booking_participants SET terms_version=p_release_id,contact_name=p_contact_name WHERE id=p_id;
 receipt=public.record_legal_policy_acceptance(p_id,'guest','driver','guest_checkout',p_release_id,p_bundle_sha256,p_documents);
 RETURN public.guest_resolve_participant(p_id)||jsonb_build_object('legalAcceptance',receipt);
END $fn$;

CREATE FUNCTION public.legal_policy_published_release_ready(p_release_id text,p_bundle_sha256 text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT p_release_id='2027-01-02' AND EXISTS(
  SELECT 1 FROM parkshare_private.legal_policy_releases r WHERE r.release_id=p_release_id AND r.bundle_sha256=p_bundle_sha256
   AND r.review_status='approved' AND parkshare_private.valid_legal_release_documents(r.release_id,r.documents))
 AND EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='parkshare_private.booking_participants'::regclass AND attname='contact_name' AND NOT attisdropped)
 AND EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='parkshare_private.booking_participants'::regclass AND tgname='preserve_guest_legal_acceptance'
  AND tgenabled='O' AND pg_get_triggerdef(oid) LIKE '%contact_name%')
 AND NOT has_function_privilege('anon','public.guest_create_participant_with_named_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb,text)','EXECUTE')
 AND NOT has_function_privilege('authenticated','public.guest_create_participant_with_named_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb,text)','EXECUTE')
 AND has_function_privilege('service_role','public.guest_create_participant_with_named_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb,text)','EXECUTE')
 AND public.legal_policy_acceptances_ready() AND public.booking_legal_copies_ready();
$fn$;

CREATE OR REPLACE FUNCTION parkshare_private.capture_booking_legal_copy() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE held public.booking_holds%rowtype; receipt parkshare_private.legal_policy_acceptances%rowtype;
 listing public.listings%rowtype; driver_name text; driver_email text; host_name text; starts timestamptz; supplier_address text;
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
  SELECT CASE WHEN receipt.release_id='2027-01-02' THEN p.contact_name ELSE 'Guest Driver' END,p.contact_email INTO driver_name,driver_email
   FROM parkshare_private.booking_participants p WHERE p.id=NEW.renter_id AND p.kind='guest';
 ELSIF receipt.release_id='2027-01-02' THEN
  -- This value was validated from profiles.name before payment. Profile edits
  -- while the hosted Checkout is open cannot rewrite or break the agreement.
  driver_name:=held.checkout_metadata->>'legal_consumer_name';
 END IF;
 SELECT p.name INTO host_name FROM public.profiles p WHERE p.id=listing.host_id;
 IF receipt.release_id='2027-01-02' THEN
  driver_name:=btrim(driver_name);
  IF driver_name IS NULL OR length(driver_name) NOT BETWEEN 1 AND 120 OR driver_name~'[[:cntrl:]]'
   OR strpos(driver_name,chr(8232))>0 OR strpos(driver_name,chr(8233))>0 THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='The retained booking agreement needs the consumer name';
  END IF;
 END IF;
 supplier_address:=held.checkout_metadata->>'legal_supplier_address';
 IF supplier_address IS NOT NULL AND(length(supplier_address) NOT BETWEEN 1 AND 500 OR supplier_address<>btrim(supplier_address)
  OR supplier_address~'[[:cntrl:]]' OR strpos(supplier_address,chr(8232))>0 OR strpos(supplier_address,chr(8233))>0)
 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid retained supplier address'; END IF;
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
   'email','info@myparkshare.ca','phone','416-670-0559','city','Vaughan, Ontario','address',supplier_address),
  'startsAt',starts,'endsAt',starts+(NEW.hours::text||' hours')::interval));
 RETURN NEW;
END $fn$;

-- Register the exact archived release before any acceptance can refer to it.
-- The registry remains immutable; an already applied migration must not be replayed.
INSERT INTO parkshare_private.legal_policy_releases(release_id,bundle_sha256,documents,review_status)
 VALUES('2027-01-02','aedc3711088664a4bb8ba644c5fad2ccdaac5fcf0a6b1c929f39172b08f2573f','[{"id":"terms","url":"/legal/versions/2027-01-02/terms.html","sha256":"4a7bf030cdc4f328960d045a001f865a71eba03d7656ed68621ef3fb95b1259a"},{"id":"payments","url":"/legal/versions/2027-01-02/payments.html","sha256":"b953957ed1b16ad5db9337b2248dac3301d818a5a95baa61a62e686c0aee6caa"},{"id":"cancellations","url":"/legal/versions/2027-01-02/cancellations.html","sha256":"43054222c8899d7f87d8945c802c141ec325caf4920cc6759f08894dfc6797cd"},{"id":"liability","url":"/legal/versions/2027-01-02/liability.html","sha256":"d9e5a8f3462b05b5c8a501510b142917896f598b6347b836323c073ece2638eb"},{"id":"privacy","url":"/legal/versions/2027-01-02/privacy.html","sha256":"879efd49aaa3482fe9c5bd5f6f4c13a3545535a4da57ce57c3b522a0fbbfe5aa"}]'::jsonb,'approved');

REVOKE ALL ON FUNCTION parkshare_private.valid_legal_release_documents(text,jsonb),public.legal_policy_published_release_ready(text,text),
 public.guest_create_participant_with_named_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb,text),
 public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb),public.bind_host_application_legal_acceptance(uuid,uuid,uuid),
 public.guest_resolve_participant(uuid),parkshare_private.preserve_guest_legal_acceptance(),parkshare_private.capture_booking_legal_copy() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION parkshare_private.valid_legal_release_documents(text,jsonb),public.legal_policy_published_release_ready(text,text),
 public.guest_create_participant_with_named_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb,text),
 public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb),public.bind_host_application_legal_acceptance(uuid,uuid,uuid),
 public.guest_resolve_participant(uuid),parkshare_private.preserve_guest_legal_acceptance(),parkshare_private.capture_booking_legal_copy() TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
