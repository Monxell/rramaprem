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
