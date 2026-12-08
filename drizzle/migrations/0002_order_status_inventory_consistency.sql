CREATE OR REPLACE FUNCTION public.handle_order_inventory_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  -- Terminal states are guarded by orders_terminal_status_guard; never act twice.
  IF OLD.status::text IN ('cancelled', 'delivered') THEN RETURN NEW; END IF;

  IF NEW.status::text = 'cancelled' THEN
    IF NEW.inventory_managed THEN
      UPDATE public.products p
      SET reserved_quantity = GREATEST(0, p.reserved_quantity - lines.quantity),
          in_stock = (COALESCE(p.stock_quantity, 0) - GREATEST(0, p.reserved_quantity - lines.quantity)) > 0
      FROM (SELECT product_id, SUM(quantity)::integer AS quantity FROM public.order_items WHERE order_id = NEW.id GROUP BY product_id) lines
      WHERE p.id = lines.product_id;
      INSERT INTO public.inventory_movements(product_id, order_id, quantity, kind, actor_id, note)
      SELECT product_id, NEW.id, quantity, 'release', auth.uid(), NEW.cancel_reason FROM public.order_items WHERE order_id = NEW.id;
    ELSE
      UPDATE public.products p
      SET stock_quantity = COALESCE(p.stock_quantity, 0) + lines.quantity, in_stock = true
      FROM (SELECT product_id, SUM(quantity)::integer AS quantity FROM public.order_items WHERE order_id = NEW.id GROUP BY product_id) lines
      WHERE p.id = lines.product_id;
      INSERT INTO public.inventory_movements(product_id, order_id, quantity, kind, actor_id, note)
      SELECT product_id, NEW.id, quantity, 'restock', auth.uid(), 'Legacy cancelled order' FROM public.order_items WHERE order_id = NEW.id;
    END IF;
  ELSIF NEW.status::text = 'delivered' AND NEW.inventory_managed THEN
    UPDATE public.products p
    SET stock_quantity = GREATEST(0, COALESCE(p.stock_quantity, 0) - lines.quantity),
        reserved_quantity = GREATEST(0, p.reserved_quantity - lines.quantity),
        in_stock = (GREATEST(0, COALESCE(p.stock_quantity, 0) - lines.quantity) - GREATEST(0, p.reserved_quantity - lines.quantity)) > 0
    FROM (SELECT product_id, SUM(quantity)::integer AS quantity FROM public.order_items WHERE order_id = NEW.id GROUP BY product_id) lines
    WHERE p.id = lines.product_id;
    INSERT INTO public.inventory_movements(product_id, order_id, quantity, kind, actor_id, note)
    SELECT product_id, NEW.id, quantity, 'delivery', auth.uid(), NULL FROM public.order_items WHERE order_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_terminal_order_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status::text IN ('cancelled', 'delivered') THEN
    RAISE EXCEPTION 'order_status_final';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS orders_terminal_status_guard ON public.orders;
CREATE TRIGGER orders_terminal_status_guard BEFORE UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.guard_terminal_order_status();

