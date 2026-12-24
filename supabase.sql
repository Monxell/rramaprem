-- Satu file untuk semua. Aman dijalankan ulang: buka Supabase > SQL Editor, tempel seluruh isi, lalu Run.

-- ===== 1. TABEL =====
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  role text not null default 'member' check (role in ('member', 'admin')),
  tokens integer not null default 0 check (tokens >= 0),
  banned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.users enable row level security;
alter table public.broadcasts enable row level security;
revoke all on public.users from anon, authenticated;
revoke all on public.broadcasts from anon, authenticated;

-- ===== 2. FUNGSI TOKEN (atomic) =====
create or replace function public.consume_token(uid uuid)
returns integer language plpgsql as $$
declare t integer;
begin
  update public.users set tokens = tokens - 1
  where id = uid and tokens > 0
  returning tokens into t;
  return t;
end $$;

create or replace function public.add_tokens(uid uuid, delta integer)
returns integer language plpgsql as $$
declare t integer;
begin
  update public.users set tokens = greatest(tokens + delta, 0)
  where id = uid
  returning tokens into t;
  return t;
end $$;

-- hanya server (service role) yang boleh memanggil fungsi token
revoke execute on function public.consume_token(uuid) from public, anon, authenticated;
revoke execute on function public.add_tokens(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_token(uuid) to service_role;
grant execute on function public.add_tokens(uuid, integer) to service_role;

-- ===== 3. JADIKAN ADMIN =====
-- Daftar dulu lewat /login.html dengan email admin, lalu jalankan:
-- update public.users set role = 'admin' where email = 'emailkamu@gmail.com';

-- ===== 4. IZIN UNTUK SERVER =====
grant usage on schema public to service_role;
grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.broadcasts to service_role;
create table if not exists public.activations (
  id bigint generated always as identity primary key,
  user_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.activations enable row level security;
revoke all on public.activations from anon, authenticated;
grant select, insert, delete on public.activations to service_role;

create or replace function public.remove_last_activation(uid uuid)
returns void language sql as $$
  delete from public.activations
  where id = (select id from public.activations where user_id = uid order by id desc limit 1);
$$;

create or replace function public.admin_stats()
returns json language sql stable as $$
  with t as (select (now() at time zone 'Asia/Jakarta')::date as today),
  a as (select (created_at at time zone 'Asia/Jakarta')::date as d from public.activations)
  select json_build_object(
    'today',   (select count(*) from a, t where a.d = t.today),
    'all',     (select count(*) from a),
    'members', (select count(*) from public.users where role = 'member'),
    'new',     (select count(*) from public.users, t where role = 'member' and (created_at at time zone 'Asia/Jakarta')::date = t.today),
    'banned',  (select count(*) from public.users where banned),
    'tokens',  (select coalesce(sum(tokens), 0) from public.users where role = 'member'),
    'empty',   (select count(*) from public.users where role = 'member' and tokens = 0),
    'week',    (select json_agg(json_build_object('d', to_char(g.day, 'DD/MM'),
                  'n', (select count(*) from a where a.d = g.day::date)) order by g.day)
                from t, generate_series(t.today - 6, t.today, interval '1 day') as g(day))
  );
$$;

revoke execute on function public.remove_last_activation(uuid) from public, anon, authenticated;
revoke execute on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.remove_last_activation(uuid) to service_role;
grant execute on function public.admin_stats() to service_role;
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  from_admin boolean not null default false,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists messages_user_idx on public.messages (user_id, id);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, insert on public.messages to service_role;

-- ===== CHAT TAMU (belum login) =====
alter table public.messages alter column user_id drop not null;
alter table public.messages add column if not exists guest_id uuid;
alter table public.messages add column if not exists guest_email text;

-- ===== NAMA MEMBER =====
alter table public.users add column if not exists name text;

-- ===== PROFIL, HARGA, ULASAN =====
alter table public.users add column if not exists avatar text;
create table if not exists public.settings (key text primary key, value jsonb not null);
create table if not exists public.reviews (
  user_id uuid primary key references public.users(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.settings enable row level security;
alter table public.reviews enable row level security;
revoke all on public.settings, public.reviews from anon, authenticated;
grant select, insert, update, delete on public.settings, public.reviews to service_role;

-- ===== RIWAYAT TOKEN =====
create table if not exists public.token_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  delta integer not null,
  balance integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists token_logs_user_idx on public.token_logs (user_id, id);
alter table public.token_logs enable row level security;
revoke all on public.token_logs from anon, authenticated;
grant select, insert on public.token_logs to service_role;

-- ===== BATAS PERCOBAAN (login dan chat tamu) =====
create table if not exists public.rate_hits (
  key text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_hits_idx on public.rate_hits (key, created_at);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;
grant select, insert on public.rate_hits to service_role;

-- ===== RIWAYAT AKUN (tersimpan di server) =====
create table if not exists public.account_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  email text not null,
  order_id text,
  plan_name text,
  valid_until text,
  method text not null,
  created_at timestamptz not null default now()
);
create index if not exists account_history_user_idx on public.account_history (user_id, id);
alter table public.account_history enable row level security;
revoke all on public.account_history from anon, authenticated;
grant select, insert, delete on public.account_history to service_role;

-- ===== PEMBAYARAN QRIS (ForcePay) =====
create table if not exists public.payments (
  invoice_id text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  credit integer not null check (credit > 0),
  amount integer not null check (amount > 0),
  total integer not null,
  qris_image text,
  expired_at timestamptz,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
-- satu member hanya boleh punya satu tagihan yang menunggu
create unique index if not exists payments_one_pending on public.payments (user_id) where status = 'pending';
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select, insert, update on public.payments to service_role;

-- tandai lunas dan tambah token dalam satu transaksi, jadi tidak bisa masuk dua kali
create or replace function public.settle_payment(inv text)
returns integer language plpgsql as $$
declare p record; t integer;
begin
  update public.payments set status = 'paid', paid_at = now()
  where invoice_id = inv and status <> 'paid'
  returning user_id, credit into p;
  if not found then return null; end if;
  update public.users set tokens = tokens + p.credit where id = p.user_id returning tokens into t;
  insert into public.token_logs (user_id, delta, balance, reason)
  values (p.user_id, p.credit, t, 'Beli ' || p.credit || ' kredit (QRIS)');
  return t;
end $$;
revoke execute on function public.settle_payment(text) from public, anon, authenticated;
grant execute on function public.settle_payment(text) to service_role;

-- ===== LEADERBOARD AKTIVASI (100 teratas, tanpa admin dan akun dibanned) =====
drop function if exists public.leaderboard();
create or replace function public.leaderboard(since timestamptz default null)
returns table (name text, avatar text, total bigint) language sql stable as $$
  select u.name, u.avatar, count(*) as total
  from public.activations a
  join public.users u on u.id = a.user_id
  where u.role = 'member' and not u.banned
    and (since is null or a.created_at >= since)
  group by u.id, u.name, u.avatar
  order by total desc, max(a.created_at)
  limit 100;
$$;
revoke execute on function public.leaderboard(timestamptz) from public, anon, authenticated;
grant execute on function public.leaderboard(timestamptz) to service_role;

-- muat ulang daftar fungsi di API Supabase
notify pgrst, 'reload schema';

-- ===== HALAMAN STATUS: hasil aktivasi dan riwayat gangguan =====
create table if not exists public.attempts (
  id bigint generated always as identity primary key,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists attempts_time_idx on public.attempts (created_at);
create table if not exists public.outages (
  id bigint generated always as identity primary key,
  message text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
-- hanya boleh ada satu gangguan yang belum selesai
create unique index if not exists outages_one_open on public.outages ((true)) where ended_at is null;
alter table public.attempts enable row level security;
alter table public.outages enable row level security;
revoke all on public.attempts, public.outages from anon, authenticated;
grant select, insert on public.attempts to service_role;
grant select, insert, update on public.outages to service_role;

create or replace function public.public_status()
returns json language sql stable as $$
  with a as (
    select ok, (created_at at time zone 'Asia/Jakarta')::date as d from public.attempts
    where created_at >= now() - interval '30 days'
  ), t as (select (now() at time zone 'Asia/Jakarta')::date as today)
  select json_build_object(
    'total',   (select count(*) from a),
    'success', (select count(*) from a where ok),
    'days',    (select json_agg(json_build_object('d', to_char(g.day, 'DD/MM'),
                  'total', (select count(*) from a where a.d = g.day::date),
                  'success', (select count(*) from a where a.d = g.day::date and ok)) order by g.day)
                from t, generate_series(t.today - 13, t.today, interval '1 day') as g(day)),
    'outages', (select coalesce(json_agg(o), '[]'::json) from
                (select message, started_at, ended_at from public.outages order by started_at desc limit 10) o)
  );
$$;
revoke execute on function public.public_status() from public, anon, authenticated;
grant execute on function public.public_status() to service_role;
notify pgrst, 'reload schema';

-- ===== LOG AKTIVITAS ADMIN =====
create table if not exists public.admin_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references public.users(id) on delete set null,
  action text not null,
  created_at timestamptz not null default now()
);
alter table public.admin_logs enable row level security;
revoke all on public.admin_logs from anon, authenticated;
grant select, insert on public.admin_logs to service_role;
