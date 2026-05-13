-- Live emotion + transfer-note enrichments

ALTER TABLE public.call_logs
  ADD COLUMN IF NOT EXISTS emotion text,
  ADD COLUMN IF NOT EXISTS emotion_score numeric,
  ADD COLUMN IF NOT EXISTS emotion_reason text,
  ADD COLUMN IF NOT EXISTS emotion_updated_at timestamp with time zone;

CREATE INDEX IF NOT EXISTS idx_call_logs_active_emotion
  ON public.call_logs (ended_at, emotion_updated_at)
  WHERE ended_at IS NULL;

-- Make sure realtime delivers full row payloads for emotion updates
ALTER TABLE public.call_logs REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'call_logs'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.call_logs';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'agent_status'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_status';
  END IF;
END $$;