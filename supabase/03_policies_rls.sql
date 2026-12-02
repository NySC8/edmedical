-- edmedical — سیاست‌های امنیتی (Row Level Security)  |  بعد از 02 اجرا شود
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.posts enable row level security;
alter table public.episodes enable row level security;
alter table public.comments enable row level security;
alter table public.view_events enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.enrollments enable row level security;
alter table public.contact_messages enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- پروفایل: هر کاربر فقط پروفایل خودش
create policy "profiles_select_own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- محتوای عمومی
create policy "products_public" on public.products for select to anon, authenticated using (is_active);
create policy "posts_public" on public.posts for select to anon, authenticated using (is_published);
create policy "episodes_public" on public.episodes for select to anon, authenticated using (is_published);
create policy "products_admin" on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "posts_admin" on public.posts for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "episodes_admin" on public.episodes for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- دیدگاه: همه می‌توانند «ثبت» کنند (تأییدنشده)؛ نمایش فقط از نمای comments_public؛ مدیر همه‌چیز
create policy "comments_insert" on public.comments for insert to anon, authenticated with check (is_approved = false and is_admin = false);
create policy "comments_admin" on public.comments for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.comments_public to anon, authenticated;
revoke select on public.comments from anon, authenticated;
-- سفارش‌ها: فقط صاحب سفارش یا مدیر (ایجاد فقط با RPC)
create policy "orders_select_own" on public.orders for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "order_items_select_own" on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));
create policy "payments_select_own" on public.payments for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));
create policy "enrollments_select_own" on public.enrollments for select to authenticated using (user_id = auth.uid());
-- فرم تماس و خبرنامه: فقط درج
create policy "contact_insert" on public.contact_messages for insert to anon, authenticated with check (true);
create policy "contact_admin" on public.contact_messages for select to authenticated using (public.is_admin());
create policy "news_insert" on public.newsletter_subscribers for insert to anon, authenticated with check (true);
create policy "news_admin" on public.newsletter_subscribers for select to authenticated using (public.is_admin());
-- view_events: هیچ دسترسی مستقیمی ندارد (فقط RPC)
revoke all on public.view_events, public.payments from anon;
revoke insert, update, delete on public.orders, public.order_items, public.enrollments from anon, authenticated;
