\restrict dbmate


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: app_current_account(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.app_current_account() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$
  select nullif(current_setting('app.account_id', true), '')::uuid
$$;


--
-- Name: app_current_tenant(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.app_current_tenant() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$
  select nullif(current_setting('app.tenant_id', true), '')::uuid
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: account_invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.account_invites (
    token_hash bytea NOT NULL,
    account_id uuid NOT NULL,
    purpose text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT account_invites_purpose_check CHECK ((purpose = ANY (ARRAY['first_access'::text, 'password_reset'::text]))),
    CONSTRAINT account_invites_token_hash_check CHECK ((length(token_hash) = 32))
);


--
-- Name: accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.accounts (
    id uuid NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    password_hash text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT accounts_email_check CHECK ((email = lower(email)))
);


--
-- Name: auth_throttle; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_throttle (
    key text NOT NULL,
    window_start timestamp with time zone NOT NULL,
    failures integer DEFAULT 0 NOT NULL
);


--
-- Name: catalog_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.catalog_settings (
    tenant_id uuid NOT NULL,
    sold_out_mode text DEFAULT 'next_day'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT catalog_settings_sold_out_mode_check CHECK ((sold_out_mode = ANY (ARRAY['next_day'::text, 'manual'::text])))
);

ALTER TABLE ONLY public.catalog_settings FORCE ROW LEVEL SECURITY;


--
-- Name: coupons; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coupons (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    code text NOT NULL,
    kind text NOT NULL,
    percent integer,
    amount_cents integer,
    min_order_cents integer DEFAULT 0 NOT NULL,
    starts_on date,
    ends_on date,
    max_uses integer,
    max_uses_per_phone integer,
    first_order_only boolean DEFAULT false NOT NULL,
    active boolean DEFAULT true NOT NULL,
    featured boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT coupons_amount_cents_check CHECK (((amount_cents >= 1) AND (amount_cents <= 100000))),
    CONSTRAINT coupons_code_check CHECK ((code ~ '^[A-Z0-9]{3,20}$'::text)),
    CONSTRAINT coupons_dates_check CHECK (((starts_on IS NULL) OR (ends_on IS NULL) OR (starts_on <= ends_on))),
    CONSTRAINT coupons_featured_check CHECK (((NOT featured) OR (archived_at IS NULL))),
    CONSTRAINT coupons_fixed_min_check CHECK (((kind <> 'fixed'::text) OR (min_order_cents > amount_cents))),
    CONSTRAINT coupons_kind_check CHECK ((kind = ANY (ARRAY['percent'::text, 'fixed'::text]))),
    CONSTRAINT coupons_max_uses_check CHECK (((max_uses >= 1) AND (max_uses <= 100000))),
    CONSTRAINT coupons_max_uses_per_phone_check CHECK (((max_uses_per_phone >= 1) AND (max_uses_per_phone <= 100000))),
    CONSTRAINT coupons_min_order_cents_check CHECK (((min_order_cents >= 0) AND (min_order_cents <= 10000000))),
    CONSTRAINT coupons_percent_check CHECK (((percent >= 1) AND (percent <= 99))),
    CONSTRAINT coupons_rule_check CHECK ((((kind = 'percent'::text) AND (percent IS NOT NULL) AND (amount_cents IS NULL)) OR ((kind = 'fixed'::text) AND (amount_cents IS NOT NULL) AND (percent IS NULL))))
);

ALTER TABLE ONLY public.coupons FORCE ROW LEVEL SECURITY;


--
-- Name: membership_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.membership_units (
    tenant_id uuid NOT NULL,
    membership_id uuid NOT NULL,
    unit_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.membership_units FORCE ROW LEVEL SECURITY;


--
-- Name: menu_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_categories (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    grid_id uuid,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_categories_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.menu_categories FORCE ROW LEVEL SECURITY;


--
-- Name: menu_ingredients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_ingredients (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_ingredients_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.menu_ingredients FORCE ROW LEVEL SECURITY;


--
-- Name: menu_option_group_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_option_group_links (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    group_id uuid NOT NULL,
    category_id uuid,
    product_id uuid,
    sort integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_option_group_links_check CHECK ((num_nonnulls(category_id, product_id) = 1))
);

ALTER TABLE ONLY public.menu_option_group_links FORCE ROW LEVEL SECURITY;


--
-- Name: menu_option_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_option_groups (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    min_select integer NOT NULL,
    max_select integer NOT NULL,
    grid_id uuid,
    allow_per_part boolean DEFAULT false NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_option_groups_check CHECK ((min_select <= max_select)),
    CONSTRAINT menu_option_groups_check1 CHECK (((NOT allow_per_part) OR (grid_id IS NOT NULL))),
    CONSTRAINT menu_option_groups_max_select_check CHECK ((max_select >= 1)),
    CONSTRAINT menu_option_groups_min_select_check CHECK ((min_select >= 0)),
    CONSTRAINT menu_option_groups_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.menu_option_groups FORCE ROW LEVEL SECURITY;


--
-- Name: menu_option_item_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_option_item_prices (
    tenant_id uuid NOT NULL,
    item_id uuid NOT NULL,
    size_id uuid NOT NULL,
    price_cents integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_option_item_prices_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.menu_option_item_prices FORCE ROW LEVEL SECURITY;


--
-- Name: menu_option_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_option_items (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    group_id uuid NOT NULL,
    name text,
    price_cents integer,
    variant_id uuid,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_option_items_check CHECK (((name IS NULL) <> (variant_id IS NULL))),
    CONSTRAINT menu_option_items_check1 CHECK (((variant_id IS NULL) OR (price_cents IS NOT NULL))),
    CONSTRAINT menu_option_items_check2 CHECK ((sold_out OR (sold_out_until IS NULL))),
    CONSTRAINT menu_option_items_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60))),
    CONSTRAINT menu_option_items_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.menu_option_items FORCE ROW LEVEL SECURITY;


--
-- Name: menu_product_ingredients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_product_ingredients (
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    ingredient_id uuid NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.menu_product_ingredients FORCE ROW LEVEL SECURITY;


--
-- Name: menu_product_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_product_prices (
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    size_id uuid NOT NULL,
    price_cents integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_product_prices_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.menu_product_prices FORCE ROW LEVEL SECURITY;


--
-- Name: menu_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_products (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    category_id uuid NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    color text,
    photo_key text,
    tier_id uuid,
    featured boolean DEFAULT false NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_products_check CHECK ((sold_out OR (sold_out_until IS NULL))),
    CONSTRAINT menu_products_color_check CHECK ((color ~ '^#[0-9a-f]{6}$'::text)),
    CONSTRAINT menu_products_description_check CHECK ((length(description) <= 300)),
    CONSTRAINT menu_products_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60))),
    CONSTRAINT menu_products_photo_key_check CHECK ((photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$'::text))
);

ALTER TABLE ONLY public.menu_products FORCE ROW LEVEL SECURITY;


--
-- Name: menu_size_grids; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_size_grids (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    part_label text DEFAULT 'sabor'::text NOT NULL,
    part_label_plural text DEFAULT 'sabores'::text NOT NULL,
    pricing_rule text DEFAULT 'highest'::text NOT NULL,
    fraction_option_pricing text DEFAULT 'full'::text NOT NULL,
    allow_mixed_categories boolean DEFAULT true NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_size_grids_fraction_option_pricing_check CHECK ((fraction_option_pricing = ANY (ARRAY['full'::text, 'proportional'::text]))),
    CONSTRAINT menu_size_grids_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40))),
    CONSTRAINT menu_size_grids_part_label_check CHECK (((length(part_label) >= 1) AND (length(part_label) <= 20))),
    CONSTRAINT menu_size_grids_part_label_plural_check CHECK (((length(part_label_plural) >= 1) AND (length(part_label_plural) <= 20))),
    CONSTRAINT menu_size_grids_pricing_rule_check CHECK ((pricing_rule = ANY (ARRAY['highest'::text, 'average'::text])))
);

ALTER TABLE ONLY public.menu_size_grids FORCE ROW LEVEL SECURITY;


--
-- Name: menu_sizes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_sizes (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    grid_id uuid NOT NULL,
    name text NOT NULL,
    diameter_cm integer,
    slices integer,
    max_parts integer DEFAULT 1 NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT false NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_sizes_diameter_cm_check CHECK (((diameter_cm >= 10) AND (diameter_cm <= 80))),
    CONSTRAINT menu_sizes_max_parts_check CHECK (((max_parts >= 1) AND (max_parts <= 4))),
    CONSTRAINT menu_sizes_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40))),
    CONSTRAINT menu_sizes_slices_check CHECK (((slices >= 1) AND (slices <= 24)))
);

