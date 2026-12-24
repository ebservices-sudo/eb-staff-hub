-- Financat: money in and out of EB Services. Owners (admin role) only.
--
--   finance_accounts      where the money is: Online (bank/card) and Kesh (cash), each with a
--                         starting balance. Balance = starting balance + entries on/after its date.
--   finance_transactions  every income (Hyrje) and expense (Shpenzim), in euros.
--   finance_recurring     monthly costs/income (e.g. the Claude subscription). A daily job books
--                         each one on its day; entries charged in another currency are marked
--                         "to confirm" so the real euro amount can be typed in.
--
-- Additive only. Every table: owners only, plus the secret-PIN "verified session" rule.

CREATE TABLE IF NOT EXISTS public.finance_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('online', 'cash')),
  starting_balance numeric(12, 2) NOT NULL DEFAULT 0,
  starting_date date NOT NULL DEFAULT current_date,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finance_recurring (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  title text NOT NULL,
  category text,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),          -- euros (an estimate when charged in another currency)
  original_amount numeric(12, 2),
  original_currency text NOT NULL DEFAULT 'EUR',
  day_of_month int NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  next_due date NOT NULL,
  account_id uuid REFERENCES public.finance_accounts(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finance_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  title text NOT NULL,
  category text,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),          -- euros
  original_amount numeric(12, 2),
  original_currency text NOT NULL DEFAULT 'EUR',
  occurred_on date NOT NULL DEFAULT current_date,
  account_id uuid REFERENCES public.finance_accounts(id) ON DELETE SET NULL,  -- NULL: history only, not in balances
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  recurring_id uuid REFERENCES public.finance_recurring(id) ON DELETE SET NULL,
  needs_review boolean NOT NULL DEFAULT false,                 -- booked automatically, confirm the real amount
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_transactions_date_idx ON public.finance_transactions (occurred_on DESC);

DROP TRIGGER IF EXISTS finance_transactions_updated ON public.finance_transactions;
CREATE TRIGGER finance_transactions_updated BEFORE UPDATE ON public.finance_transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ───────────── Owners only ─────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['finance_accounts', 'finance_recurring', 'finance_transactions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS "Owners manage finance" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Owners manage finance" ON public.%I FOR ALL TO authenticated '
                   'USING (public.is_admin()) WITH CHECK (public.is_admin())', t);
    EXECUTE format('DROP POLICY IF EXISTS "Require verified session" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Require verified session" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated '
                   'USING ((SELECT public.require_verified_session())) '
                   'WITH CHECK ((SELECT public.require_verified_session()))', t);
  END LOOP;
END $$;

-- ───────────── Monthly entries ─────────────

-- The due date in a given month for a day of the month (31 → last day of shorter months).
CREATE OR REPLACE FUNCTION public.finance_due_in_month(p_month date, p_day int)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT LEAST(
    date_trunc('month', p_month)::date + (p_day - 1),
    (date_trunc('month', p_month) + interval '1 month - 1 day')::date
  );
$$;

-- Books every monthly entry that is due (one entry per missed month) and moves it to next month.
-- Runs daily (pg_cron) and whenever an owner opens Financat.
CREATE OR REPLACE FUNCTION public.finance_run_recurring()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.finance_recurring; n int := 0;
BEGIN
  -- Signed-in callers must be owners with a verified session; the scheduler has no user.
  IF auth.uid() IS NOT NULL AND (
       NOT public.session_verified()
       OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')) THEN
    RAISE EXCEPTION 'Owners only' USING ERRCODE = '42501';
  END IF;
  FOR r IN SELECT * FROM public.finance_recurring WHERE active AND next_due <= current_date FOR UPDATE LOOP
    WHILE r.next_due <= current_date LOOP
      INSERT INTO public.finance_transactions
        (kind, title, category, amount, original_amount, original_currency, occurred_on, account_id,
         recurring_id, needs_review, created_by)
      VALUES (r.kind, r.title, r.category, r.amount, r.original_amount, r.original_currency, r.next_due,
              r.account_id, r.id, r.original_currency <> 'EUR', r.created_by);
      n := n + 1;
      r.next_due := public.finance_due_in_month((r.next_due + interval '1 month')::date, r.day_of_month);
    END LOOP;
    UPDATE public.finance_recurring SET next_due = r.next_due WHERE id = r.id;
  END LOOP;
  RETURN n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finance_run_recurring() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_run_recurring() TO authenticated;

DO $$
BEGIN
  PERFORM cron.schedule('finance-recurring', '7 5 * * *', 'SELECT public.finance_run_recurring()');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron not available; monthly entries are booked when an owner opens Financat.';
END $$;
