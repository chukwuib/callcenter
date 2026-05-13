-- Telephony schema for PulsePoint.ng

create table if not exists public.agent_status (
  id uuid primary key default gen_random_uuid(),
  agent_email text not null unique,
  agent_name text,
  status text not null default 'offline' check (status in ('available','busy','away','offline')),
  last_call_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_status_status on public.agent_status(status);

create table if not exists public.call_logs (
  id uuid primary key default gen_random_uuid(),
  session_id text unique,
  direction text not null check (direction in ('inbound','outbound')),
  caller_number text,
  callee_number text,
  status text not null default 'initiated',
  agent_email text,
  duration_seconds integer default 0,
  recording_url text,
  hangup_cause text,
  amount numeric,
  currency text,
  started_at timestamptz default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_call_logs_session on public.call_logs(session_id);
create index if not exists idx_call_logs_agent on public.call_logs(agent_email);
create index if not exists idx_call_logs_started on public.call_logs(started_at desc);

create table if not exists public.call_events (
  id uuid primary key default gen_random_uuid(),
  session_id text,
  event_type text,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_call_events_session on public.call_events(session_id);

-- Updated_at trigger function
create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_agent_status_updated on public.agent_status;
create trigger trg_agent_status_updated
before update on public.agent_status
for each row execute function public.tg_set_updated_at();

drop trigger if exists trg_call_logs_updated on public.call_logs;
create trigger trg_call_logs_updated
before update on public.call_logs
for each row execute function public.tg_set_updated_at();

-- Enable RLS but add no public policies; only service role (edge functions) accesses these.
alter table public.agent_status enable row level security;
alter table public.call_logs enable row level security;
alter table public.call_events enable row level security;