ALTER TABLE ONLY public.menu_sizes FORCE ROW LEVEL SECURITY;


--
-- Name: menu_tier_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_tier_prices (
    tenant_id uuid NOT NULL,
    grid_id uuid NOT NULL,
    tier_id uuid NOT NULL,
    size_id uuid NOT NULL,
    price_cents integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_tier_prices_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.menu_tier_prices FORCE ROW LEVEL SECURITY;


--
-- Name: menu_tiers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_tiers (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    grid_id uuid NOT NULL,
    name text NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_tiers_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.menu_tiers FORCE ROW LEVEL SECURITY;


--
-- Name: menu_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu_variants (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    name text NOT NULL,
    price_cents integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT menu_variants_check CHECK ((sold_out OR (sold_out_until IS NULL))),
    CONSTRAINT menu_variants_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40))),
    CONSTRAINT menu_variants_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.menu_variants FORCE ROW LEVEL SECURITY;


--
-- Name: option_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.option_groups (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    min_select integer NOT NULL,
    max_select integer NOT NULL,
    allow_per_fraction boolean DEFAULT false NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT option_groups_check CHECK ((min_select <= max_select)),
    CONSTRAINT option_groups_max_select_check CHECK ((max_select >= 1)),
    CONSTRAINT option_groups_min_select_check CHECK ((min_select >= 0)),
    CONSTRAINT option_groups_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.option_groups FORCE ROW LEVEL SECURITY;


--
-- Name: option_item_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.option_item_prices (
    tenant_id uuid NOT NULL,
    item_id uuid NOT NULL,
    size_id uuid NOT NULL,
    price_cents integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT option_item_prices_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.option_item_prices FORCE ROW LEVEL SECURITY;


--
-- Name: option_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.option_items (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    CONSTRAINT option_items_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60))),
    CONSTRAINT option_items_sold_out_check CHECK ((sold_out OR (sold_out_until IS NULL)))
);

ALTER TABLE ONLY public.option_items FORCE ROW LEVEL SECURITY;


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    order_id uuid NOT NULL,
    "position" integer NOT NULL,
    kind text NOT NULL,
    quantity integer NOT NULL,
    name text NOT NULL,
    size_name text,
    unit_price_cents integer NOT NULL,
    total_cents integer NOT NULL,
    notes text,
    input jsonb NOT NULL,
    quote jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_items_input_check CHECK ((jsonb_typeof(input) = 'object'::text)),
    CONSTRAINT order_items_kind_check CHECK ((kind = ANY (ARRAY['pizza'::text, 'product'::text, 'item'::text]))),
    CONSTRAINT order_items_name_check CHECK (((length(name) >= 1) AND (length(name) <= 300))),
    CONSTRAINT order_items_notes_check CHECK ((length(notes) <= 140)),
    CONSTRAINT order_items_position_check CHECK ((("position" >= 0) AND ("position" <= 29))),
    CONSTRAINT order_items_quantity_check CHECK (((quantity >= 1) AND (quantity <= 50))),
    CONSTRAINT order_items_quote_check CHECK ((jsonb_typeof(quote) = 'object'::text)),
    CONSTRAINT order_items_size_check CHECK ((((kind = 'pizza'::text) AND (size_name IS NOT NULL)) OR ((kind = 'product'::text) AND (size_name IS NULL)) OR (kind = 'item'::text))),
    CONSTRAINT order_items_size_name_check CHECK (((length(size_name) >= 1) AND (length(size_name) <= 80))),
    CONSTRAINT order_items_total_cents_check CHECK ((total_cents >= 0)),
    CONSTRAINT order_items_total_check CHECK ((total_cents = (unit_price_cents * quantity))),
    CONSTRAINT order_items_unit_price_cents_check CHECK ((unit_price_cents >= 0))
);

ALTER TABLE ONLY public.order_items FORCE ROW LEVEL SECURITY;


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    unit_id uuid NOT NULL,
    number integer NOT NULL,
    channel text DEFAULT 'storefront'::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    payment_status text DEFAULT 'pending'::text NOT NULL,
    fulfillment text NOT NULL,
    payment_method text NOT NULL,
    change_for_cents integer,
    customer_name text NOT NULL,
    customer_phone text NOT NULL,
    neighborhood_id uuid,
    neighborhood_name text,
    address_line text,
    address_details text,
    notes text,
    subtotal_cents integer NOT NULL,
    delivery_fee_cents integer DEFAULT 0 NOT NULL,
    total_cents integer NOT NULL,
    minutes_min integer NOT NULL,
    minutes_max integer NOT NULL,
    pix_payload text,
    status_reason text,
    auto_cancel_at timestamp with time zone,
    accepted_at timestamp with time zone,
    finished_at timestamp with time zone,
    paid_at timestamp with time zone,
    tracking_token_hash bytea NOT NULL,
    idempotency_key uuid NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    coupon_id uuid,
    coupon_code text,
    discount_cents integer DEFAULT 0 NOT NULL,
    auto_cancelled boolean DEFAULT false NOT NULL,
    CONSTRAINT orders_accepted_check CHECK (((status = ANY (ARRAY['pending'::text, 'rejected'::text, 'cancelled'::text])) OR (accepted_at IS NOT NULL))),
    CONSTRAINT orders_address_details_check CHECK ((length(address_details) <= 200)),
    CONSTRAINT orders_address_line_check CHECK (((length(address_line) >= 5) AND (length(address_line) <= 200))),
    CONSTRAINT orders_change_check CHECK (((change_for_cents IS NULL) OR ((payment_method = 'cash'::text) AND (change_for_cents >= total_cents)))),
    CONSTRAINT orders_change_for_cents_check CHECK (((change_for_cents >= 0) AND (change_for_cents <= 10000000))),
    CONSTRAINT orders_channel_check CHECK ((channel = ANY (ARRAY['storefront'::text, 'pos'::text, 'whatsapp'::text, 'ifood'::text]))),
    CONSTRAINT orders_coupon_check CHECK (((coupon_id IS NULL) = (coupon_code IS NULL))),
    CONSTRAINT orders_coupon_code_check CHECK ((coupon_code ~ '^[A-Z0-9]{3,20}$'::text)),
    CONSTRAINT orders_customer_name_check CHECK (((length(customer_name) >= 2) AND (length(customer_name) <= 80))),
    CONSTRAINT orders_customer_phone_check CHECK ((customer_phone ~ '^\d{10,11}$'::text)),
    CONSTRAINT orders_delivery_address_check CHECK (((fulfillment = 'pickup'::text) OR (address_line IS NOT NULL))),
    CONSTRAINT orders_delivery_fee_cents_check CHECK (((delivery_fee_cents >= 0) AND (delivery_fee_cents <= 100000))),
    CONSTRAINT orders_discount_check CHECK ((((coupon_id IS NULL) AND (discount_cents = 0)) OR ((coupon_id IS NOT NULL) AND (discount_cents > 0) AND (discount_cents < subtotal_cents)))),
    CONSTRAINT orders_finished_check CHECK (((status = ANY (ARRAY['completed'::text, 'rejected'::text, 'cancelled'::text])) = (finished_at IS NOT NULL))),
    CONSTRAINT orders_fulfillment_check CHECK ((fulfillment = ANY (ARRAY['delivery'::text, 'pickup'::text]))),
    CONSTRAINT orders_minutes_check CHECK ((minutes_min <= minutes_max)),
    CONSTRAINT orders_minutes_max_check CHECK (((minutes_max >= 1) AND (minutes_max <= 300))),
    CONSTRAINT orders_minutes_min_check CHECK (((minutes_min >= 1) AND (minutes_min <= 300))),
    CONSTRAINT orders_neighborhood_check CHECK (((neighborhood_id IS NULL) = (neighborhood_name IS NULL))),
    CONSTRAINT orders_neighborhood_name_check CHECK (((length(neighborhood_name) >= 1) AND (length(neighborhood_name) <= 60))),
    CONSTRAINT orders_notes_check CHECK ((length(notes) <= 280)),
    CONSTRAINT orders_number_check CHECK ((number >= 1)),
    CONSTRAINT orders_paid_check CHECK (((payment_status = 'paid'::text) = (paid_at IS NOT NULL))),
    CONSTRAINT orders_payment_method_check CHECK ((payment_method = ANY (ARRAY['cash'::text, 'pix'::text, 'credit'::text, 'debit'::text, 'meal_voucher'::text]))),
    CONSTRAINT orders_payment_status_check CHECK ((payment_status = ANY (ARRAY['pending'::text, 'paid'::text]))),
    CONSTRAINT orders_pickup_check CHECK (((fulfillment = 'delivery'::text) OR ((address_line IS NULL) AND (address_details IS NULL) AND (neighborhood_id IS NULL) AND (neighborhood_name IS NULL) AND (delivery_fee_cents = 0)))),
    CONSTRAINT orders_pix_check CHECK (((payment_method = 'pix'::text) = (pix_payload IS NOT NULL))),
    CONSTRAINT orders_pix_payload_check CHECK (((length(pix_payload) >= 1) AND (length(pix_payload) <= 512))),
    CONSTRAINT orders_reason_check CHECK (((status <> ALL (ARRAY['rejected'::text, 'cancelled'::text])) OR (status_reason IS NOT NULL))),
    CONSTRAINT orders_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'preparing'::text, 'ready'::text, 'out_for_delivery'::text, 'completed'::text, 'rejected'::text, 'cancelled'::text]))),
    CONSTRAINT orders_status_reason_check CHECK (((length(status_reason) >= 3) AND (length(status_reason) <= 200))),
    CONSTRAINT orders_subtotal_cents_check CHECK ((subtotal_cents >= 0)),
    CONSTRAINT orders_total_check CHECK ((total_cents = ((subtotal_cents + delivery_fee_cents) - discount_cents))),
    CONSTRAINT orders_tracking_token_hash_check CHECK ((length(tracking_token_hash) = 32))
);