CREATE OR REPLACE FUNCTION public.place_order_atomic(p_request_id uuid, p_full_name text, p_phone text, p_city text, p_address text, p_notes text, p_payment_method payment_method, p_discount_code text, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_product record;
  v_discount public.discount_codes%rowtype;
  v_ids uuid[];
  v_quantity integer;
  v_expected numeric;
  v_subtotal numeric := 0;
  v_discount_amount numeric := 0;
  v_code text;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'request_id_required'; END IF;
  IF length(trim(p_full_name)) < 2 OR length(trim(p_full_name)) > 120 THEN RAISE EXCEPTION 'invalid_full_name'; END IF;
  IF trim(p_phone) !~ '^(?:\+962|00962|0)7[789][0-9]{7}$' THEN RAISE EXCEPTION 'invalid_phone'; END IF;
  IF length(trim(p_city)) < 2 OR length(trim(p_address)) < 3 THEN RAISE EXCEPTION 'invalid_address'; END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 60 THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || p_request_id::text, 0));

  SELECT * INTO v_order FROM public.orders WHERE user_id = v_user_id AND request_id = p_request_id;
  IF FOUND THEN
    RETURN jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'total', v_order.total, 'discount', v_order.discount_amount, 'duplicate', true);
  END IF;

  IF (SELECT count(*) FROM public.orders WHERE user_id = v_user_id AND created_at >= now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'too_many_orders';
  END IF;

  SELECT array_agg((entry->>'product_id')::uuid) INTO v_ids FROM jsonb_array_elements(p_items) entry;
  IF (SELECT count(DISTINCT id) FROM unnest(v_ids) id) <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'duplicate_product';
  END IF;

  FOR v_product IN
    SELECT * FROM public.products WHERE id = ANY(v_ids) ORDER BY id FOR UPDATE
  LOOP
    SELECT (entry->>'quantity')::integer, NULLIF(entry->>'expected_price', '')::numeric
    INTO v_quantity, v_expected
    FROM jsonb_array_elements(p_items) entry
    WHERE (entry->>'product_id')::uuid = v_product.id;

    IF v_quantity IS NULL OR v_quantity < 1 OR v_quantity > 9999 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;
    IF v_product.in_stock IS FALSE THEN RAISE EXCEPTION 'product_missing:%', v_product.name_ar; END IF;
    IF v_expected IS NOT NULL AND v_expected <> v_product.price THEN RAISE EXCEPTION 'price_changed:%', v_product.name_ar; END IF;
    IF COALESCE(v_product.stock_quantity, 0) - v_product.reserved_quantity < v_quantity THEN
      RAISE EXCEPTION 'insufficient_stock:%', v_product.name_ar;
    END IF;

    UPDATE public.products
    SET reserved_quantity = reserved_quantity + v_quantity,
        in_stock = (stock_quantity - reserved_quantity - v_quantity) > 0
    WHERE id = v_product.id;
    v_subtotal := v_subtotal + v_product.price * v_quantity;
  END LOOP;

  IF (SELECT count(*) FROM public.products WHERE id = ANY(v_ids)) <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'product_missing';
  END IF;

  v_code := NULLIF(upper(trim(COALESCE(p_discount_code, ''))), '');
  IF v_code IS NOT NULL THEN
    SELECT * INTO v_discount FROM public.discount_codes WHERE upper(code) = v_code AND active = true FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_code'; END IF;
    IF v_discount.expires_at IS NOT NULL AND v_discount.expires_at <= now() THEN RAISE EXCEPTION 'invalid_code'; END IF;
    IF v_discount.max_uses IS NOT NULL AND v_discount.used_count >= v_discount.max_uses THEN RAISE EXCEPTION 'invalid_code'; END IF;
    IF v_subtotal < v_discount.min_order THEN RAISE EXCEPTION 'invalid_code'; END IF;
    v_discount_amount := CASE WHEN v_discount.discount_type = 'percent'
      THEN v_subtotal * v_discount.discount_value / 100
      ELSE v_discount.discount_value END;
    v_discount_amount := LEAST(v_discount_amount, v_subtotal);
    UPDATE public.discount_codes SET used_count = used_count + 1 WHERE id = v_discount.id;
  END IF;

  INSERT INTO public.orders(
    user_id, request_id, inventory_managed, full_name, phone, city, address, notes,
    subtotal, delivery_fee, total, discount_code, discount_amount, payment_method
  ) VALUES (
    v_user_id, p_request_id, true, trim(p_full_name), trim(p_phone), trim(p_city), trim(p_address), NULLIF(trim(COALESCE(p_notes, '')), ''),
    v_subtotal, 5, GREATEST(0, v_subtotal + 5 - v_discount_amount), v_code, v_discount_amount, p_payment_method
  ) RETURNING * INTO v_order;

  INSERT INTO public.order_items(order_id, product_id, product_name, unit_price, quantity, subtotal)
  SELECT v_order.id, p.id, p.name_ar, p.price, (entry->>'quantity')::integer,
         p.price * (entry->>'quantity')::integer
  FROM jsonb_array_elements(p_items) entry
  JOIN public.products p ON p.id = (entry->>'product_id')::uuid;

  INSERT INTO public.inventory_movements(product_id, order_id, quantity, kind, actor_id, note)
  SELECT (entry->>'product_id')::uuid, v_order.id, (entry->>'quantity')::integer, 'reserve', v_user_id, NULL
  FROM jsonb_array_elements(p_items) entry;

  -- The initial 'pending' tracking row is written by trg_initial_order_tracking.

  DELETE FROM public.cart_items WHERE user_id = v_user_id;

  RETURN jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'total', v_order.total, 'discount', v_order.discount_amount, 'duplicate', false);
END;
$function$;