-- Secret PIN: a second step after email + password.
--
-- How a session is blocked until the PIN step is done:
--   Every Supabase access token carries a `session_id`. A session counts as "verified" only when
--   public.auth_session_gate has a row for it, and only the server (service_role) can write that
--   table. Every CRM table gets an extra RESTRICTIVE policy that requires a verified session, so a
--   session that only passed the password step gets an error (403) on every read and write, even
--   when the API is called directly. Restrictive policies are ANDed with the existing ones and
--   never loosen them.
--
-- The PIN hash (bcrypt, pgcrypto) lives in a table that no client role can read. PIN checks,
-- attempt counting and locks run only in SECURITY DEFINER functions that only service_role (our
-- server, which reads the real IP from Cloudflare) may call.
--
-- Additive only: no existing table, column or policy is changed or dropped.

-- ───────────────────────────── Tables ─────────────────────────────

CREATE TABLE IF NOT EXISTS public.user_pin_secrets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_security (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_set_at timestamptz,
  failed_streak int NOT NULL DEFAULT 0,      -- wrong PINs in a row (5 → 15-minute lock)
  failed_total int NOT NULL DEFAULT 0,       -- wrong PINs since the last PIN success (10 → owner lock)
  locked_until timestamptz,
  admin_locked boolean NOT NULL DEFAULT false,
  admin_locked_at timestamptz,
  last_pin_success_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_known_ips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ip inet NOT NULL,
  device text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, ip)
);

