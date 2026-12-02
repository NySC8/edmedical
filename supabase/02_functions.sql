-- edmedical — توابع (RPC)  |  بعد از 01_schema.sql اجرا شود
create or replace function public.is_admin() returns boolean language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false) $$;

-- پروفایل خودکار برای کاربر جدید
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, first_name, last_name, phone, display_name)
  values (new.id, new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'last_name',
          nullif(new.raw_user_meta_data ->> 'phone',''), new.raw_user_meta_data ->> 'display_name')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- بازدید هوشمند: فقط یک‌بار در روز برای هر بازدیدکننده شمرده می‌شود
create or replace function public.register_view(p_type text, p_slug text, p_visitor text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; ins integer;
begin
  if p_type not in ('post','episode') or p_visitor is null or char_length(p_visitor) not between 8 and 64 then return 0; end if;
  insert into view_events (target_type, target_slug, visitor_id) values (p_type, p_slug, p_visitor) on conflict do nothing;
  get diagnostics ins = row_count;
  if ins = 1 then
    if p_type = 'post' then update posts set views = views + 1 where slug = p_slug returning views into n;
    else update episodes set views = views + 1 where slug = p_slug returning views into n; end if;
  end if;
  return coalesce(n, public.get_views(p_type, p_slug));
end $$;

create or replace function public.get_views(p_type text, p_slug text) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(case when p_type = 'post' then (select views from posts where slug = p_slug)
                       else (select views from episodes where slug = p_slug) end, 0) $$;

-- ثبت سفارش: قیمت‌ها همیشه از جدول products خوانده می‌شود (نه از مرورگر)
create or replace function public.create_order(p_items jsonb, p_name text, p_phone text, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare oid uuid; tok uuid; ono text; sub integer := 0; tot integer := 0; r record; it jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'سبد خرید خالی است'; end if;
  if p_phone !~ '^09[0-9]{9}$' then raise exception 'شماره همراه نامعتبر است'; end if;
  ono := 'ED-' || to_char(now(), 'YYMMDD') || '-' || lpad((floor(random() * 90000) + 10000)::int::text, 5, '0');
  insert into orders (order_no, user_id, subtotal, total, customer_name, customer_phone, customer_email)
  values (ono, auth.uid(), 0, 0, p_name, p_phone, p_email) returning id, public_token into oid, tok;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into r from products where slug = it ->> 'slug' and is_active;
    if not found then raise exception 'محصول نامعتبر'; end if;
    insert into order_items (order_id, product_slug, product_kind, title, unit_price) values (oid, r.slug, r.kind, r.title, r.price);
    sub := sub + coalesce(r.compare_price, r.price); tot := tot + r.price;
  end loop;
  update orders set subtotal = sub, discount = sub - tot, total = tot where id = oid;
  return jsonb_build_object('order_id', oid, 'order_no', ono, 'token', tok, 'total', tot);
end $$;

-- ⚠ پرداخت نمایشی (DEMO). برای درگاه واقعی (زرین‌پال و ...) این تابع را حذف کنید و تأیید پرداخت را
--   در یک Edge Function انجام دهید (verify سمت سرور) — هرگز نتیجه‌ی پرداخت را از مرورگر قبول نکنید.
create or replace function public.mock_pay(p_order uuid, p_token uuid, p_success boolean, p_card_last4 text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; ref text;
begin
  select * into o from orders where id = p_order and public_token = p_token and status = 'pending';
  if not found then raise exception 'سفارش معتبر نیست'; end if;
  ref := 'MOCK-' || (floor(random() * 9000000000) + 1000000000)::bigint::text;
  insert into payments (order_id, status, amount, card_last4, ref_id) values (o.id, case when p_success then 'ok' else 'failed' end, o.total, right(coalesce(p_card_last4,''), 4), ref);
  update orders set status = case when p_success then 'paid' else 'failed' end, paid_at = case when p_success then now() end, gateway_ref = ref where id = o.id;
  if p_success and o.user_id is not null then
    insert into enrollments (user_id, product_slug, order_id)
    select o.user_id, x.slug, o.id from (
      select oi.product_slug as slug from order_items oi where oi.order_id = o.id and oi.product_kind = 'course'
      union select unnest(p.includes) from order_items oi join products p on p.slug = oi.product_slug where oi.order_id = o.id and oi.product_kind = 'package'
    ) x on conflict do nothing;
  end if;
  return jsonb_build_object('status', case when p_success then 'paid' else 'failed' end, 'ref_id', ref);
end $$;

grant execute on function public.register_view(text,text,text), public.get_views(text,text), public.create_order(jsonb,text,text,text), public.mock_pay(uuid,uuid,boolean,text) to anon, authenticated;
