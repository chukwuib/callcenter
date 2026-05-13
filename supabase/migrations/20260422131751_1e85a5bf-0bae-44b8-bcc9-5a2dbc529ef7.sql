alter table public.call_logs replica identity full;
alter table public.agent_status replica identity full;
alter publication supabase_realtime add table public.call_logs;
alter publication supabase_realtime add table public.agent_status;