CREATE TABLE IF NOT EXISTS public.user_login_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  ip inet,
  device text,
  pin_asked boolean NOT NULL DEFAULT false,
  result text NOT NULL CHECK (result IN ('known_ip', 'pin_ok', 'pin_created', 'pin_failed', 'locked', 'admin_locked'))
);
CREATE INDEX IF NOT EXISTS user_login_events_user_idx ON public.user_login_events (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.pin_failed_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pin_failed_attempts_ip_idx ON public.pin_failed_attempts (ip, created_at DESC);
CREATE INDEX IF NOT EXISTS pin_failed_attempts_user_idx ON public.pin_failed_attempts (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.auth_session_gate (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'verified' CHECK (status IN ('verified')),
  ip inet,
  verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_session_gate_user_idx ON public.auth_session_gate (user_id);

-- ───────────────────────────── Grants and RLS ─────────────────────────────

ALTER TABLE public.user_pin_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_security ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_known_ips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_login_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pin_failed_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_session_gate ENABLE ROW LEVEL SECURITY;

-- Secrets and the session gate: no client access at all (no policies, no grants).
REVOKE ALL ON public.user_pin_secrets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.auth_session_gate FROM PUBLIC, anon, authenticated;
-- The rest: clients may only read (and delete known IPs); all writes go through the functions below.
REVOKE ALL ON public.user_security, public.user_known_ips, public.user_login_events,
  public.pin_failed_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_security, public.user_login_events, public.pin_failed_attempts TO authenticated;
GRANT SELECT, DELETE ON public.user_known_ips TO authenticated;

CREATE POLICY "Own or owner reads security state" ON public.user_security FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Own or owner reads known IPs" ON public.user_known_ips FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Own or owner removes known IPs" ON public.user_known_ips FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Own or owner reads login history" ON public.user_login_events FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Owners read failed PIN attempts" ON public.pin_failed_attempts FOR SELECT TO authenticated
  USING (public.is_admin());

-- ───────────────────────────── The session gate ─────────────────────────────

-- True when the caller's current session passed the PIN step (or a known-IP login).
CREATE OR REPLACE FUNCTION public.session_verified()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.auth_session_gate g
    WHERE g.session_id = NULLIF(auth.jwt() ->> 'session_id', '')::uuid
      AND g.user_id = auth.uid()
  );
$$;
REVOKE EXECUTE ON FUNCTION public.session_verified() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_verified() TO authenticated, service_role;

-- Used by the restrictive policies: raises 42501 (PostgREST answers 403) instead of returning
-- silently empty results, so a pending session clearly fails.
CREATE OR REPLACE FUNCTION public.require_verified_session()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.session_verified() THEN
    RAISE EXCEPTION 'PIN verification required' USING ERRCODE = '42501', HINT = 'pin_required';
  END IF;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.require_verified_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.require_verified_session() TO authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'user_roles', 'leads', 'calls', 'tasks', 'activities', 'proposals', 'proposal_items',
    'contracts', 'contract_items', 'deals', 'lead_analyses', 'scoring_settings', 'api_usage_log',
    'user_security', 'user_known_ips', 'user_login_events', 'pin_failed_attempts'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Require verified session" ON public.%I', t);
      EXECUTE format(
        'CREATE POLICY "Require verified session" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated '
        'USING ((SELECT public.require_verified_session())) '
        'WITH CHECK ((SELECT public.require_verified_session()))', t);
    END IF;
  END LOOP;
END $$;

-- ───────────────────────────── Helpers ─────────────────────────────

-- Exactly 4 digits, not all the same digit, not a straight run (1234, 4321, 0123, 9876 …).
CREATE OR REPLACE FUNCTION public.pin_is_weak(p text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p IS NULL
      OR p !~ '^[0-9]{4}$'
      OR p ~ '^(.)\1{3}$'
      OR p IN ('0123', '1234', '2345', '3456', '4567', '5678', '6789',
               '9876', '8765', '7654', '6543', '5432', '4321', '3210');
$$;

CREATE OR REPLACE FUNCTION public._pin_admin_check()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.session_verified()
     OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Owners only' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- State returned to the PIN screen. Never includes anything about the PIN itself.
CREATE OR REPLACE FUNCTION public._pin_state(p_user uuid, p_state text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'state', p_state,
    'attempts_left', GREATEST(0, LEAST(5 - s.failed_streak, 10 - s.failed_total)),
    'locked_until', CASE WHEN s.locked_until > now() THEN s.locked_until END
  )
  FROM public.user_security s WHERE s.user_id = p_user;
$$;

CREATE OR REPLACE FUNCTION public._pin_mark_verified(p_user uuid, p_session uuid, p_ip inet, p_device text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.auth_session_gate (session_id, user_id, ip)
  VALUES (p_session, p_user, p_ip)
  ON CONFLICT (session_id) DO NOTHING;
  IF p_ip IS NOT NULL THEN
    INSERT INTO public.user_known_ips (user_id, ip, device)
    VALUES (p_user, p_ip, p_device)
    ON CONFLICT (user_id, ip) DO UPDATE SET last_seen_at = now(), device = EXCLUDED.device;
  END IF;
END;
$$;

-- Lock checks shared by status / create / verify. Returns a state or NULL when not locked.
CREATE OR REPLACE FUNCTION public._pin_lock_state(p_user uuid, p_ip inet)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE s public.user_security;
BEGIN
  SELECT * INTO s FROM public.user_security WHERE user_id = p_user;
  IF s.admin_locked THEN RETURN 'admin_locked'; END IF;
  IF s.locked_until > now() THEN RETURN 'locked'; END IF;
  -- Per IP: at most 10 wrong PINs per hour, across all accounts.
  IF p_ip IS NOT NULL AND (
    SELECT count(*) FROM public.pin_failed_attempts
    WHERE ip = p_ip AND created_at > now() - interval '1 hour') >= 10 THEN
    RETURN 'ip_limited';
  END IF;
  RETURN NULL;
END;
$$;

-- ───────────────────────────── Server functions (service_role only) ─────────────────────────────

-- Called right after the password step and whenever the app opens with a session that isn't
-- verified yet. Known IP → verified at once. Otherwise tells the app which PIN screen to show.
CREATE OR REPLACE FUNCTION public.pin_status(p_user uuid, p_session uuid, p_ip inet, p_device text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE lock text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.sessions WHERE id = p_session AND user_id = p_user) THEN
    RETURN jsonb_build_object('state', 'signed_out');
  END IF;
  INSERT INTO public.user_security (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;

  lock := public._pin_lock_state(p_user, NULL);
  IF lock IS NOT NULL THEN
    RETURN public._pin_state(p_user, lock);
  END IF;
  IF EXISTS (SELECT 1 FROM public.auth_session_gate WHERE session_id = p_session AND user_id = p_user) THEN
    RETURN jsonb_build_object('state', 'ok');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_pin_secrets WHERE user_id = p_user) THEN
    RETURN public._pin_state(p_user, 'create_pin');
  END IF;
  IF p_ip IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_known_ips WHERE user_id = p_user AND ip = p_ip) THEN
    PERFORM public._pin_mark_verified(p_user, p_session, p_ip, p_device);
    INSERT INTO public.user_login_events (user_id, ip, device, pin_asked, result)
    VALUES (p_user, p_ip, p_device, false, 'known_ip');
    RETURN jsonb_build_object('state', 'ok');
  END IF;
  RETURN public._pin_state(p_user, 'enter_pin');
END;
$$;

-- First PIN (first login, or after an owner reset). Only when the user has no PIN.
CREATE OR REPLACE FUNCTION public.pin_create(p_user uuid, p_session uuid, p_ip inet, p_device text, p_pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE lock text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.sessions WHERE id = p_session AND user_id = p_user) THEN
    RETURN jsonb_build_object('state', 'signed_out');
  END IF;
  INSERT INTO public.user_security (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
  PERFORM 1 FROM public.user_security WHERE user_id = p_user FOR UPDATE;
  lock := public._pin_lock_state(p_user, NULL);
  IF lock IS NOT NULL THEN RETURN public._pin_state(p_user, lock); END IF;
  IF EXISTS (SELECT 1 FROM public.user_pin_secrets WHERE user_id = p_user) THEN
    RETURN public._pin_state(p_user, 'enter_pin');
  END IF;
  IF public.pin_is_weak(p_pin) THEN
    RETURN jsonb_build_object('state', 'create_pin', 'error', 'weak_pin');
  END IF;

  INSERT INTO public.user_pin_secrets (user_id, pin_hash)
  VALUES (p_user, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)));
  UPDATE public.user_security
     SET pin_set_at = now(), failed_streak = 0, failed_total = 0, locked_until = NULL,
         last_pin_success_at = now(), updated_at = now()
   WHERE user_id = p_user;
  PERFORM public._pin_mark_verified(p_user, p_session, p_ip, p_device);
  INSERT INTO public.user_login_events (user_id, ip, device, pin_asked, result)
  VALUES (p_user, p_ip, p_device, true, 'pin_created');
  RETURN jsonb_build_object('state', 'ok');
END;
$$;

-- Records one wrong PIN and applies the locks. Caller holds the user_security row lock.
CREATE OR REPLACE FUNCTION public._pin_register_failure(p_user uuid, p_ip inet, p_device text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s public.user_security; result text := 'pin_failed'; state text := 'wrong_pin';
BEGIN
  INSERT INTO public.pin_failed_attempts (user_id, ip) VALUES (p_user, p_ip);
  UPDATE public.user_security
     SET failed_streak = failed_streak + 1, failed_total = failed_total + 1, updated_at = now()
   WHERE user_id = p_user
  RETURNING * INTO s;
  IF s.failed_total >= 10 THEN
    UPDATE public.user_security
       SET admin_locked = true, admin_locked_at = now(), failed_streak = 0, locked_until = NULL
     WHERE user_id = p_user;
    result := 'admin_locked'; state := 'admin_locked';
  ELSIF s.failed_streak >= 5 THEN
    UPDATE public.user_security
       SET locked_until = now() + interval '15 minutes', failed_streak = 0
     WHERE user_id = p_user;
    result := 'locked'; state := 'locked';
  END IF;
  INSERT INTO public.user_login_events (user_id, ip, device, pin_asked, result)
  VALUES (p_user, p_ip, p_device, true, result);
  RETURN public._pin_state(p_user, state);
END;
$$;

CREATE OR REPLACE FUNCTION public.pin_verify(p_user uuid, p_session uuid, p_ip inet, p_device text, p_pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE lock text; h text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.sessions WHERE id = p_session AND user_id = p_user) THEN
    RETURN jsonb_build_object('state', 'signed_out');
  END IF;
  INSERT INTO public.user_security (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
  PERFORM 1 FROM public.user_security WHERE user_id = p_user FOR UPDATE;
  lock := public._pin_lock_state(p_user, p_ip);
  IF lock IS NOT NULL THEN RETURN public._pin_state(p_user, lock); END IF;

  SELECT pin_hash INTO h FROM public.user_pin_secrets WHERE user_id = p_user;
  IF h IS NULL THEN RETURN public._pin_state(p_user, 'create_pin'); END IF;

  IF p_pin ~ '^[0-9]{4}$' AND extensions.crypt(p_pin, h) = h THEN
    UPDATE public.user_security
       SET failed_streak = 0, failed_total = 0, locked_until = NULL,
           last_pin_success_at = now(), updated_at = now()
     WHERE user_id = p_user;
    PERFORM public._pin_mark_verified(p_user, p_session, p_ip, p_device);
    INSERT INTO public.user_login_events (user_id, ip, device, pin_asked, result)
    VALUES (p_user, p_ip, p_device, true, 'pin_ok');
    RETURN jsonb_build_object('state', 'ok');
  END IF;
  RETURN public._pin_register_failure(p_user, p_ip, p_device);
END;
$$;

-- Change the PIN from the profile: password + current PIN + new PIN. Needs a verified session.
-- A wrong password or wrong current PIN counts as a wrong PIN attempt.
-- Clears the user's known IPs, so the new PIN is asked on every IP again.
CREATE OR REPLACE FUNCTION public.pin_change(p_user uuid, p_session uuid, p_ip inet, p_device text,
  p_password text, p_current text, p_new text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE lock text; h text; pw text; res jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.auth_session_gate WHERE session_id = p_session AND user_id = p_user) THEN
    RETURN jsonb_build_object('state', 'signed_out');
  END IF;
  PERFORM 1 FROM public.user_security WHERE user_id = p_user FOR UPDATE;
  lock := public._pin_lock_state(p_user, p_ip);
  IF lock IS NOT NULL THEN RETURN public._pin_state(p_user, lock); END IF;

  SELECT encrypted_password INTO pw FROM auth.users WHERE id = p_user;
  SELECT pin_hash INTO h FROM public.user_pin_secrets WHERE user_id = p_user;
  IF pw IS NULL OR pw = '' OR extensions.crypt(coalesce(p_password, ''), pw) <> pw THEN
    res := public._pin_register_failure(p_user, p_ip, p_device);
    RETURN res || jsonb_build_object('error', 'wrong_password');
  END IF;
  IF h IS NULL OR coalesce(p_current, '') !~ '^[0-9]{4}$' OR extensions.crypt(p_current, h) <> h THEN
    res := public._pin_register_failure(p_user, p_ip, p_device);
    RETURN res || jsonb_build_object('error', 'wrong_pin');
  END IF;
  IF public.pin_is_weak(p_new) THEN
    RETURN jsonb_build_object('state', 'ok', 'error', 'weak_pin');
  END IF;

  UPDATE public.user_pin_secrets
     SET pin_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), updated_at = now()
   WHERE user_id = p_user;
  UPDATE public.user_security
     SET pin_set_at = now(), failed_streak = 0, failed_total = 0, locked_until = NULL, updated_at = now()
   WHERE user_id = p_user;
  DELETE FROM public.user_known_ips WHERE user_id = p_user;
  RETURN jsonb_build_object('state', 'ok', 'changed', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.pin_is_weak(text),
  public._pin_admin_check(),
  public._pin_state(uuid, text),
  public._pin_mark_verified(uuid, uuid, inet, text),
  public._pin_lock_state(uuid, inet),
  public._pin_register_failure(uuid, inet, text),
  public.pin_status(uuid, uuid, inet, text),
  public.pin_create(uuid, uuid, inet, text, text),
  public.pin_verify(uuid, uuid, inet, text, text),
  public.pin_change(uuid, uuid, inet, text, text, text, text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.pin_status(uuid, uuid, inet, text),
  public.pin_create(uuid, uuid, inet, text, text),
  public.pin_verify(uuid, uuid, inet, text, text),
  public.pin_change(uuid, uuid, inet, text, text, text, text)
TO service_role;

-- ───────────────────────────── Owner actions (from the CRM) ─────────────────────────────

-- Forgot PIN: removes the PIN, known IPs and any lock. The user creates a new PIN at next login.
CREATE OR REPLACE FUNCTION public.admin_pin_reset(p_target uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public._pin_admin_check();
  DELETE FROM public.user_pin_secrets WHERE user_id = p_target;
  DELETE FROM public.user_known_ips WHERE user_id = p_target;
  INSERT INTO public.user_security (user_id) VALUES (p_target) ON CONFLICT DO NOTHING;
  UPDATE public.user_security
     SET pin_set_at = NULL, failed_streak = 0, failed_total = 0, locked_until = NULL,
         admin_locked = false, admin_locked_at = NULL, updated_at = now()
   WHERE user_id = p_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_unlock(p_target uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public._pin_admin_check();
  UPDATE public.user_security
     SET failed_streak = 0, failed_total = 0, locked_until = NULL,
         admin_locked = false, admin_locked_at = NULL, updated_at = now()
   WHERE user_id = p_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_clear_known_ips(p_target uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public._pin_admin_check();
  DELETE FROM public.user_known_ips WHERE user_id = p_target;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_pin_reset(uuid), public.admin_unlock(uuid),
  public.admin_clear_known_ips(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_pin_reset(uuid), public.admin_unlock(uuid),
  public.admin_clear_known_ips(uuid) TO authenticated;

-- ───────────────────────────── Password changes clear known IPs ─────────────────────────────

CREATE OR REPLACE FUNCTION public.on_auth_password_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password THEN
    DELETE FROM public.user_known_ips WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.on_auth_password_changed() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_password_changed ON auth.users;
CREATE TRIGGER on_auth_password_changed
  AFTER UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.on_auth_password_changed();

-- ───────────────────────────── Cleanup ─────────────────────────────

CREATE OR REPLACE FUNCTION public.security_cleanup()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.auth_session_gate g
   WHERE NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id = g.session_id);
  DELETE FROM public.user_login_events WHERE created_at < now() - interval '1 year';
  DELETE FROM public.pin_failed_attempts WHERE created_at < now() - interval '1 year';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.security_cleanup() FROM PUBLIC, anon, authenticated;

-- Daily at 03:17 UTC, when pg_cron is available (Supabase: Database → Extensions → pg_cron).
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.schedule('security-cleanup', '17 3 * * *', 'SELECT public.security_cleanup()');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron not available; run SELECT public.security_cleanup() now and then.';
END $$;