ALTER TABLE ONLY public.orders FORCE ROW LEVEL SECURITY;


--
-- Name: outbox_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outbox_events (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    aggregate_type text NOT NULL,
    aggregate_id uuid NOT NULL,
    payload jsonb NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    last_error text,
    processed_at timestamp with time zone,
    CONSTRAINT outbox_events_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processed'::text, 'dead'::text])))
);


--
-- Name: pizza_flavors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pizza_flavors (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    category text NOT NULL,
    tier_id uuid NOT NULL,
    color text,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    featured boolean DEFAULT false NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    photo_key text,
    CONSTRAINT pizza_flavors_category_check CHECK ((category = ANY (ARRAY['savory'::text, 'sweet'::text]))),
    CONSTRAINT pizza_flavors_color_check CHECK ((color ~ '^#[0-9a-f]{6}$'::text)),
    CONSTRAINT pizza_flavors_description_check CHECK ((length(description) <= 300)),
    CONSTRAINT pizza_flavors_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60))),
    CONSTRAINT pizza_flavors_photo_key_check CHECK ((photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$'::text)),
    CONSTRAINT pizza_flavors_sold_out_check CHECK ((sold_out OR (sold_out_until IS NULL)))
);

ALTER TABLE ONLY public.pizza_flavors FORCE ROW LEVEL SECURITY;


--
-- Name: pizza_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pizza_settings (
    tenant_id uuid NOT NULL,
    pricing_rule text DEFAULT 'highest'::text NOT NULL,
    fraction_option_pricing text DEFAULT 'full'::text NOT NULL,
    allow_mixed_categories boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pizza_settings_fraction_option_pricing_check CHECK ((fraction_option_pricing = ANY (ARRAY['full'::text, 'proportional'::text]))),
    CONSTRAINT pizza_settings_pricing_rule_check CHECK ((pricing_rule = ANY (ARRAY['highest'::text, 'average'::text])))
);

ALTER TABLE ONLY public.pizza_settings FORCE ROW LEVEL SECURITY;


--
-- Name: pizza_sizes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pizza_sizes (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    diameter_cm integer,
    slices integer NOT NULL,
    max_flavors integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT false NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pizza_sizes_diameter_cm_check CHECK (((diameter_cm >= 10) AND (diameter_cm <= 80))),
    CONSTRAINT pizza_sizes_max_flavors_check CHECK (((max_flavors >= 1) AND (max_flavors <= 4))),
    CONSTRAINT pizza_sizes_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40))),
    CONSTRAINT pizza_sizes_slices_check CHECK (((slices >= 1) AND (slices <= 24)))
);

ALTER TABLE ONLY public.pizza_sizes FORCE ROW LEVEL SECURITY;


--
-- Name: platform_audit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.platform_audit (
    id uuid NOT NULL,
    operator_account_id uuid NOT NULL,
    tenant_id uuid,
    action text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT platform_audit_action_check CHECK ((action = ANY (ARRAY['tenant.create'::text, 'tenant.update'::text, 'tenant.suspend'::text, 'tenant.reactivate'::text, 'invite.create'::text, 'support.enter'::text, 'support.leave'::text])))
);


--
-- Name: platform_operators; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.platform_operators (
    account_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone
);


--
-- Name: price_tier_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.price_tier_prices (
    tenant_id uuid NOT NULL,
    tier_id uuid NOT NULL,
    size_id uuid NOT NULL,
    price_cents integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT price_tier_prices_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.price_tier_prices FORCE ROW LEVEL SECURITY;


--
-- Name: price_tiers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.price_tiers (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT price_tiers_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.price_tiers FORCE ROW LEVEL SECURITY;


--
-- Name: product_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_categories (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT product_categories_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.product_categories FORCE ROW LEVEL SECURITY;


--
-- Name: product_option_group_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_option_group_links (
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    group_id uuid NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.product_option_group_links FORCE ROW LEVEL SECURITY;


--
-- Name: product_option_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_option_groups (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    min_select integer NOT NULL,
    max_select integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT product_option_groups_check CHECK ((min_select <= max_select)),
    CONSTRAINT product_option_groups_max_select_check CHECK ((max_select >= 1)),
    CONSTRAINT product_option_groups_min_select_check CHECK ((min_select >= 0)),
    CONSTRAINT product_option_groups_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

ALTER TABLE ONLY public.product_option_groups FORCE ROW LEVEL SECURITY;


--
-- Name: product_option_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_option_items (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    price_cents integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT product_option_items_check CHECK ((sold_out OR (sold_out_until IS NULL))),
    CONSTRAINT product_option_items_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60))),
    CONSTRAINT product_option_items_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.product_option_items FORCE ROW LEVEL SECURITY;


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variants (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    name text NOT NULL,
    price_cents integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT product_variants_check CHECK ((sold_out OR (sold_out_until IS NULL))),
    CONSTRAINT product_variants_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40))),
    CONSTRAINT product_variants_price_cents_check CHECK (((price_cents >= 0) AND (price_cents <= 1000000)))
);

ALTER TABLE ONLY public.product_variants FORCE ROW LEVEL SECURITY;


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    category_id uuid NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    featured boolean DEFAULT false NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sold_out boolean DEFAULT false NOT NULL,
    sold_out_until timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    photo_key text,
    CONSTRAINT products_check CHECK ((sold_out OR (sold_out_until IS NULL))),
    CONSTRAINT products_description_check CHECK ((length(description) <= 300)),
    CONSTRAINT products_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60))),
    CONSTRAINT products_photo_key_check CHECK ((photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$'::text))
);

ALTER TABLE ONLY public.products FORCE ROW LEVEL SECURITY;


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    id uuid NOT NULL,
    token_hash bytea NOT NULL,
    account_id uuid NOT NULL,
    app text NOT NULL,
    active_tenant_id uuid,
    user_agent text,
    ip inet,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    CONSTRAINT sessions_app_check CHECK ((app = ANY (ARRAY['admin'::text, 'kds'::text, 'platform'::text])))
);


