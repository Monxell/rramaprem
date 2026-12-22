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
