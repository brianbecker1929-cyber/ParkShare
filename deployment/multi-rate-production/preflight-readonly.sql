-- Prepared proposal only: execute on production only after explicit read-only
-- preflight permission. This SELECT exposes metadata and aggregate counts only.
-- No application readiness RPC, secret, customer row, file access or mutation.
SELECT jsonb_build_object(
  'observed_at_utc', now(),
  'server_version', current_setting('server_version'),
  'table_presence', (
    SELECT jsonb_object_agg(name, to_regclass(name) IS NOT NULL)
    FROM unnest(ARRAY[
      'public.listings','public.bookings','public.booking_holds',
      'public.booking_extensions','public.pending_booking_extensions',
      'public.booking_refund_operations','public.payment_refunds',
      'parkshare_private.host_listing_applications',
      'parkshare_private.host_application_attempts',
      'public.zero_cost_booking_extensions'
    ]) AS name
  ),
  'pricing_columns', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'schema',table_schema,'table',table_name,'column',column_name,'type',data_type
    ) ORDER BY table_name,column_name),'[]'::jsonb)
    FROM information_schema.columns
    WHERE table_schema='public' AND (
      (table_name='listings' AND column_name='pricing_tariff')
      OR (table_name IN ('bookings','booking_holds','booking_extensions','pending_booking_extensions')
        AND column_name IN ('pricing_quote','accepted_pricing_quote','previous_pricing_quote','cancellation_policy_version'))
    )
  ),
  'row_counts', jsonb_build_object(
    'listings',(SELECT count(*) FROM public.listings),
    'bookings',(SELECT count(*) FROM public.bookings),
    'booking_extensions',(SELECT count(*) FROM public.booking_extensions)
  ),
  'legacy_price_review', (
    SELECT jsonb_build_object(
      'null_or_below_one_dollar',count(*) FILTER (WHERE price IS NULL OR price < 1),
      'fractional_cents',count(*) FILTER (WHERE price * 100 <> trunc(price * 100)),
      'above_supported_tariff_cents',count(*) FILTER (WHERE price * 100 > 9007199254740991)
    ) FROM public.listings
  ),
  'functions', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'schema',n.nspname,'signature',p.oid::regprocedure::text,
      'security_definer',p.prosecdef,
      'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
      'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
      'service_execute',has_function_privilege('service_role',p.oid,'EXECUTE')
    ) ORDER BY n.nspname,p.proname,p.oid),'[]'::jsonb)
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','parkshare_private') AND p.proname IN (
      'host_listing_application','settle_initial_booking_checkout',
      'apply_paid_booking_extension','apply_zero_cost_booking_extension',
      'reserve_priced_booking_hold','reconcile_payment_refunds',
      'scheduled_cancellation_policy_version','enforce_accepted_cancellation_notice'
    )
  )
) AS preflight;
