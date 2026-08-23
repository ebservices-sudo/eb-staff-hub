CREATE TYPE public.contract_status AS ENUM ('draft','sent','signed','declined','expired');

CREATE TABLE public.contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  client text NOT NULL,
  client_legal_name text,
  contact_person text,
  client_address text,
  client_email text,
  client_phone text,
  client_tax_id text,
  title text NOT NULL,
  intro text,
  terms text,
  plan text,
  status public.contract_status NOT NULL DEFAULT 'draft',
  vat_rate numeric NOT NULL DEFAULT 18,
  vat_enabled boolean NOT NULL DEFAULT true,
  billing_cycle text NOT NULL DEFAULT 'monthly',
  start_date date,
  end_date date,
  valid_until date,
  signer_name text,
  signed_at timestamptz,
  notes text,
  public_token uuid NOT NULL DEFAULT gen_random_uuid(),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contracts_public_token_key ON public.contracts(public_token);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contracts TO authenticated;
GRANT ALL ON public.contracts TO service_role;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage contracts" ON public.contracts FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE TRIGGER contracts_updated BEFORE UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.contract_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  group_label text,
  plan_label text,
  description text NOT NULL,
  includes text,
  period text,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contract_items TO authenticated;
GRANT ALL ON public.contract_items TO service_role;
ALTER TABLE public.contract_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage contract items" ON public.contract_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.proposals
  ADD COLUMN IF NOT EXISTS vat_rate numeric NOT NULL DEFAULT 18,
  ADD COLUMN IF NOT EXISTS vat_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_token uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS proposals_public_token_key ON public.proposals(public_token);

ALTER TABLE public.proposal_items
  ADD COLUMN IF NOT EXISTS group_label text,
  ADD COLUMN IF NOT EXISTS plan_label text,
  ADD COLUMN IF NOT EXISTS includes text,
  ADD COLUMN IF NOT EXISTS period text;