--
-- Name: tenant_appearance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenant_appearance (
    tenant_id uuid NOT NULL,
    primary_color text DEFAULT 'manjericao'::text NOT NULL,
    background text DEFAULT 'farinha'::text NOT NULL,
    font text DEFAULT 'bricolage-grotesque'::text NOT NULL,
    radius text DEFAULT 'arredondado'::text NOT NULL,
    logo_key text,
    cover_key text,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tenant_appearance_background_check CHECK ((background = ANY (ARRAY['farinha'::text, 'neutro'::text, 'creme'::text]))),
    CONSTRAINT tenant_appearance_cover_key_check CHECK ((cover_key ~ '^t/[0-9a-f-]{36}/cover/[0-9a-f-]{36}\.(webp|jpg)$'::text)),
    CONSTRAINT tenant_appearance_font_check CHECK ((font = ANY (ARRAY['bricolage-grotesque'::text, 'dm-sans'::text, 'fraunces'::text, 'nunito'::text, 'outfit'::text, 'lora'::text, 'playfair-display'::text]))),
    CONSTRAINT tenant_appearance_logo_key_check CHECK ((logo_key ~ '^t/[0-9a-f-]{36}/logo/[0-9a-f-]{36}\.(webp|jpg)$'::text)),
    CONSTRAINT tenant_appearance_primary_color_check CHECK ((primary_color = ANY (ARRAY['manjericao'::text, 'anil'::text, 'vinho'::text, 'paprica-escura'::text, 'grafite'::text, 'petroleo'::text, 'berinjela'::text, 'oliva'::text, 'mostarda-escura'::text]))),
    CONSTRAINT tenant_appearance_radius_check CHECK ((radius = ANY (ARRAY['reto'::text, 'suave'::text, 'arredondado'::text])))
);

ALTER TABLE ONLY public.tenant_appearance FORCE ROW LEVEL SECURITY;


--
-- Name: tenant_domains; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenant_domains (
    host text NOT NULL,
    tenant_id uuid NOT NULL,
    kind text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tenant_domains_host_check CHECK ((host = lower(host))),
    CONSTRAINT tenant_domains_kind_check CHECK ((kind = ANY (ARRAY['platform'::text, 'custom'::text])))
);


--
-- Name: tenant_memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenant_memberships (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    account_id uuid NOT NULL,
    role text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tenant_memberships_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'manager'::text, 'attendant'::text, 'kitchen'::text, 'courier'::text, 'support'::text]))),
    CONSTRAINT tenant_memberships_status_check CHECK ((status = ANY (ARRAY['active'::text, 'disabled'::text])))
);

ALTER TABLE ONLY public.tenant_memberships FORCE ROW LEVEL SECURITY;


--
-- Name: tenants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenants (
    id uuid NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    time_zone text DEFAULT 'America/Sao_Paulo'::text NOT NULL,
    plan text,
    store_model text DEFAULT 'standard'::text NOT NULL,
    notes text,
    CONSTRAINT tenants_name_check CHECK (((length(name) >= 2) AND (length(name) <= 80))),
    CONSTRAINT tenants_notes_check CHECK ((length(notes) <= 2000)),
    CONSTRAINT tenants_plan_check CHECK (((length(plan) >= 1) AND (length(plan) <= 40))),
    CONSTRAINT tenants_slug_check CHECK ((slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'::text)),
    CONSTRAINT tenants_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text]))),
    CONSTRAINT tenants_store_model_check CHECK ((store_model = ANY (ARRAY['standard'::text, 'custom'::text]))),
    CONSTRAINT tenants_time_zone_check CHECK ((time_zone = ANY (ARRAY['America/Sao_Paulo'::text, 'America/Manaus'::text, 'America/Cuiaba'::text, 'America/Campo_Grande'::text, 'America/Porto_Velho'::text, 'America/Boa_Vista'::text, 'America/Rio_Branco'::text, 'America/Belem'::text, 'America/Fortaleza'::text, 'America/Recife'::text, 'America/Maceio'::text, 'America/Bahia'::text, 'America/Araguaina'::text, 'America/Noronha'::text])))
);


--
-- Name: unit_neighborhoods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.unit_neighborhoods (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    unit_id uuid NOT NULL,
    name text NOT NULL,
    fee_cents integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT unit_neighborhoods_fee_cents_check CHECK (((fee_cents >= 0) AND (fee_cents <= 100000))),
    CONSTRAINT unit_neighborhoods_name_check CHECK (((length(name) >= 1) AND (length(name) <= 60)))
);

ALTER TABLE ONLY public.unit_neighborhoods FORCE ROW LEVEL SECURITY;


--
-- Name: unit_order_counters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.unit_order_counters (
    tenant_id uuid NOT NULL,
    unit_id uuid NOT NULL,
    last_number integer DEFAULT 0 NOT NULL,
    CONSTRAINT unit_order_counters_last_number_check CHECK ((last_number >= 0))
);

ALTER TABLE ONLY public.unit_order_counters FORCE ROW LEVEL SECURITY;


--
-- Name: unit_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.unit_settings (
    tenant_id uuid NOT NULL,
    unit_id uuid NOT NULL,
    delivery_mode text DEFAULT 'off'::text NOT NULL,
    delivery_fee_cents integer,
    pickup_enabled boolean DEFAULT false NOT NULL,
    min_order_cents integer DEFAULT 0 NOT NULL,
    delivery_minutes_min integer,
    delivery_minutes_max integer,
    pickup_minutes_min integer,
    pickup_minutes_max integer,
    pay_cash boolean DEFAULT false NOT NULL,
    pay_pix boolean DEFAULT false NOT NULL,
    pay_credit boolean DEFAULT false NOT NULL,
    pay_debit boolean DEFAULT false NOT NULL,
    pay_meal_voucher boolean DEFAULT false NOT NULL,
    pix_key_type text,
    pix_key text,
    pix_merchant_name text,
    pix_merchant_city text,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    auto_cancel_minutes integer,
    CONSTRAINT unit_settings_auto_cancel_minutes_check CHECK (((auto_cancel_minutes >= 5) AND (auto_cancel_minutes <= 60))),
    CONSTRAINT unit_settings_check CHECK (((delivery_mode <> 'fixed'::text) OR (delivery_fee_cents IS NOT NULL))),
    CONSTRAINT unit_settings_check1 CHECK (((delivery_minutes_min IS NULL) OR (delivery_minutes_max IS NULL) OR (delivery_minutes_min <= delivery_minutes_max))),
    CONSTRAINT unit_settings_check2 CHECK (((pickup_minutes_min IS NULL) OR (pickup_minutes_max IS NULL) OR (pickup_minutes_min <= pickup_minutes_max))),
    CONSTRAINT unit_settings_check3 CHECK (((NOT pay_pix) OR ((pix_key_type IS NOT NULL) AND (pix_key IS NOT NULL) AND (pix_merchant_name IS NOT NULL) AND (pix_merchant_city IS NOT NULL)))),
    CONSTRAINT unit_settings_delivery_fee_cents_check CHECK (((delivery_fee_cents >= 0) AND (delivery_fee_cents <= 100000))),
    CONSTRAINT unit_settings_delivery_minutes_max_check CHECK (((delivery_minutes_max >= 1) AND (delivery_minutes_max <= 300))),
    CONSTRAINT unit_settings_delivery_minutes_min_check CHECK (((delivery_minutes_min >= 1) AND (delivery_minutes_min <= 300))),
    CONSTRAINT unit_settings_delivery_mode_check CHECK ((delivery_mode = ANY (ARRAY['fixed'::text, 'neighborhoods'::text, 'off'::text]))),
    CONSTRAINT unit_settings_min_order_cents_check CHECK (((min_order_cents >= 0) AND (min_order_cents <= 1000000))),
    CONSTRAINT unit_settings_pickup_minutes_max_check CHECK (((pickup_minutes_max >= 1) AND (pickup_minutes_max <= 300))),
    CONSTRAINT unit_settings_pickup_minutes_min_check CHECK (((pickup_minutes_min >= 1) AND (pickup_minutes_min <= 300))),
    CONSTRAINT unit_settings_pix_key_check CHECK (((length(pix_key) >= 1) AND (length(pix_key) <= 77))),
    CONSTRAINT unit_settings_pix_key_type_check CHECK ((pix_key_type = ANY (ARRAY['cpf'::text, 'cnpj'::text, 'email'::text, 'phone'::text, 'random'::text]))),
    CONSTRAINT unit_settings_pix_merchant_city_check CHECK (((length(pix_merchant_city) >= 1) AND (length(pix_merchant_city) <= 15))),
    CONSTRAINT unit_settings_pix_merchant_name_check CHECK (((length(pix_merchant_name) >= 1) AND (length(pix_merchant_name) <= 25)))
);

