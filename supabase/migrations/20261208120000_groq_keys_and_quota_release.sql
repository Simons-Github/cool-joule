-- A user stores one own AI key; it belongs to either Gemini or Groq.
-- The table keeps its old name so that existing rows stay valid.
ALTER TABLE public.user_gemini_keys
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'gemini'
  CHECK (provider IN ('gemini', 'groq'));

COMMENT ON TABLE public.user_gemini_keys IS
  'Encrypted per-user AI API keys (Gemini or Groq). Readable only via service_role.';

-- Gives back a shared-key analysis that was claimed but then failed.
CREATE OR REPLACE FUNCTION public.release_food_photo_server_usage(p_user_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  UPDATE public.food_photo_server_usage
  SET use_count = use_count - 1
  WHERE user_id = p_user_id AND use_count > 0;
$$;

REVOKE ALL ON FUNCTION public.release_food_photo_server_usage(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_food_photo_server_usage(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.release_food_photo_server_usage(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.release_food_photo_server_usage(uuid) TO service_role;
