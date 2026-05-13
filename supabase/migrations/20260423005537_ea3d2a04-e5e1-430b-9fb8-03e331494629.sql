-- Enable pgvector for embeddings
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- =========================================================
-- AI Inbound Configs
-- =========================================================
CREATE TABLE public.ai_inbound_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  ai_provider text NOT NULL DEFAULT 'elevenlabs', -- elevenlabs, gemini, hybrid
  llm_model text NOT NULL DEFAULT 'google/gemini-2.5-flash',
  voice_id text, -- ElevenLabs voice id
  elevenlabs_agent_id text, -- created via sync function
  default_language text NOT NULL DEFAULT 'en',
  supported_languages text[] NOT NULL DEFAULT ARRAY['en','ha','ig','yo']::text[],
  welcome_greeting text NOT NULL DEFAULT 'Hello, thank you for calling. How can I help you today?',
  system_prompt text NOT NULL DEFAULT 'You are a friendly, professional customer service agent. Default to English. If the caller asks you to speak Hausa, Igbo, or Yoruba, switch to that language and continue the conversation in it.',
  enable_human_escalation boolean NOT NULL DEFAULT true,
  escalation_phrase text DEFAULT 'speak to a human',
  enable_caller_memory boolean NOT NULL DEFAULT true,
  enable_knowledge_base boolean NOT NULL DEFAULT true,
  max_call_duration_seconds integer NOT NULL DEFAULT 600,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_inbound_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage ai_inbound_configs"
ON public.ai_inbound_configs FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated view ai_inbound_configs"
ON public.ai_inbound_configs FOR SELECT TO authenticated
USING (true);

CREATE TRIGGER tg_ai_inbound_configs_updated
BEFORE UPDATE ON public.ai_inbound_configs
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Only one active inbound config at a time
CREATE UNIQUE INDEX one_active_ai_inbound_config
ON public.ai_inbound_configs (is_active) WHERE is_active = true;

-- =========================================================
-- Knowledge Base
-- =========================================================
CREATE TABLE public.knowledge_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  file_path text, -- storage path
  source_url text,
  content text, -- raw extracted text
  status text NOT NULL DEFAULT 'pending', -- pending, processing, ready, failed
  error_message text,
  chunk_count integer NOT NULL DEFAULT 0,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage knowledge_documents"
ON public.knowledge_documents FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated view knowledge_documents"
ON public.knowledge_documents FOR SELECT TO authenticated
USING (true);

CREATE TRIGGER tg_knowledge_documents_updated
BEFORE UPDATE ON public.knowledge_documents
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  content text NOT NULL,
  embedding vector(768), -- gemini text-embedding-004 dimension
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage knowledge_chunks"
ON public.knowledge_chunks FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_knowledge_chunks_document ON public.knowledge_chunks(document_id);
CREATE INDEX idx_knowledge_chunks_embedding ON public.knowledge_chunks
USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- =========================================================
-- Caller Memory
-- =========================================================
CREATE TABLE public.caller_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number text NOT NULL UNIQUE,
  display_name text,
  preferred_language text DEFAULT 'en',
  notes text, -- AI-maintained summary
  total_calls integer NOT NULL DEFAULT 0,
  last_call_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.caller_memory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view caller_memory"
ON public.caller_memory FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update caller_memory"
ON public.caller_memory FOR UPDATE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER tg_caller_memory_updated
BEFORE UPDATE ON public.caller_memory
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.caller_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_id uuid NOT NULL REFERENCES public.caller_memory(id) ON DELETE CASCADE,
  session_id text,
  call_log_id uuid,
  language text,
  transcript text,
  summary text,
  sentiment text,
  outcome text,
  duration_seconds integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.caller_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view caller_conversations"
ON public.caller_conversations FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_caller_conversations_caller ON public.caller_conversations(caller_id);

-- =========================================================
-- Outbound Campaigns
-- =========================================================
CREATE TABLE public.outbound_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft', -- draft, scheduled, running, paused, completed, failed
  ai_provider text NOT NULL DEFAULT 'elevenlabs',
  llm_model text NOT NULL DEFAULT 'google/gemini-2.5-flash',
  voice_id text,
  elevenlabs_agent_id text,
  language text NOT NULL DEFAULT 'en',
  script_prompt text NOT NULL, -- system prompt for the AI on this campaign
  opening_line text NOT NULL, -- first thing AI says when call connects
  goal text, -- e.g. "book appointment", "collect feedback"
  max_concurrent_calls integer NOT NULL DEFAULT 1,
  max_call_duration_seconds integer NOT NULL DEFAULT 300,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  total_contacts integer NOT NULL DEFAULT 0,
  completed_calls integer NOT NULL DEFAULT 0,
  successful_calls integer NOT NULL DEFAULT 0,
  failed_calls integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.outbound_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage outbound_campaigns"
ON public.outbound_campaigns FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated view outbound_campaigns"
ON public.outbound_campaigns FOR SELECT TO authenticated
USING (true);

CREATE TRIGGER tg_outbound_campaigns_updated
BEFORE UPDATE ON public.outbound_campaigns
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.campaign_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.outbound_campaigns(id) ON DELETE CASCADE,
  phone_number text NOT NULL,
  display_name text,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending', -- pending, queued, calling, completed, failed, skipped
  attempts integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.campaign_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage campaign_contacts"
ON public.campaign_contacts FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_campaign_contacts_campaign ON public.campaign_contacts(campaign_id);
CREATE INDEX idx_campaign_contacts_status ON public.campaign_contacts(campaign_id, status);

CREATE TABLE public.campaign_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.outbound_campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.campaign_contacts(id) ON DELETE CASCADE,
  session_id text,
  status text NOT NULL DEFAULT 'initiated',
  outcome text,
  transcript text,
  summary text,
  duration_seconds integer,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

ALTER TABLE public.campaign_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view campaign_calls"
ON public.campaign_calls FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_campaign_calls_campaign ON public.campaign_calls(campaign_id);

-- =========================================================
-- Storage Bucket for Knowledge Documents
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge-docs', 'knowledge-docs', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins read knowledge-docs"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'knowledge-docs' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins upload knowledge-docs"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'knowledge-docs' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update knowledge-docs"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'knowledge-docs' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete knowledge-docs"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'knowledge-docs' AND has_role(auth.uid(), 'admin'::app_role));

-- =========================================================
-- Vector Search Function
-- =========================================================
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
  query_embedding vector(768),
  match_count integer DEFAULT 5,
  match_threshold float DEFAULT 0.5
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  content text,
  similarity float
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    kc.id,
    kc.document_id,
    kc.content,
    1 - (kc.embedding <=> query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  WHERE kc.embedding IS NOT NULL
    AND 1 - (kc.embedding <=> query_embedding) > match_threshold
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Seed: a default inbound config
INSERT INTO public.ai_inbound_configs (name, is_active, ai_provider)
VALUES ('Default AI Receptionist', true, 'elevenlabs')
ON CONFLICT DO NOTHING;