ALTER TABLE ONLY public.unit_settings FORCE ROW LEVEL SECURITY;


--
-- Name: unit_shifts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.unit_shifts (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    unit_id uuid NOT NULL,
    weekday integer NOT NULL,
    opens_at integer NOT NULL,
    closes_at integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT unit_shifts_closes_at_check CHECK (((closes_at >= 0) AND (closes_at <= 1439))),
    CONSTRAINT unit_shifts_opens_at_check CHECK (((opens_at >= 0) AND (opens_at <= 1439))),
    CONSTRAINT unit_shifts_weekday_check CHECK (((weekday >= 0) AND (weekday <= 6)))
);

ALTER TABLE ONLY public.unit_shifts FORCE ROW LEVEL SECURITY;


--
-- Name: units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.units (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    phone text,
    address_line text,
    is_open boolean DEFAULT false NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    paused_until timestamp with time zone,
    CONSTRAINT units_address_line_check CHECK ((length(address_line) <= 200)),
    CONSTRAINT units_name_check CHECK (((length(name) >= 2) AND (length(name) <= 80))),
    CONSTRAINT units_phone_check CHECK ((phone ~ '^\d{10,11}$'::text))
);

ALTER TABLE ONLY public.units FORCE ROW LEVEL SECURITY;


--
-- Name: account_invites account_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_invites
    ADD CONSTRAINT account_invites_pkey PRIMARY KEY (token_hash);


--
-- Name: accounts accounts_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_email_key UNIQUE (email);


--
-- Name: accounts accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_pkey PRIMARY KEY (id);


--
-- Name: auth_throttle auth_throttle_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_throttle
    ADD CONSTRAINT auth_throttle_pkey PRIMARY KEY (key);


--
-- Name: catalog_settings catalog_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_settings
    ADD CONSTRAINT catalog_settings_pkey PRIMARY KEY (tenant_id);


--
-- Name: coupons coupons_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_pkey PRIMARY KEY (id);


--
-- Name: coupons coupons_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: membership_units membership_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membership_units
    ADD CONSTRAINT membership_units_pkey PRIMARY KEY (membership_id, unit_id);


--
-- Name: menu_categories menu_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_categories
    ADD CONSTRAINT menu_categories_pkey PRIMARY KEY (id);


--
-- Name: menu_categories menu_categories_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_categories
    ADD CONSTRAINT menu_categories_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_ingredients menu_ingredients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_ingredients
    ADD CONSTRAINT menu_ingredients_pkey PRIMARY KEY (id);


