-- ============================================================================
-- Migration 019: Remove verified badge from ALL users.
-- Future verified badges are granted manually ONLY by the Owner Super Admin
-- from Admin Panel -> Users (/admin/users).
-- ============================================================================

-- Guarantee new profiles always start unverified
ALTER TABLE public.profiles
  ALTER COLUMN is_verified SET DEFAULT false;

-- One-time safe reset of all currently verified users (respects trigger guard)
DO $$
BEGIN
  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);
  UPDATE public.profiles
  SET is_verified = false,
      updated_at = now()
  WHERE is_verified = true;
END;
$$;
