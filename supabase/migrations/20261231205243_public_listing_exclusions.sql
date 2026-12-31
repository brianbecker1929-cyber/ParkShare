BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- Reversible discovery metadata only. The migration deliberately selects no
-- production fixtures and changes no listing, account or reservation values.
CREATE TABLE parkshare_private.public_listing_exclusions (
  listing_id bigint PRIMARY KEY REFERENCES public.listings(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason = btrim(reason) AND length(reason) BETWEEN 1 AND 240),
  excluded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE parkshare_private.public_listing_exclusions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE parkshare_private.public_listing_exclusions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE parkshare_private.public_listing_exclusions TO service_role;

-- The private schema remains outside the browser Data API. A bounded, invoker
-- RPC lets server endpoints check IDs without exposing private exclusion notes.
CREATE FUNCTION public.excluded_public_listing_ids(p_listing_ids bigint[])
RETURNS TABLE(listing_id bigint)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
BEGIN
  IF p_listing_ids IS NULL OR cardinality(p_listing_ids) > 100
    OR (cardinality(p_listing_ids) > 0 AND array_ndims(p_listing_ids) IS DISTINCT FROM 1)
    OR EXISTS (SELECT 1 FROM unnest(p_listing_ids) AS requested(id) WHERE id IS NULL OR id <= 0)
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid listing visibility request';
  END IF;
  RETURN QUERY
    SELECT e.listing_id
    FROM parkshare_private.public_listing_exclusions e
    WHERE e.listing_id = ANY(p_listing_ids)
    ORDER BY e.listing_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.excluded_public_listing_ids(bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.excluded_public_listing_ids(bigint[]) TO service_role;

-- Filter before the keyset page limit, preserving discovery pagination even
-- when an entire newest page consists of excluded fixtures.
CREATE OR REPLACE FUNCTION public.public_parking_page(p_before_id bigint DEFAULT NULL)
RETURNS TABLE(id bigint, price numeric, spaces integer, lat double precision, lng double precision,
  spots jsonb, time_zone text, rating numeric, review_count bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $fn$
  WITH page AS MATERIALIZED (
    SELECT l.id,l.price,l.spaces,l.lat,l.lng,l.spots,l.time_zone
    FROM public.listings l
    WHERE (p_before_id IS NULL OR l.id < p_before_id)
      AND NOT EXISTS (
        SELECT 1 FROM parkshare_private.public_listing_exclusions e WHERE e.listing_id = l.id
      )
    ORDER BY l.id DESC LIMIT 51
  )
  SELECT p.id,p.price,p.spaces,
    round(p.lat::numeric,2)::double precision,round(p.lng::numeric,2)::double precision,
    coalesce((SELECT jsonb_agg(jsonb_build_object('forRent',s.value->'forRent' = 'true'::jsonb) ORDER BY s.ordinality)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.spots)='array' THEN p.spots ELSE '[]'::jsonb END)
        WITH ORDINALITY s(value,ordinality) WHERE s.ordinality <= 8),'[]'::jsonb),
    p.time_zone,r.rating,r.review_count
  FROM page p
  CROSS JOIN LATERAL (SELECT coalesce(avg(v.rating),0) rating,count(*) review_count
    FROM public.reviews v WHERE v.listing_id=p.id AND v.rating BETWEEN 1 AND 5) r
  ORDER BY p.id DESC;
$fn$;
REVOKE ALL ON FUNCTION public.public_parking_page(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_parking_page(bigint) TO service_role;

-- Only NEW initial checkouts use this RPC. Existing paid and zero-cost
-- extensions call reserve_extension_checkout_hold instead and retain access.
-- Administrators seeding/removing exclusions acquire the same listing advisory
-- locks in sorted order, so this check and an exclusion change serialize.
CREATE OR REPLACE FUNCTION public.reserve_priced_booking_hold(p_listing_id bigint,p_renter_id uuid,p_spot_label text,
  p_starts_at timestamptz,p_ends_at timestamptz,p_expires_at timestamptz,p_quote jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
DECLARE l public.listings%rowtype; hold uuid;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(5118,hashtext(p_renter_id::text));
  PERFORM pg_catalog.pg_advisory_xact_lock(p_listing_id);
  IF EXISTS (SELECT 1 FROM parkshare_private.public_listing_exclusions e WHERE e.listing_id = p_listing_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0081', MESSAGE = 'This parking listing is unavailable for new bookings.';
  END IF;
  SELECT * INTO l FROM public.listings WHERE id=p_listing_id FOR SHARE;
  IF NOT FOUND OR NOT parkshare_private.parking_quote_valid(p_quote)
    OR p_quote->'tariff' IS DISTINCT FROM l.pricing_tariff
    OR (p_quote->>'startsAt')::timestamptz IS DISTINCT FROM p_starts_at
    OR (p_quote->>'endsAt')::timestamptz IS DISTINCT FROM p_ends_at
    OR p_quote->>'timeZone' IS DISTINCT FROM l.time_zone THEN
    RAISE EXCEPTION USING ERRCODE = 'P0077', MESSAGE = 'The parking price changed. Review it before paying';
  END IF;
  hold := public.create_booking_hold(p_listing_id,p_renter_id,p_spot_label,p_starts_at,p_ends_at,p_expires_at);
  UPDATE public.booking_holds SET pricing_quote=p_quote WHERE id=hold;
  RETURN hold;
END;
$fn$;
REVOKE ALL ON FUNCTION public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_priced_booking_hold(bigint,uuid,text,timestamptz,timestamptz,timestamptz,jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
