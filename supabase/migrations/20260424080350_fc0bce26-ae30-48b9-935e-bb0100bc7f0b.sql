-- ============================================================
-- Routing rules engine: skills, queues, ordered routing rules
-- ============================================================

-- Skills catalog
CREATE TABLE public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated view skills" ON public.skills
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage skills" ON public.skills
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER skills_set_updated_at
  BEFORE UPDATE ON public.skills
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Agent ↔ skill join (keyed by agent_email to match agent_status)
CREATE TABLE public.agent_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_email text NOT NULL,
  skill_id uuid NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agent_email, skill_id)
);

CREATE INDEX idx_agent_skills_skill ON public.agent_skills(skill_id);
CREATE INDEX idx_agent_skills_agent ON public.agent_skills(agent_email);

ALTER TABLE public.agent_skills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated view agent_skills" ON public.agent_skills
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage agent_skills" ON public.agent_skills
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Call queues (a routing rule can drop calls into a named queue)
CREATE TABLE public.call_queues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  hold_music_url text,
  hold_message text NOT NULL DEFAULT 'Please hold, an agent will be with you shortly.',
  max_wait_seconds integer NOT NULL DEFAULT 300,
  required_skill_id uuid REFERENCES public.skills(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.call_queues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated view call_queues" ON public.call_queues
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage call_queues" ON public.call_queues
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER call_queues_set_updated_at
  BEFORE UPDATE ON public.call_queues
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Queued calls (one row per session waiting for an agent)
CREATE TABLE public.queued_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL UNIQUE,
  queue_id uuid NOT NULL REFERENCES public.call_queues(id) ON DELETE CASCADE,
  caller_number text,
  callee_number text,
  required_skill_id uuid REFERENCES public.skills(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'waiting', -- waiting | dispatching | bridged | abandoned | timed_out
  assigned_agent_email text,
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  ended_at timestamptz
);

CREATE INDEX idx_queued_calls_status ON public.queued_calls(status);
CREATE INDEX idx_queued_calls_queue ON public.queued_calls(queue_id);

ALTER TABLE public.queued_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated view queued_calls" ON public.queued_calls
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage queued_calls" ON public.queued_calls
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Routing rules (ordered, first-match-wins)
CREATE TABLE public.routing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  priority integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,

  -- Conditions (all are optional; null = match any)
  caller_dids text[],                 -- match destinationNumber (the DID we own)
  caller_number_pattern text,         -- regex against callerNumber, e.g. ^\+234
  time_start time,                    -- inclusive, Africa/Lagos
  time_end time,                      -- exclusive, Africa/Lagos
  days_of_week int[],                 -- 0=Sun..6=Sat, Africa/Lagos
  required_skill_id uuid REFERENCES public.skills(id) ON DELETE SET NULL,

  -- Action
  action_type text NOT NULL CHECK (action_type IN ('sip','agent','queue','voicemail')),
  sip_uri text,                       -- for action_type='sip'; falls back to ELEVENLABS_SIP_URI
  queue_id uuid REFERENCES public.call_queues(id) ON DELETE SET NULL, -- for 'queue'
  voicemail_message text,             -- for 'voicemail'
  fallback_to_queue_id uuid REFERENCES public.call_queues(id) ON DELETE SET NULL, -- for 'agent' when none free

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_routing_rules_priority ON public.routing_rules(priority) WHERE is_active = true;

ALTER TABLE public.routing_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated view routing_rules" ON public.routing_rules
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage routing_rules" ON public.routing_rules
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER routing_rules_set_updated_at
  BEFORE UPDATE ON public.routing_rules
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Validation trigger for routing_rules action requirements
CREATE OR REPLACE FUNCTION public.validate_routing_rule()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.action_type = 'queue' AND NEW.queue_id IS NULL THEN
    RAISE EXCEPTION 'queue_id is required when action_type = queue';
  END IF;
  IF NEW.time_start IS NOT NULL AND NEW.time_end IS NULL THEN
    RAISE EXCEPTION 'time_end is required when time_start is set';
  END IF;
  IF NEW.time_end IS NOT NULL AND NEW.time_start IS NULL THEN
    RAISE EXCEPTION 'time_start is required when time_end is set';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER routing_rules_validate
  BEFORE INSERT OR UPDATE ON public.routing_rules
  FOR EACH ROW EXECUTE FUNCTION public.validate_routing_rule();

-- pg_cron + pg_net for the queue-runner schedule (used by next step)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;