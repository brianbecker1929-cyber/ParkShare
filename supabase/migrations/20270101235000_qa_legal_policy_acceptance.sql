-- Additive draft-policy audit infrastructure. This migration does not enable
-- the release, change any booking/price/cancellation, or alter the legacy RPC.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

CREATE FUNCTION parkshare_private.valid_qa_legal_documents(p_documents jsonb) RETURNS boolean
 LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE item jsonb; seen text[]='{}';
BEGIN
 IF p_documents IS NULL OR jsonb_typeof(p_documents)<>'array' THEN RETURN false; END IF;
 IF jsonb_array_length(p_documents) NOT BETWEEN 1 AND 12 THEN RETURN false; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_documents) LOOP
  IF jsonb_typeof(item)<>'object' OR item->>'id' IS NULL OR item->>'id'!~'^[a-z][a-z0-9-]{0,59}$'
   OR item->>'id'=ANY(seen) OR item->>'sha256' IS NULL OR item->>'sha256'!~'^[0-9a-f]{64}$'
   OR item->>'url' IS DISTINCT FROM '/legal/versions/2027-01-01-draft/'||(item->>'id')||'.html'
  THEN RETURN false; END IF;
  seen=array_append(seen,item->>'id');
 END LOOP;
 RETURN true;
END $fn$;

