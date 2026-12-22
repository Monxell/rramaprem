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
