ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS retail_price numeric,
  ADD COLUMN IF NOT EXISTS wholesale_price numeric,
  ADD COLUMN IF NOT EXISTS vip_price numeric,
  ADD COLUMN IF NOT EXISTS corporate_price numeric;

UPDATE public.products
SET retail_price = coalesce(retail_price, selling_price),
    wholesale_price = coalesce(wholesale_price, selling_price),
    vip_price = coalesce(vip_price, selling_price),
    corporate_price = coalesce(corporate_price, selling_price);

ALTER TABLE public.products
  ALTER COLUMN retail_price SET DEFAULT 0,
  ALTER COLUMN wholesale_price SET DEFAULT 0,
  ALTER COLUMN vip_price SET DEFAULT 0,
  ALTER COLUMN corporate_price SET DEFAULT 0,
  ALTER COLUMN retail_price SET NOT NULL,
  ALTER COLUMN wholesale_price SET NOT NULL,
  ALTER COLUMN vip_price SET NOT NULL,
  ALTER COLUMN corporate_price SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.cash_register_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  opened_by uuid NOT NULL DEFAULT auth.uid(),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  opened_amount numeric NOT NULL DEFAULT 0,
  closing_amount numeric,
  expected_amount numeric,
  difference_amount numeric,
  status text NOT NULL DEFAULT 'open',
  notes text,
  CONSTRAINT cash_register_shift_status_check CHECK (status IN ('open', 'closed')),
  CONSTRAINT cash_register_shift_opened_amount_check CHECK (opened_amount >= 0),
  CONSTRAINT cash_register_shift_closed_amount_check CHECK (closing_amount IS NULL OR closing_amount >= 0)
);

CREATE INDEX IF NOT EXISTS cash_register_shifts_owner_status_idx
  ON public.cash_register_shifts(user_id, status, opened_at DESC);

ALTER TABLE public.cash_register_shifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS owner_cash_register_shifts ON public.cash_register_shifts;
CREATE POLICY owner_cash_register_shifts ON public.cash_register_shifts
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()) AND opened_by = (select auth.uid()));

DROP POLICY IF EXISTS active_cash_register_shifts ON public.cash_register_shifts;
CREATE POLICY active_cash_register_shifts ON public.cash_register_shifts
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select public.is_account_active()))
  WITH CHECK ((select public.is_account_active()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cash_register_shifts TO authenticated;
GRANT ALL ON public.cash_register_shifts TO service_role;

ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS shift_id uuid;
ALTER TABLE public.sales_payments ADD COLUMN IF NOT EXISTS shift_id uuid;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sales_shift_id_fkey'
  ) THEN
    ALTER TABLE public.sales
      ADD CONSTRAINT sales_shift_id_fkey
      FOREIGN KEY (shift_id) REFERENCES public.cash_register_shifts(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sales_payments_shift_id_fkey'
  ) THEN
    ALTER TABLE public.sales_payments
      ADD CONSTRAINT sales_payments_shift_id_fkey
      FOREIGN KEY (shift_id) REFERENCES public.cash_register_shifts(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS sales_shift_idx ON public.sales(shift_id);
CREATE INDEX IF NOT EXISTS sales_payments_shift_idx ON public.sales_payments(shift_id);

