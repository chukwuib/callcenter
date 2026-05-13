-- Public storage bucket for AI TTS audio that Africa's Talking <Play> URLs reference.
INSERT INTO storage.buckets (id, name, public)
VALUES ('tts-audio', 'tts-audio', true)
ON CONFLICT (id) DO NOTHING;

-- Anyone can read (AT needs anonymous public URL access).
DROP POLICY IF EXISTS "Public read tts-audio" ON storage.objects;
CREATE POLICY "Public read tts-audio"
ON storage.objects FOR SELECT
USING (bucket_id = 'tts-audio');

-- Only service role writes (edge function uses SUPABASE_SERVICE_ROLE_KEY).
DROP POLICY IF EXISTS "Service writes tts-audio" ON storage.objects;
CREATE POLICY "Service writes tts-audio"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'tts-audio');