CREATE TABLE parkshare_private.legal_policy_releases(
 release_id text PRIMARY KEY CHECK(release_id='2027-01-01-draft'),
 bundle_sha256 text NOT NULL CHECK(bundle_sha256~'^[0-9a-f]{64}$'),
 documents jsonb NOT NULL CHECK(parkshare_private.valid_qa_legal_documents(documents)),
 review_status text NOT NULL DEFAULT 'qa_draft' CHECK(review_status='qa_draft'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE parkshare_private.legal_policy_acceptances(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 -- Keep a stable audit subject without changing existing profile-deletion
 -- semantics. Only the service RPC can validate and insert that subject.
 subject_id uuid NOT NULL,
 subject_kind text NOT NULL CHECK(subject_kind IN('registered','guest')),
 role text NOT NULL CHECK(role IN('driver','host')),
 context text NOT NULL,
 release_id text NOT NULL REFERENCES parkshare_private.legal_policy_releases(release_id) ON DELETE RESTRICT,
 bundle_sha256 text NOT NULL CHECK(bundle_sha256~'^[0-9a-f]{64}$'),
 accepted_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT legal_policy_acceptance_context CHECK(
  (subject_kind='guest' AND role='driver' AND context='guest_checkout')
  OR(subject_kind='registered' AND role='driver' AND context IN('driver_terms','driver_checkout','account_signup'))
  OR(subject_kind='registered' AND role='host' AND context IN('host_terms','host_onboarding','host_application','account_signup'))),
 UNIQUE(subject_id,subject_kind,role,context,release_id)
);
ALTER TABLE parkshare_private.legal_policy_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE parkshare_private.legal_policy_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parkshare_private.legal_policy_releases,parkshare_private.legal_policy_acceptances FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA parkshare_private TO service_role;
GRANT SELECT,INSERT ON parkshare_private.legal_policy_releases,parkshare_private.legal_policy_acceptances TO service_role;

CREATE FUNCTION parkshare_private.reject_legal_policy_history_change() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 RAISE EXCEPTION USING ERRCODE='55000',MESSAGE='Legal policy audit history is immutable';
END $fn$;
CREATE TRIGGER preserve_legal_policy_releases BEFORE UPDATE OR DELETE ON parkshare_private.legal_policy_releases
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.reject_legal_policy_history_change();
CREATE TRIGGER preserve_legal_policy_acceptances BEFORE UPDATE OR DELETE ON parkshare_private.legal_policy_acceptances
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.reject_legal_policy_history_change();

CREATE FUNCTION public.record_legal_policy_acceptance(p_subject_id uuid,p_subject_kind text,p_role text,p_context text,
 p_release_id text,p_bundle_sha256 text,p_documents jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE account_role text; participant parkshare_private.booking_participants%rowtype;
 release parkshare_private.legal_policy_releases%rowtype; receipt parkshare_private.legal_policy_acceptances%rowtype;
BEGIN
 IF p_subject_id IS NULL OR p_subject_kind IS NULL OR p_subject_kind NOT IN('registered','guest')
  OR p_role IS NULL OR p_role NOT IN('driver','host') OR p_context IS NULL
  OR p_release_id IS DISTINCT FROM '2027-01-01-draft' OR p_bundle_sha256 IS NULL OR p_bundle_sha256!~'^[0-9a-f]{64}$'
  OR NOT parkshare_private.valid_qa_legal_documents(p_documents)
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
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Guest legal acceptance is not permitted'; END IF;
 END IF;
 -- First use pins the exact server manifest. A reused release ID with changed
 -- bytes fails before it can create or claim an acceptance.
 INSERT INTO parkshare_private.legal_policy_releases(release_id,bundle_sha256,documents)
 VALUES(p_release_id,p_bundle_sha256,p_documents) ON CONFLICT DO NOTHING;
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

-- Accept one explicitly versioned QA draft in addition to the exact legacy
-- version. No existing participant is updated by this constraint change.
ALTER TABLE parkshare_private.booking_participants DROP CONSTRAINT booking_participant_kind;
ALTER TABLE parkshare_private.booking_participants ADD CONSTRAINT booking_participant_kind CHECK(
 (kind='registered' AND registered_profile_id IS NOT NULL AND registered_profile_id=id AND contact_email IS NULL AND vehicle IS NULL AND expires_at IS NULL AND terms_version IS NULL AND terms_accepted_at IS NULL)
 OR(kind='guest' AND registered_profile_id IS NULL AND contact_email IS NOT NULL AND vehicle IS NOT NULL AND length(contact_email) BETWEEN 3 AND 254
  AND jsonb_typeof(vehicle)='object' AND expires_at IS NOT NULL AND terms_version IS NOT NULL
  AND terms_version IN('guest-checkout-2026-12-31','2027-01-01-draft') AND terms_accepted_at IS NOT NULL));

CREATE FUNCTION public.guest_create_participant_with_legal(p_id uuid,p_email text,p_vehicle jsonb,p_ip_digest text,p_email_digest text,p_expires_at timestamptz,
 p_release_id text,p_bundle_sha256 text,p_documents jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE receipt jsonb;
BEGIN
 IF p_release_id IS DISTINCT FROM '2027-01-01-draft' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Unsupported draft legal release'; END IF;
 -- Reuse every original identity, vehicle, expiry and quota check. A later
 -- failure rolls back the identity, quota attempt and legal audit together.
 PERFORM public.guest_create_participant(p_id,p_email,p_vehicle,p_ip_digest,p_email_digest,p_expires_at);
 UPDATE parkshare_private.booking_participants SET terms_version=p_release_id WHERE id=p_id;
 receipt=public.record_legal_policy_acceptance(p_id,'guest','driver','guest_checkout',p_release_id,p_bundle_sha256,p_documents);
 RETURN public.guest_resolve_participant(p_id)||jsonb_build_object('legalAcceptance',receipt);
END $fn$;

CREATE FUNCTION parkshare_private.preserve_guest_legal_acceptance() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF NEW.terms_version IS DISTINCT FROM OLD.terms_version OR NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at THEN
  -- Only a brand-new identity, before its first hold or audit, can graduate
  -- from the legacy creator into this transaction's versioned QA creator.
  IF OLD.kind<>'guest' OR OLD.created_at<>now() OR OLD.initial_hold_id IS NOT NULL OR OLD.booking_id IS NOT NULL
   OR OLD.terms_version<>'guest-checkout-2026-12-31' OR NEW.terms_version<>'2027-01-01-draft'
   OR NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at
   OR EXISTS(SELECT 1 FROM parkshare_private.legal_policy_acceptances WHERE subject_id=OLD.id AND subject_kind='guest')
  THEN RAISE EXCEPTION USING ERRCODE='55000',MESSAGE='Accepted guest legal terms are immutable'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER preserve_guest_legal_acceptance BEFORE UPDATE OF terms_version,terms_accepted_at ON parkshare_private.booking_participants
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.preserve_guest_legal_acceptance();

ALTER TABLE parkshare_private.host_listing_applications ADD COLUMN legal_acceptance_id uuid
 REFERENCES parkshare_private.legal_policy_acceptances(id) ON DELETE RESTRICT;
CREATE FUNCTION public.bind_host_application_legal_acceptance(p_actor_id uuid,p_application_id uuid,p_acceptance_id uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE application parkshare_private.host_listing_applications%rowtype;
 receipt parkshare_private.legal_policy_acceptances%rowtype;
BEGIN
 SELECT * INTO application FROM parkshare_private.host_listing_applications WHERE id=p_application_id FOR UPDATE;
 IF NOT FOUND OR application.host_id<>p_actor_id OR application.status<>'draft'
 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Draft Host application is not available'; END IF;
 SELECT * INTO receipt FROM parkshare_private.legal_policy_acceptances WHERE id=p_acceptance_id;
 IF NOT FOUND OR receipt.subject_id<>p_actor_id OR receipt.subject_kind<>'registered' OR receipt.role<>'host'
  OR receipt.context<>'host_application' OR receipt.release_id<>'2027-01-01-draft'
 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Host legal acceptance does not match this application'; END IF;
 IF application.legal_acceptance_id IS NOT NULL AND application.legal_acceptance_id<>p_acceptance_id
 THEN RAISE EXCEPTION USING ERRCODE='55000',MESSAGE='Host application legal acceptance is immutable'; END IF;
 UPDATE parkshare_private.host_listing_applications SET legal_acceptance_id=p_acceptance_id WHERE id=p_application_id;
 RETURN true;
END $fn$;

CREATE FUNCTION parkshare_private.preserve_host_application_legal_acceptance() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF OLD.legal_acceptance_id IS NOT NULL AND NEW.legal_acceptance_id IS DISTINCT FROM OLD.legal_acceptance_id
 THEN RAISE EXCEPTION USING ERRCODE='55000',MESSAGE='Host application legal acceptance is immutable'; END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER preserve_host_application_legal_acceptance BEFORE UPDATE OF legal_acceptance_id ON parkshare_private.host_listing_applications
 FOR EACH ROW EXECUTE FUNCTION parkshare_private.preserve_host_application_legal_acceptance();

REVOKE ALL ON FUNCTION parkshare_private.valid_qa_legal_documents(jsonb),parkshare_private.reject_legal_policy_history_change(),
 parkshare_private.preserve_guest_legal_acceptance(),public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb),
 public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb),
 public.bind_host_application_legal_acceptance(uuid,uuid,uuid),parkshare_private.preserve_host_application_legal_acceptance() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION parkshare_private.valid_qa_legal_documents(jsonb),parkshare_private.preserve_guest_legal_acceptance(),
 public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb),
 public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamptz,text,text,jsonb),
 public.bind_host_application_legal_acceptance(uuid,uuid,uuid) TO service_role;

CREATE FUNCTION public.legal_policy_acceptances_ready() RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT
 (SELECT count(*)=2 AND bool_and(c.relrowsecurity
  AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
  AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
  AND has_table_privilege('service_role',c.oid,'SELECT,INSERT')
  AND NOT has_table_privilege('service_role',c.oid,'UPDATE,DELETE'))
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='parkshare_private' AND c.relname IN('legal_policy_releases','legal_policy_acceptances'))
 AND(SELECT count(*)=4 AND bool_and(t.tgenabled='O') FROM pg_trigger t
  WHERE(t.tgrelid='parkshare_private.legal_policy_releases'::regclass AND t.tgname='preserve_legal_policy_releases')
   OR(t.tgrelid='parkshare_private.legal_policy_acceptances'::regclass AND t.tgname='preserve_legal_policy_acceptances')
   OR(t.tgrelid='parkshare_private.booking_participants'::regclass AND t.tgname='preserve_guest_legal_acceptance')
   OR(t.tgrelid='parkshare_private.host_listing_applications'::regclass AND t.tgname='preserve_host_application_legal_acceptance'))
 AND NOT EXISTS(SELECT 1 FROM (VALUES
  ('public.record_legal_policy_acceptance(uuid,text,text,text,text,text,jsonb)'),
  ('public.bind_host_application_legal_acceptance(uuid,uuid,uuid)'),
  ('public.guest_create_participant_with_legal(uuid,text,jsonb,text,text,timestamp with time zone,text,text,jsonb)')) v(signature)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(v.signature) WHERE p.oid IS NULL
   OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE')
   OR NOT has_function_privilege('service_role',p.oid,'EXECUTE'));
$fn$;
REVOKE ALL ON FUNCTION public.legal_policy_acceptances_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.legal_policy_acceptances_ready() TO service_role;
COMMIT;
