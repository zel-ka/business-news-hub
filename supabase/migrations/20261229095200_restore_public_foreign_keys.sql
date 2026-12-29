-- Add relationships after the supplied public data has been loaded.

ALTER TABLE ONLY public.campaign_results
    ADD CONSTRAINT campaign_results_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_share_plan
    ADD CONSTRAINT campaign_share_plan_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.market_audiences(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.campaign_share_plan
    ADD CONSTRAINT campaign_share_plan_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_share_plan
    ADD CONSTRAINT campaign_share_plan_channel_id_fkey FOREIGN KEY (channel_id) REFERENCES public.customer_channels(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.compliance_evidence
    ADD CONSTRAINT compliance_evidence_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.tax_documents(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.compliance_evidence
    ADD CONSTRAINT compliance_evidence_obligation_id_fkey FOREIGN KEY (obligation_id) REFERENCES public.compliance_obligations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.compliance_licences
    ADD CONSTRAINT compliance_licences_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.tax_documents(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.compliance_licences
    ADD CONSTRAINT compliance_licences_obligation_id_fkey FOREIGN KEY (obligation_id) REFERENCES public.compliance_obligations(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.compliance_obligations
    ADD CONSTRAINT compliance_obligations_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.tax_documents(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.compliance_obligations
    ADD CONSTRAINT compliance_obligations_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES public.compliance_rules(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.customer_interactions
    ADD CONSTRAINT customer_interactions_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_acquired_campaign_id_fkey FOREIGN KEY (acquired_campaign_id) REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.market_audiences(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_channel_id_fkey FOREIGN KEY (channel_id) REFERENCES public.customer_channels(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_converted_sale_id_fkey FOREIGN KEY (converted_sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finance_payments
    ADD CONSTRAINT finance_payments_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.finance_accounts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finance_payments
    ADD CONSTRAINT finance_payments_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finance_payments
    ADD CONSTRAINT finance_payments_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finance_transfers
    ADD CONSTRAINT finance_transfers_from_account_id_fkey FOREIGN KEY (from_account_id) REFERENCES public.finance_accounts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finance_transfers
    ADD CONSTRAINT finance_transfers_to_account_id_fkey FOREIGN KEY (to_account_id) REFERENCES public.finance_accounts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.inventory_purchase_items
    ADD CONSTRAINT inventory_purchase_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.inventory_purchase_items
    ADD CONSTRAINT inventory_purchase_items_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES public.inventory_purchases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_purchases
    ADD CONSTRAINT inventory_purchases_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.inventory_purchases
    ADD CONSTRAINT inventory_purchases_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.marketing_activities
    ADD CONSTRAINT marketing_activities_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.marketing_activities
    ADD CONSTRAINT marketing_activities_expense_id_fkey FOREIGN KEY (expense_id) REFERENCES public.tax_expenses(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.marketing_campaigns
    ADD CONSTRAINT marketing_campaigns_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.market_audiences(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.marketing_reach
    ADD CONSTRAINT marketing_reach_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.marketing_reach
    ADD CONSTRAINT marketing_reach_channel_id_fkey FOREIGN KEY (channel_id) REFERENCES public.customer_channels(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.product_categories(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_quotation_id_fkey FOREIGN KEY (quotation_id) REFERENCES public.quotations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_key_fkey FOREIGN KEY (permission_key) REFERENCES public.permission_catalog(permission_key) ON DELETE CASCADE;

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.sales_order_items
    ADD CONSTRAINT sales_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.sales_orders(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.sales_order_items
    ADD CONSTRAINT sales_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.sales_orders
    ADD CONSTRAINT sales_orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.sales_payments
    ADD CONSTRAINT sales_payments_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_return_id_fkey FOREIGN KEY (return_id) REFERENCES public.sales_returns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_from_warehouse_id_fkey FOREIGN KEY (from_warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_to_warehouse_id_fkey FOREIGN KEY (to_warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tax_documents
    ADD CONSTRAINT tax_documents_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.tax_sales(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tax_expenses
    ADD CONSTRAINT tax_expenses_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tax_expenses
    ADD CONSTRAINT tax_expenses_recurring_parent_id_fkey FOREIGN KEY (recurring_parent_id) REFERENCES public.tax_expenses(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tax_expenses
    ADD CONSTRAINT tax_expenses_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.user_permission_overrides
    ADD CONSTRAINT user_permission_overrides_permission_key_fkey FOREIGN KEY (permission_key) REFERENCES public.permission_catalog(permission_key) ON DELETE CASCADE;
