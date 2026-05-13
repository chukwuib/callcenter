ALTER TABLE public.ai_inbound_configs
  ADD COLUMN IF NOT EXISTS ollama_base_url text,
  ADD COLUMN IF NOT EXISTS ollama_api_key text,
  ADD COLUMN IF NOT EXISTS ollama_model text;