--
-- Name: menu_ingredients menu_ingredients_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_ingredients
    ADD CONSTRAINT menu_ingredients_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_option_group_links menu_option_group_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_pkey PRIMARY KEY (id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_group_id_category_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_group_id_category_id_key UNIQUE (tenant_id, group_id, category_id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_group_id_product_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_group_id_product_id_key UNIQUE (tenant_id, group_id, product_id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_option_groups menu_option_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_groups
    ADD CONSTRAINT menu_option_groups_pkey PRIMARY KEY (id);


--
-- Name: menu_option_groups menu_option_groups_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_groups
    ADD CONSTRAINT menu_option_groups_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_option_item_prices menu_option_item_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_item_prices
    ADD CONSTRAINT menu_option_item_prices_pkey PRIMARY KEY (tenant_id, item_id, size_id);


--
-- Name: menu_option_items menu_option_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_items
    ADD CONSTRAINT menu_option_items_pkey PRIMARY KEY (id);


--
-- Name: menu_option_items menu_option_items_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_items
    ADD CONSTRAINT menu_option_items_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_product_ingredients menu_product_ingredients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_ingredients
    ADD CONSTRAINT menu_product_ingredients_pkey PRIMARY KEY (tenant_id, product_id, ingredient_id);


--
-- Name: menu_product_prices menu_product_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_prices
    ADD CONSTRAINT menu_product_prices_pkey PRIMARY KEY (tenant_id, product_id, size_id);


--
-- Name: menu_products menu_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_products
    ADD CONSTRAINT menu_products_pkey PRIMARY KEY (id);


--
-- Name: menu_products menu_products_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_products
    ADD CONSTRAINT menu_products_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_size_grids menu_size_grids_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_size_grids
    ADD CONSTRAINT menu_size_grids_pkey PRIMARY KEY (id);


--
-- Name: menu_size_grids menu_size_grids_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_size_grids
    ADD CONSTRAINT menu_size_grids_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_sizes menu_sizes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_sizes
    ADD CONSTRAINT menu_sizes_pkey PRIMARY KEY (id);


--
-- Name: menu_sizes menu_sizes_tenant_id_grid_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_sizes
    ADD CONSTRAINT menu_sizes_tenant_id_grid_id_id_key UNIQUE (tenant_id, grid_id, id);


--
-- Name: menu_sizes menu_sizes_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_sizes
    ADD CONSTRAINT menu_sizes_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_tier_prices menu_tier_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tier_prices
    ADD CONSTRAINT menu_tier_prices_pkey PRIMARY KEY (tenant_id, tier_id, size_id);


--
-- Name: menu_tiers menu_tiers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tiers
    ADD CONSTRAINT menu_tiers_pkey PRIMARY KEY (id);


--
-- Name: menu_tiers menu_tiers_tenant_id_grid_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tiers
    ADD CONSTRAINT menu_tiers_tenant_id_grid_id_id_key UNIQUE (tenant_id, grid_id, id);


--
-- Name: menu_tiers menu_tiers_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tiers
    ADD CONSTRAINT menu_tiers_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: menu_variants menu_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_variants
    ADD CONSTRAINT menu_variants_pkey PRIMARY KEY (id);


--
-- Name: menu_variants menu_variants_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_variants
    ADD CONSTRAINT menu_variants_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: option_groups option_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_groups
    ADD CONSTRAINT option_groups_pkey PRIMARY KEY (id);


--
-- Name: option_groups option_groups_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_groups
    ADD CONSTRAINT option_groups_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: option_item_prices option_item_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_item_prices
    ADD CONSTRAINT option_item_prices_pkey PRIMARY KEY (tenant_id, item_id, size_id);


--
-- Name: option_items option_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_items
    ADD CONSTRAINT option_items_pkey PRIMARY KEY (id);


--
-- Name: option_items option_items_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_items
    ADD CONSTRAINT option_items_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: order_items order_items_tenant_id_order_id_position_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_tenant_id_order_id_position_key UNIQUE (tenant_id, order_id, "position");


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: orders orders_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: orders orders_tenant_id_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_tenant_id_idempotency_key_key UNIQUE (tenant_id, idempotency_key);


--
-- Name: orders orders_tenant_id_unit_id_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_tenant_id_unit_id_number_key UNIQUE (tenant_id, unit_id, number);


--
-- Name: orders orders_tracking_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_tracking_token_hash_key UNIQUE (tracking_token_hash);


--
-- Name: outbox_events outbox_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outbox_events
    ADD CONSTRAINT outbox_events_pkey PRIMARY KEY (id);


--
-- Name: pizza_flavors pizza_flavors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_flavors
    ADD CONSTRAINT pizza_flavors_pkey PRIMARY KEY (id);


--
-- Name: pizza_flavors pizza_flavors_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_flavors
    ADD CONSTRAINT pizza_flavors_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: pizza_settings pizza_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_settings
    ADD CONSTRAINT pizza_settings_pkey PRIMARY KEY (tenant_id);


--
-- Name: pizza_sizes pizza_sizes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_sizes
    ADD CONSTRAINT pizza_sizes_pkey PRIMARY KEY (id);


--
-- Name: pizza_sizes pizza_sizes_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_sizes
    ADD CONSTRAINT pizza_sizes_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: platform_audit platform_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit
    ADD CONSTRAINT platform_audit_pkey PRIMARY KEY (id);


--
-- Name: platform_operators platform_operators_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_operators
    ADD CONSTRAINT platform_operators_pkey PRIMARY KEY (account_id);


--
-- Name: price_tier_prices price_tier_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_tier_prices
    ADD CONSTRAINT price_tier_prices_pkey PRIMARY KEY (tenant_id, tier_id, size_id);


--
-- Name: price_tiers price_tiers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_tiers
    ADD CONSTRAINT price_tiers_pkey PRIMARY KEY (id);


--
-- Name: price_tiers price_tiers_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_tiers
    ADD CONSTRAINT price_tiers_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: product_categories product_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_pkey PRIMARY KEY (id);


--
-- Name: product_categories product_categories_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: product_option_group_links product_option_group_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_group_links
    ADD CONSTRAINT product_option_group_links_pkey PRIMARY KEY (tenant_id, product_id, group_id);


--
-- Name: product_option_groups product_option_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_groups
    ADD CONSTRAINT product_option_groups_pkey PRIMARY KEY (id);


--
-- Name: product_option_groups product_option_groups_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_groups
    ADD CONSTRAINT product_option_groups_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: product_option_items product_option_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_items
    ADD CONSTRAINT product_option_items_pkey PRIMARY KEY (id);


--
-- Name: product_option_items product_option_items_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_items
    ADD CONSTRAINT product_option_items_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);


--
-- Name: product_variants product_variants_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: products products_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_token_hash_key UNIQUE (token_hash);


--
-- Name: tenant_appearance tenant_appearance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_appearance
    ADD CONSTRAINT tenant_appearance_pkey PRIMARY KEY (tenant_id);


--
-- Name: tenant_domains tenant_domains_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_domains
    ADD CONSTRAINT tenant_domains_pkey PRIMARY KEY (host);


--
-- Name: tenant_memberships tenant_memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_memberships
    ADD CONSTRAINT tenant_memberships_pkey PRIMARY KEY (id);


--
-- Name: tenant_memberships tenant_memberships_tenant_id_account_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_memberships
    ADD CONSTRAINT tenant_memberships_tenant_id_account_id_key UNIQUE (tenant_id, account_id);


--
-- Name: tenant_memberships tenant_memberships_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_memberships
    ADD CONSTRAINT tenant_memberships_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_slug_key UNIQUE (slug);


--
-- Name: unit_neighborhoods unit_neighborhoods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_neighborhoods
    ADD CONSTRAINT unit_neighborhoods_pkey PRIMARY KEY (id);


--
-- Name: unit_neighborhoods unit_neighborhoods_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_neighborhoods
    ADD CONSTRAINT unit_neighborhoods_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: unit_order_counters unit_order_counters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_order_counters
    ADD CONSTRAINT unit_order_counters_pkey PRIMARY KEY (tenant_id, unit_id);


--
-- Name: unit_settings unit_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_settings
    ADD CONSTRAINT unit_settings_pkey PRIMARY KEY (tenant_id, unit_id);


--
-- Name: unit_shifts unit_shifts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_shifts
    ADD CONSTRAINT unit_shifts_pkey PRIMARY KEY (id);


--
-- Name: unit_shifts unit_shifts_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_shifts
    ADD CONSTRAINT unit_shifts_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: units units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_pkey PRIMARY KEY (id);


--
-- Name: units units_tenant_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_tenant_id_id_key UNIQUE (tenant_id, id);


--
-- Name: account_invites_open_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX account_invites_open_idx ON public.account_invites USING btree (account_id) WHERE (used_at IS NULL);


--
-- Name: coupons_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX coupons_code_key ON public.coupons USING btree (tenant_id, code) WHERE (archived_at IS NULL);


--
-- Name: coupons_featured_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX coupons_featured_key ON public.coupons USING btree (tenant_id) WHERE featured;


--
-- Name: menu_option_group_links_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_option_group_links_category_idx ON public.menu_option_group_links USING btree (tenant_id, category_id);


--
-- Name: menu_option_group_links_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_option_group_links_product_idx ON public.menu_option_group_links USING btree (tenant_id, product_id);


--
-- Name: menu_option_item_prices_size_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_option_item_prices_size_idx ON public.menu_option_item_prices USING btree (tenant_id, size_id);


--
-- Name: menu_option_items_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_option_items_group_idx ON public.menu_option_items USING btree (tenant_id, group_id);


--
-- Name: menu_option_items_variant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_option_items_variant_idx ON public.menu_option_items USING btree (tenant_id, variant_id);


--
-- Name: menu_product_ingredients_ingredient_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_product_ingredients_ingredient_idx ON public.menu_product_ingredients USING btree (tenant_id, ingredient_id);


--
-- Name: menu_product_prices_size_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_product_prices_size_idx ON public.menu_product_prices USING btree (tenant_id, size_id);


--
-- Name: menu_products_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_products_category_idx ON public.menu_products USING btree (tenant_id, category_id);


--
-- Name: menu_products_tier_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_products_tier_idx ON public.menu_products USING btree (tenant_id, tier_id);


--
-- Name: menu_tier_prices_size_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_tier_prices_size_idx ON public.menu_tier_prices USING btree (tenant_id, size_id);


--
-- Name: menu_variants_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX menu_variants_product_idx ON public.menu_variants USING btree (tenant_id, product_id);


--
-- Name: option_item_prices_size_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX option_item_prices_size_idx ON public.option_item_prices USING btree (tenant_id, size_id);


--
-- Name: option_items_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX option_items_group_idx ON public.option_items USING btree (tenant_id, group_id);


--
-- Name: orders_coupon_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_coupon_idx ON public.orders USING btree (tenant_id, coupon_id) WHERE (coupon_id IS NOT NULL);


--
-- Name: orders_customer_phone_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_customer_phone_idx ON public.orders USING btree (tenant_id, customer_phone);


--
-- Name: orders_unit_updated_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_unit_updated_idx ON public.orders USING btree (tenant_id, unit_id, updated_at);


--
-- Name: outbox_pending_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX outbox_pending_idx ON public.outbox_events USING btree (next_attempt_at) WHERE (status = 'pending'::text);


--
-- Name: pizza_flavors_tier_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pizza_flavors_tier_idx ON public.pizza_flavors USING btree (tenant_id, tier_id);


--
-- Name: platform_audit_tenant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX platform_audit_tenant_idx ON public.platform_audit USING btree (tenant_id, at DESC);


--
-- Name: price_tier_prices_size_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX price_tier_prices_size_idx ON public.price_tier_prices USING btree (tenant_id, size_id);


--
-- Name: product_option_group_links_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_option_group_links_group_idx ON public.product_option_group_links USING btree (tenant_id, group_id);


--
-- Name: product_option_items_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_option_items_group_idx ON public.product_option_items USING btree (tenant_id, group_id);


--
-- Name: product_variants_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_variants_product_idx ON public.product_variants USING btree (tenant_id, product_id);


--
-- Name: products_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX products_category_idx ON public.products USING btree (tenant_id, category_id);


--
-- Name: sessions_account_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessions_account_idx ON public.sessions USING btree (account_id);


--
-- Name: unit_neighborhoods_unit_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX unit_neighborhoods_unit_idx ON public.unit_neighborhoods USING btree (tenant_id, unit_id);


--
-- Name: unit_shifts_unit_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX unit_shifts_unit_idx ON public.unit_shifts USING btree (tenant_id, unit_id);


--
-- Name: account_invites account_invites_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_invites
    ADD CONSTRAINT account_invites_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE CASCADE;


--
-- Name: account_invites account_invites_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_invites
    ADD CONSTRAINT account_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.accounts(id);


--
-- Name: catalog_settings catalog_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_settings
    ADD CONSTRAINT catalog_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: coupons coupons_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: membership_units membership_units_tenant_id_membership_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membership_units
    ADD CONSTRAINT membership_units_tenant_id_membership_id_fkey FOREIGN KEY (tenant_id, membership_id) REFERENCES public.tenant_memberships(tenant_id, id) ON DELETE CASCADE;


--
-- Name: membership_units membership_units_tenant_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membership_units
    ADD CONSTRAINT membership_units_tenant_id_unit_id_fkey FOREIGN KEY (tenant_id, unit_id) REFERENCES public.units(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_categories menu_categories_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_categories
    ADD CONSTRAINT menu_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_categories menu_categories_tenant_id_grid_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_categories
    ADD CONSTRAINT menu_categories_tenant_id_grid_id_fkey FOREIGN KEY (tenant_id, grid_id) REFERENCES public.menu_size_grids(tenant_id, id);


--
-- Name: menu_ingredients menu_ingredients_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_ingredients
    ADD CONSTRAINT menu_ingredients_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_category_id_fkey FOREIGN KEY (tenant_id, category_id) REFERENCES public.menu_categories(tenant_id, id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_group_id_fkey FOREIGN KEY (tenant_id, group_id) REFERENCES public.menu_option_groups(tenant_id, id);


--
-- Name: menu_option_group_links menu_option_group_links_tenant_id_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_group_links
    ADD CONSTRAINT menu_option_group_links_tenant_id_product_id_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.menu_products(tenant_id, id);


--
-- Name: menu_option_groups menu_option_groups_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_groups
    ADD CONSTRAINT menu_option_groups_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_option_groups menu_option_groups_tenant_id_grid_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_groups
    ADD CONSTRAINT menu_option_groups_tenant_id_grid_id_fkey FOREIGN KEY (tenant_id, grid_id) REFERENCES public.menu_size_grids(tenant_id, id);


--
-- Name: menu_option_item_prices menu_option_item_prices_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_item_prices
    ADD CONSTRAINT menu_option_item_prices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_option_item_prices menu_option_item_prices_tenant_id_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_item_prices
    ADD CONSTRAINT menu_option_item_prices_tenant_id_item_id_fkey FOREIGN KEY (tenant_id, item_id) REFERENCES public.menu_option_items(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_option_item_prices menu_option_item_prices_tenant_id_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_item_prices
    ADD CONSTRAINT menu_option_item_prices_tenant_id_size_id_fkey FOREIGN KEY (tenant_id, size_id) REFERENCES public.menu_sizes(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_option_items menu_option_items_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_items
    ADD CONSTRAINT menu_option_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_option_items menu_option_items_tenant_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_items
    ADD CONSTRAINT menu_option_items_tenant_id_group_id_fkey FOREIGN KEY (tenant_id, group_id) REFERENCES public.menu_option_groups(tenant_id, id);


--
-- Name: menu_option_items menu_option_items_tenant_id_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_option_items
    ADD CONSTRAINT menu_option_items_tenant_id_variant_id_fkey FOREIGN KEY (tenant_id, variant_id) REFERENCES public.menu_variants(tenant_id, id);


--
-- Name: menu_product_ingredients menu_product_ingredients_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_ingredients
    ADD CONSTRAINT menu_product_ingredients_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_product_ingredients menu_product_ingredients_tenant_id_ingredient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_ingredients
    ADD CONSTRAINT menu_product_ingredients_tenant_id_ingredient_id_fkey FOREIGN KEY (tenant_id, ingredient_id) REFERENCES public.menu_ingredients(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_product_ingredients menu_product_ingredients_tenant_id_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_ingredients
    ADD CONSTRAINT menu_product_ingredients_tenant_id_product_id_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.menu_products(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_product_prices menu_product_prices_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_prices
    ADD CONSTRAINT menu_product_prices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_product_prices menu_product_prices_tenant_id_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_prices
    ADD CONSTRAINT menu_product_prices_tenant_id_product_id_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.menu_products(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_product_prices menu_product_prices_tenant_id_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_product_prices
    ADD CONSTRAINT menu_product_prices_tenant_id_size_id_fkey FOREIGN KEY (tenant_id, size_id) REFERENCES public.menu_sizes(tenant_id, id) ON DELETE CASCADE;


--
-- Name: menu_products menu_products_tenant_id_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_products
    ADD CONSTRAINT menu_products_tenant_id_category_id_fkey FOREIGN KEY (tenant_id, category_id) REFERENCES public.menu_categories(tenant_id, id);


--
-- Name: menu_products menu_products_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_products
    ADD CONSTRAINT menu_products_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_products menu_products_tenant_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_products
    ADD CONSTRAINT menu_products_tenant_id_tier_id_fkey FOREIGN KEY (tenant_id, tier_id) REFERENCES public.menu_tiers(tenant_id, id);


--
-- Name: menu_size_grids menu_size_grids_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_size_grids
    ADD CONSTRAINT menu_size_grids_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_sizes menu_sizes_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_sizes
    ADD CONSTRAINT menu_sizes_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_sizes menu_sizes_tenant_id_grid_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_sizes
    ADD CONSTRAINT menu_sizes_tenant_id_grid_id_fkey FOREIGN KEY (tenant_id, grid_id) REFERENCES public.menu_size_grids(tenant_id, id);


--
-- Name: menu_tier_prices menu_tier_prices_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tier_prices
    ADD CONSTRAINT menu_tier_prices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_tier_prices menu_tier_prices_tenant_id_grid_id_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tier_prices
    ADD CONSTRAINT menu_tier_prices_tenant_id_grid_id_size_id_fkey FOREIGN KEY (tenant_id, grid_id, size_id) REFERENCES public.menu_sizes(tenant_id, grid_id, id) ON DELETE CASCADE;


--
-- Name: menu_tier_prices menu_tier_prices_tenant_id_grid_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tier_prices
    ADD CONSTRAINT menu_tier_prices_tenant_id_grid_id_tier_id_fkey FOREIGN KEY (tenant_id, grid_id, tier_id) REFERENCES public.menu_tiers(tenant_id, grid_id, id) ON DELETE CASCADE;


--
-- Name: menu_tiers menu_tiers_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tiers
    ADD CONSTRAINT menu_tiers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_tiers menu_tiers_tenant_id_grid_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_tiers
    ADD CONSTRAINT menu_tiers_tenant_id_grid_id_fkey FOREIGN KEY (tenant_id, grid_id) REFERENCES public.menu_size_grids(tenant_id, id);


--
-- Name: menu_variants menu_variants_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_variants
    ADD CONSTRAINT menu_variants_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: menu_variants menu_variants_tenant_id_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu_variants
    ADD CONSTRAINT menu_variants_tenant_id_product_id_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.menu_products(tenant_id, id);


--
-- Name: option_groups option_groups_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_groups
    ADD CONSTRAINT option_groups_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: option_item_prices option_item_prices_tenant_id_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_item_prices
    ADD CONSTRAINT option_item_prices_tenant_id_item_id_fkey FOREIGN KEY (tenant_id, item_id) REFERENCES public.option_items(tenant_id, id) ON DELETE CASCADE;


--
-- Name: option_item_prices option_item_prices_tenant_id_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_item_prices
    ADD CONSTRAINT option_item_prices_tenant_id_size_id_fkey FOREIGN KEY (tenant_id, size_id) REFERENCES public.pizza_sizes(tenant_id, id) ON DELETE CASCADE;


--
-- Name: option_items option_items_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_items
    ADD CONSTRAINT option_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: option_items option_items_tenant_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.option_items
    ADD CONSTRAINT option_items_tenant_id_group_id_fkey FOREIGN KEY (tenant_id, group_id) REFERENCES public.option_groups(tenant_id, id);


--
-- Name: order_items order_items_tenant_id_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_tenant_id_order_id_fkey FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id);


--
-- Name: orders orders_coupon_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_coupon_fkey FOREIGN KEY (tenant_id, coupon_id) REFERENCES public.coupons(tenant_id, id);


--
-- Name: orders orders_tenant_id_neighborhood_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_tenant_id_neighborhood_id_fkey FOREIGN KEY (tenant_id, neighborhood_id) REFERENCES public.unit_neighborhoods(tenant_id, id);


--
-- Name: orders orders_tenant_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_tenant_id_unit_id_fkey FOREIGN KEY (tenant_id, unit_id) REFERENCES public.units(tenant_id, id);


--
-- Name: outbox_events outbox_events_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outbox_events
    ADD CONSTRAINT outbox_events_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: pizza_flavors pizza_flavors_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_flavors
    ADD CONSTRAINT pizza_flavors_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: pizza_flavors pizza_flavors_tenant_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_flavors
    ADD CONSTRAINT pizza_flavors_tenant_id_tier_id_fkey FOREIGN KEY (tenant_id, tier_id) REFERENCES public.price_tiers(tenant_id, id);


--
-- Name: pizza_settings pizza_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_settings
    ADD CONSTRAINT pizza_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: pizza_sizes pizza_sizes_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pizza_sizes
    ADD CONSTRAINT pizza_sizes_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: platform_audit platform_audit_operator_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit
    ADD CONSTRAINT platform_audit_operator_account_id_fkey FOREIGN KEY (operator_account_id) REFERENCES public.accounts(id);


--
-- Name: platform_audit platform_audit_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit
    ADD CONSTRAINT platform_audit_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: platform_operators platform_operators_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_operators
    ADD CONSTRAINT platform_operators_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id);


--
-- Name: price_tier_prices price_tier_prices_tenant_id_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_tier_prices
    ADD CONSTRAINT price_tier_prices_tenant_id_size_id_fkey FOREIGN KEY (tenant_id, size_id) REFERENCES public.pizza_sizes(tenant_id, id) ON DELETE CASCADE;


--
-- Name: price_tier_prices price_tier_prices_tenant_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_tier_prices
    ADD CONSTRAINT price_tier_prices_tenant_id_tier_id_fkey FOREIGN KEY (tenant_id, tier_id) REFERENCES public.price_tiers(tenant_id, id) ON DELETE CASCADE;


--
-- Name: price_tiers price_tiers_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_tiers
    ADD CONSTRAINT price_tiers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: product_categories product_categories_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: product_option_group_links product_option_group_links_tenant_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_group_links
    ADD CONSTRAINT product_option_group_links_tenant_id_group_id_fkey FOREIGN KEY (tenant_id, group_id) REFERENCES public.product_option_groups(tenant_id, id);


--
-- Name: product_option_group_links product_option_group_links_tenant_id_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_group_links
    ADD CONSTRAINT product_option_group_links_tenant_id_product_id_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.products(tenant_id, id);


--
-- Name: product_option_groups product_option_groups_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_groups
    ADD CONSTRAINT product_option_groups_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: product_option_items product_option_items_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_items
    ADD CONSTRAINT product_option_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: product_option_items product_option_items_tenant_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_items
    ADD CONSTRAINT product_option_items_tenant_id_group_id_fkey FOREIGN KEY (tenant_id, group_id) REFERENCES public.product_option_groups(tenant_id, id);


--
-- Name: product_variants product_variants_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: product_variants product_variants_tenant_id_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_tenant_id_product_id_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES public.products(tenant_id, id);


--
-- Name: products products_tenant_id_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_tenant_id_category_id_fkey FOREIGN KEY (tenant_id, category_id) REFERENCES public.product_categories(tenant_id, id);


--
-- Name: products products_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: sessions sessions_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_active_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_active_tenant_id_fkey FOREIGN KEY (active_tenant_id) REFERENCES public.tenants(id);


--
-- Name: tenant_appearance tenant_appearance_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_appearance
    ADD CONSTRAINT tenant_appearance_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: tenant_domains tenant_domains_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_domains
    ADD CONSTRAINT tenant_domains_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: tenant_memberships tenant_memberships_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_memberships
    ADD CONSTRAINT tenant_memberships_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id);


--
-- Name: tenant_memberships tenant_memberships_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_memberships
    ADD CONSTRAINT tenant_memberships_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: unit_neighborhoods unit_neighborhoods_tenant_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_neighborhoods
    ADD CONSTRAINT unit_neighborhoods_tenant_id_unit_id_fkey FOREIGN KEY (tenant_id, unit_id) REFERENCES public.units(tenant_id, id);


--
-- Name: unit_order_counters unit_order_counters_tenant_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_order_counters
    ADD CONSTRAINT unit_order_counters_tenant_id_unit_id_fkey FOREIGN KEY (tenant_id, unit_id) REFERENCES public.units(tenant_id, id);


--
-- Name: unit_settings unit_settings_tenant_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_settings
    ADD CONSTRAINT unit_settings_tenant_id_unit_id_fkey FOREIGN KEY (tenant_id, unit_id) REFERENCES public.units(tenant_id, id) ON DELETE CASCADE;


--
-- Name: unit_shifts unit_shifts_tenant_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unit_shifts
    ADD CONSTRAINT unit_shifts_tenant_id_unit_id_fkey FOREIGN KEY (tenant_id, unit_id) REFERENCES public.units(tenant_id, id) ON DELETE CASCADE;


--
-- Name: units units_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: catalog_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.catalog_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: coupons; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

--
-- Name: membership_units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.membership_units ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_ingredients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_ingredients ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_option_group_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_option_group_links ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_option_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_option_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_option_item_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_option_item_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_option_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_option_items ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_product_ingredients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_product_ingredients ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_product_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_product_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_products ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_size_grids; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_size_grids ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_sizes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_sizes ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_tier_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_tier_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_tiers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_tiers ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.menu_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: option_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.option_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: option_item_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.option_item_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: option_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.option_items ENABLE ROW LEVEL SECURITY;

--
-- Name: order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

--
-- Name: tenant_memberships own_memberships_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_memberships_read ON public.tenant_memberships FOR SELECT USING (((public.app_current_tenant() IS NULL) AND (account_id = public.app_current_account())));


--
-- Name: pizza_flavors; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pizza_flavors ENABLE ROW LEVEL SECURITY;

--
-- Name: pizza_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pizza_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: pizza_sizes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pizza_sizes ENABLE ROW LEVEL SECURITY;

--
-- Name: price_tier_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.price_tier_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: price_tiers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.price_tiers ENABLE ROW LEVEL SECURITY;

--
-- Name: product_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: product_option_group_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_option_group_links ENABLE ROW LEVEL SECURITY;

--
-- Name: product_option_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_option_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: product_option_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_option_items ENABLE ROW LEVEL SECURITY;

--
-- Name: product_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: tenant_appearance; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tenant_appearance ENABLE ROW LEVEL SECURITY;

--
-- Name: catalog_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.catalog_settings USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: coupons tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.coupons USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: membership_units tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.membership_units USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_categories tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_categories USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_ingredients tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_ingredients USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_option_group_links tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_option_group_links USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_option_groups tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_option_groups USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_option_item_prices tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_option_item_prices USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_option_items tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_option_items USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_product_ingredients tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_product_ingredients USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_product_prices tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_product_prices USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_products tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_products USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_size_grids tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_size_grids USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_sizes tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_sizes USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_tier_prices tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_tier_prices USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_tiers tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_tiers USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: menu_variants tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.menu_variants USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: option_groups tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.option_groups USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: option_item_prices tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.option_item_prices USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: option_items tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.option_items USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: order_items tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.order_items USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: orders tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.orders USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: pizza_flavors tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.pizza_flavors USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: pizza_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.pizza_settings USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: pizza_sizes tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.pizza_sizes USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: price_tier_prices tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.price_tier_prices USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: price_tiers tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.price_tiers USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: product_categories tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.product_categories USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: product_option_group_links tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.product_option_group_links USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: product_option_groups tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.product_option_groups USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: product_option_items tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.product_option_items USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: product_variants tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.product_variants USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: products tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.products USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: tenant_appearance tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.tenant_appearance USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: tenant_memberships tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.tenant_memberships USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: unit_neighborhoods tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.unit_neighborhoods USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: unit_order_counters tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.unit_order_counters USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: unit_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.unit_settings USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: unit_shifts tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.unit_shifts USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: units tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.units USING ((tenant_id = public.app_current_tenant())) WITH CHECK ((tenant_id = public.app_current_tenant()));


--
-- Name: tenant_memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: unit_neighborhoods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.unit_neighborhoods ENABLE ROW LEVEL SECURITY;

--
-- Name: unit_order_counters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.unit_order_counters ENABLE ROW LEVEL SECURITY;

--
-- Name: unit_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.unit_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: unit_shifts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.unit_shifts ENABLE ROW LEVEL SECURITY;

--
-- Name: units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict dbmate


--
-- Dbmate schema migrations
--

INSERT INTO public.schema_migrations (version) VALUES
    ('20261201000001'),
    ('20261201000002'),
    ('20261210000001'),
    ('20261220000001'),
    ('20261230000001'),
    ('20261231000001'),
    ('20270101000001'),
    ('20270102000001'),
    ('20270103000001'),
    ('20270104000001'),
    ('20270105000002');
