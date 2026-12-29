-- ============================================================================
-- FASES 2 & 3 - ESPAÇO DE ESTUDO (NETFLIX) + PLAYBOOKS & FORMAÇÕES
-- TREMEMBÉ BIG VALLEY
-- Execute no SQL Editor do projeto Supabase (big-valley-rifas).
-- ============================================================================

-- 1. ESPAÇO DE ESTUDO (MATERIAIS: YOUTUBE, PDF, APRESENTAÇÃO, PLAYBOOK)
CREATE TABLE IF NOT EXISTS public.study_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  module_name text NOT NULL DEFAULT 'Fundamentos',
  material_type text NOT NULL CHECK (material_type IN ('youtube', 'pdf', 'presentation', 'playbook')),
  description text DEFAULT '',
  content_url text NOT NULL,
  cover_url text DEFAULT '',
  duration_label text DEFAULT '',
  is_featured boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_by text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id uuid NOT NULL REFERENCES public.study_materials(id) ON DELETE CASCADE,
  completed boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, material_id)
);

CREATE INDEX IF NOT EXISTS idx_study_mat_module ON public.study_materials(module_name, sort_order);
CREATE INDEX IF NOT EXISTS idx_study_prog_user ON public.study_progress(user_id);

ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coaches manage study_materials" ON public.study_materials;
CREATE POLICY "Coaches manage study_materials"
  ON public.study_materials FOR ALL
  USING (public.is_coach_or_admin())
  WITH CHECK (public.is_coach_or_admin());

DROP POLICY IF EXISTS "Approved users read published study_materials" ON public.study_materials;
CREATE POLICY "Approved users read published study_materials"
  ON public.study_materials FOR SELECT
  USING (
    public.is_coach_or_admin()
    OR (
      published = true
      AND EXISTS (
        SELECT 1 FROM public.athlete_portal_users
        WHERE user_id = auth.uid() AND status = 'approved'
      )
    )
  );

DROP POLICY IF EXISTS "Users manage own study_progress" ON public.study_progress;
CREATE POLICY "Users manage own study_progress"
  ON public.study_progress FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_materials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_progress TO authenticated;

-- 2. PLAYBOOK: FORMAÇÕES & JOGADAS
CREATE TABLE IF NOT EXISTS public.playbook_formations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  side text NOT NULL DEFAULT 'offense' CHECK (side IN ('offense', 'defense')),
  players jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.playbook_plays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  formation_id uuid REFERENCES public.playbook_formations(id) ON DELETE SET NULL,
  formation_name text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Ataque',
  side text NOT NULL DEFAULT 'offense' CHECK (side IN ('offense', 'defense')),
  notes text DEFAULT '',
  canvas_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_url text DEFAULT '',
  published boolean NOT NULL DEFAULT true,
  created_by text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_playbook_plays_cat ON public.playbook_plays(category, formation_name);

ALTER TABLE public.playbook_formations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playbook_plays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coaches manage playbook_formations" ON public.playbook_formations;
CREATE POLICY "Coaches manage playbook_formations"
  ON public.playbook_formations FOR ALL
  USING (public.is_coach_or_admin())
  WITH CHECK (public.is_coach_or_admin());

DROP POLICY IF EXISTS "Approved users read playbook_formations" ON public.playbook_formations;
CREATE POLICY "Approved users read playbook_formations"
  ON public.playbook_formations FOR SELECT
  USING (
    public.is_coach_or_admin()
    OR EXISTS (
      SELECT 1 FROM public.athlete_portal_users
      WHERE user_id = auth.uid() AND status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Coaches manage playbook_plays" ON public.playbook_plays;
CREATE POLICY "Coaches manage playbook_plays"
  ON public.playbook_plays FOR ALL
  USING (public.is_coach_or_admin())
  WITH CHECK (public.is_coach_or_admin());

DROP POLICY IF EXISTS "Approved users read published playbook_plays" ON public.playbook_plays;
CREATE POLICY "Approved users read published playbook_plays"
  ON public.playbook_plays FOR SELECT
  USING (
    public.is_coach_or_admin()
    OR (
      published = true
      AND EXISTS (
        SELECT 1 FROM public.athlete_portal_users
        WHERE user_id = auth.uid() AND status = 'approved'
      )
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.playbook_formations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.playbook_plays TO authenticated;

-- 3. STORAGE BUCKET PARA MATERIAIS DE ESTUDO E PLAYBOOKS
INSERT INTO storage.buckets (id, name, public)
VALUES ('team-media', 'team-media', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read team-media" ON storage.objects;
CREATE POLICY "Public read team-media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'team-media');

DROP POLICY IF EXISTS "Coaches upload team-media" ON storage.objects;
CREATE POLICY "Coaches upload team-media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'team-media' AND public.is_coach_or_admin());

DROP POLICY IF EXISTS "Coaches update team-media" ON storage.objects;
CREATE POLICY "Coaches update team-media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'team-media' AND public.is_coach_or_admin());

DROP POLICY IF EXISTS "Coaches delete team-media" ON storage.objects;
CREATE POLICY "Coaches delete team-media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'team-media' AND public.is_coach_or_admin());
