CREATE TABLE public.stock_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(),
 product_id uuid NOT NULL REFERENCES public.products(id), batch_number text NOT NULL,
 expiry_date date NOT NULL, quantity integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_batches_owner_expiry_idx ON public.stock_batches(user_id, expiry_date, id);
CREATE INDEX stock_batches_product_idx ON public.stock_batches(product_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_batches TO authenticated;
GRANT ALL ON public.stock_batches TO service_role;
ALTER TABLE public.stock_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_batches ON public.stock_batches FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()) AND product_id IN (SELECT id FROM public.products WHERE user_id = (select auth.uid())));
CREATE POLICY active_batches ON public.stock_batches AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.is_account_active())) WITH CHECK ((select public.is_account_active()));
CREATE FUNCTION public.validate_stock_batch() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF NEW.quantity < 0 OR length(trim(NEW.batch_number)) = 0 THEN RAISE EXCEPTION 'Enter a batch number and nonnegative quantity'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER validate_stock_batch BEFORE INSERT OR UPDATE ON public.stock_batches FOR EACH ROW EXECUTE FUNCTION public.validate_stock_batch();
CREATE FUNCTION public.record_stock_adjustment(_product_id uuid, _type text, _quantity integer, _notes text) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE p public.products; next_stock integer; BEGIN
 IF auth.uid() IS NULL OR NOT public.is_account_active() THEN RAISE EXCEPTION 'Sign in to an active account'; END IF;
 IF _type NOT IN ('Stock In','Stock Out','Adjustment') OR _quantity IS NULL OR _quantity < 0 OR length(trim(coalesce(_notes,'')))=0 THEN RAISE EXCEPTION 'Enter a valid quantity and reason'; END IF;
 SELECT * INTO p FROM public.products WHERE id=_product_id AND user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product not available'; END IF;
 next_stock := CASE _type WHEN 'Adjustment' THEN _quantity WHEN 'Stock Out' THEN p.stock_quantity-_quantity ELSE p.stock_quantity+_quantity END;
 IF next_stock < 0 THEN RAISE EXCEPTION 'Stock out exceeds available stock'; END IF;
 UPDATE public.products SET stock_quantity=next_stock WHERE id=p.id;
 INSERT INTO public.stock_movements(user_id,product_id,product_name,type,quantity,reference,notes,movement_date) VALUES(auth.uid(),p.id,p.name,_type,next_stock-p.stock_quantity,CASE WHEN _type='Adjustment' THEN 'set' ELSE NULL END,_notes,current_date);
 RETURN next_stock; END $$;
REVOKE ALL ON FUNCTION public.record_stock_adjustment(uuid,text,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_stock_adjustment(uuid,text,integer,text) TO authenticated;
CREATE FUNCTION public.customer_balances(_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 WITH balances AS (
 SELECT c.id,c.name,c.phone,
 coalesce(sum(greatest(s.total-s.amount_paid,0)),0) AS receivable,
 coalesce(sum(greatest(s.amount_paid-s.total,0)),0) AS credit,
 min(s.due_date) FILTER (WHERE s.total>s.amount_paid) AS due_date
 FROM public.customers c LEFT JOIN public.sales s ON s.customer_id=c.id AND lower(s.status) NOT IN ('cancelled','draft')
 WHERE c.user_id=(select auth.uid()) GROUP BY c.id,c.name,c.phone
 ), page AS (SELECT * FROM balances ORDER BY name,id LIMIT 20 OFFSET greatest(_offset,0))
 SELECT jsonb_build_object('rows',coalesce((SELECT jsonb_agg(page) FROM page),'[]'::jsonb),'count',(SELECT count(*) FROM balances),'receivable',(SELECT coalesce(sum(receivable),0) FROM balances),'credit',(SELECT coalesce(sum(credit),0) FROM balances)) $$;
REVOKE ALL ON FUNCTION public.customer_balances(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.customer_balances(integer) TO authenticated;
CREATE INDEX IF NOT EXISTS sales_customer_balance_idx ON public.sales(customer_id);
