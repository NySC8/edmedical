-- edmedical — افزونه‌ها: درخواست تماس، سیاست‌های مدیر، تنظیمات، آمار  |  بعد از 04 اجرا شود
-- ───────── ۱) درخواست تماس مشتری (شماره‌ای که مشتری می‌گذارد تا زنگ بزنیم) ─────────
create table if not exists public.callback_requests (
  id uuid primary key default gen_random_uuid(),
  name text check (name is null or char_length(name) <= 80),
  phone text not null check (phone ~ '^09[0-9]{9}$'),
  page text,
  status text not null default 'new' check (status in ('new','called','done','spam')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists callback_status_idx on public.callback_requests (status, created_at desc);
alter table public.callback_requests enable row level security;
-- ضد اسپم: از یک شماره، در ۱۰ دقیقه بیش از یک درخواست پذیرفته نمی‌شود
create or replace function public.callback_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from callback_requests where phone = new.phone and created_at > now() - interval '10 minutes') then
    raise exception 'درخواست قبلی شما ثبت شده است؛ به‌زودی تماس می‌گیریم';
  end if;
  new.status := 'new'; new.note := null;
  return new;
end $$;
drop trigger if exists callback_guard_t on public.callback_requests;
create trigger callback_guard_t before insert on public.callback_requests for each row execute function public.callback_guard();
create policy "callback_insert" on public.callback_requests for insert to anon, authenticated with check (true);
create policy "callback_admin_all" on public.callback_requests for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke select, update, delete on public.callback_requests from anon;

-- ───────── ۲) دسترسی مدیر به پیام‌ها و مشترکین (خواندن/ویرایش/حذف) ─────────
create policy "contact_admin_upd" on public.contact_messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "contact_admin_del" on public.contact_messages for delete to authenticated using (public.is_admin());
create policy "news_admin_del" on public.newsletter_subscribers for delete to authenticated using (public.is_admin());
-- مدیر همه‌ی سفارش‌ها را می‌بیند (سیاست orders_select_own این را قبلاً پوشش داده است)

-- ───────── ۳) تنظیمات سایت + قفل پرداخت نمایشی ─────────
create table if not exists public.app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
create policy "settings_admin" on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.app_settings (key, value) values ('demo_payment', 'true'::jsonb) on conflict (key) do nothing;
-- ⚠ هنگام انتشار نهایی (درگاه واقعی): این یک خط را اجرا کنید تا پرداخت نمایشی برای همیشه بسته شود:
--   update public.app_settings set value = 'false'::jsonb where key = 'demo_payment';

create or replace function public.mock_pay(p_order uuid, p_token uuid, p_success boolean, p_card_last4 text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; ref text;
begin
  if not coalesce((select (value)::boolean from app_settings where key = 'demo_payment'), false) then
    raise exception 'پرداخت نمایشی غیرفعال است';
  end if;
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

-- ───────── ۴) آمار پیشخوان مدیر (فقط مدیر) ─────────
create or replace function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'orders_paid', (select count(*) from orders where status = 'paid'),
    'revenue', coalesce((select sum(total) from orders where status = 'paid'), 0),
    'orders_pending', (select count(*) from orders where status = 'pending'),
    'callbacks_new', (select count(*) from callback_requests where status = 'new'),
    'messages', (select count(*) from contact_messages),
    'subscribers', (select count(*) from newsletter_subscribers),
    'comments_pending', (select count(*) from comments where not is_approved),
    'users', (select count(*) from profiles));
end $$;
revoke all on function public.admin_stats() from anon;
grant execute on function public.admin_stats() to authenticated;
