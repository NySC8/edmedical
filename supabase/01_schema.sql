-- edmedical — ساختار دیتابیس (Supabase / PostgreSQL)
-- ترتیب اجرا: 01 → 02 → 03 → 04  (SQL Editor)
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text, last_name text, phone text unique, display_name text, avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint profiles_phone_fmt check (phone is null or phone ~ '^09[0-9]{9}$')
);

create table if not exists public.products (            -- دوره‌ها، پلن‌ها و پکیج‌ها
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('course','plan','package')),
  slug text not null unique, title text not null,
  price integer not null check (price >= 0), compare_price integer check (compare_price is null or compare_price >= price),
  hours integer, duration_label text, features jsonb not null default '[]'::jsonb, includes text[] not null default '{}',
  is_active boolean not null default true, sort integer not null default 0, created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(), slug text not null unique, title text not null, excerpt text, cover text,
  read_minutes integer not null default 5, published_at timestamptz not null default now(), views integer not null default 0,
  content_html text, is_published boolean not null default true, created_at timestamptz not null default now()
);

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(), slug text not null unique, title text not null, episode_no text not null,
  cover text, duration_seconds integer, media_url text,          -- media_url: لینک فیلم (mp4/webm/m3u8) که بعداً پر می‌شود
  description text, published_at timestamptz not null default now(), views integer not null default 0,
  is_published boolean not null default true, created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post','episode')), target_slug text not null,
  parent_id uuid references public.comments(id) on delete cascade,
  author_name text not null check (char_length(author_name) between 2 and 80),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  phone text not null check (phone ~ '^09[0-9]{9}$'),
  body text not null check (char_length(body) between 2 and 2000),
  is_admin boolean not null default false, is_approved boolean not null default false,
  user_id uuid references auth.users(id) on delete set null, created_at timestamptz not null default now()
);
create index if not exists comments_target_idx on public.comments (target_type, target_slug, created_at);

create table if not exists public.view_events (          -- بازدید هوشمند: هر بازدیدکننده در روز یک‌بار
  id bigserial primary key, target_type text not null, target_slug text not null, visitor_id text not null,
  viewed_on date not null default current_date, created_at timestamptz not null default now(),
  unique (target_type, target_slug, visitor_id, viewed_on)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(), order_no text not null unique,
  public_token uuid not null default gen_random_uuid(), user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','paid','failed','canceled')),
  subtotal integer not null, discount integer not null default 0, total integer not null,
  customer_name text not null, customer_phone text not null, customer_email text not null,
  gateway_ref text, created_at timestamptz not null default now(), paid_at timestamptz
);
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
  product_slug text not null, product_kind text not null, title text not null, unit_price integer not null, qty integer not null default 1
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
  status text not null, amount integer not null, card_last4 text, ref_id text, created_at timestamptz not null default now()
);
create table if not exists public.enrollments (
  user_id uuid not null references auth.users(id) on delete cascade, product_slug text not null,
  order_id uuid references public.orders(id) on delete set null, created_at timestamptz not null default now(),
  primary key (user_id, product_slug)
);
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80), email text not null, phone text not null check (phone ~ '^09[0-9]{9}$'),
  subject text, message text not null check (char_length(message) between 5 and 2000), created_at timestamptz not null default now()
);
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(), email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'), created_at timestamptz not null default now()
);

-- نمای عمومی دیدگاه‌ها (بدون ایمیل و شماره)
create or replace view public.comments_public as
  select id, target_type, target_slug, parent_id, author_name, body, is_admin, created_at
  from public.comments where is_approved;
