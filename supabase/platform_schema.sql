-- ============================================================================
-- FASE 1 - PLATAFORMA COMPLETA TREMEMBÉ BIG VALLEY
-- 1) Perfis Coach & Atleta + Vínculo com Elenco
-- 2) Inventário & Sistema de Empréstimos (estilo biblioteca)
-- 3) Assiduidade de Treinos (Sábado 80% / Semana 50% / Estudos 75% -> Campeonatos)
-- 4) Transparência da Atleta travada no Mês Atual + Geração Automática de Mensalidades
-- ============================================================================

-- 1. EVOLUÇÃO DE CADASTROS (ATLETAS & PORTAL)
ALTER TABLE public.finance_athletes
  ADD COLUMN IF NOT EXISTS position text DEFAULT '',
  ADD COLUMN IF NOT EXISTS jersey_number text DEFAULT '',
  ADD COLUMN IF NOT EXISTS email text DEFAULT '';

ALTER TABLE public.athlete_portal_users
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'athlete',
  ADD COLUMN IF NOT EXISTS athlete_id uuid REFERENCES public.finance_athletes(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'athlete_portal_users_role_check'
  ) THEN
    ALTER TABLE public.athlete_portal_users
      ADD CONSTRAINT athlete_portal_users_role_check CHECK (role IN ('athlete', 'coach'));
  END IF;
END $$;

-- Função auxiliar: Coach aprovado ou Admin
CREATE OR REPLACE FUNCTION public.is_coach_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_rifa_admin()
    OR EXISTS (
      SELECT 1
      FROM public.athlete_portal_users
      WHERE user_id = auth.uid()
        AND role = 'coach'
        AND status = 'approved'
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_coach_or_admin TO authenticated;

-- Políticas para Coach gerenciar elenco (finance_athletes)
DROP POLICY IF EXISTS "Coaches manage finance_athletes" ON public.finance_athletes;
CREATE POLICY "Coaches manage finance_athletes"
  ON public.finance_athletes FOR ALL
  USING (public.is_coach_or_admin())
  WITH CHECK (public.is_coach_or_admin());

-- Atualizar trigger de criação de conta (suporta Atleta e Coach pendente de aprovação)
CREATE OR REPLACE FUNCTION public.handle_new_athlete_portal_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req text := coalesce(NEW.raw_user_meta_data ->> 'portal_role', '');
  v_role text := CASE WHEN v_req = 'coach_portal' THEN 'coach' ELSE 'athlete' END;
BEGIN
  IF v_req IN ('athlete_portal', 'coach_portal') THEN
    INSERT INTO public.athlete_portal_users (user_id, full_name, email, whatsapp, status, role)
    VALUES (
      NEW.id,
      coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
      lower(NEW.email),
      coalesce(NEW.raw_user_meta_data ->> 'whatsapp', ''),
      'pending',
      v_role
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- Atualizar RPC de revisão pelo Admin (agora aceita perfil athlete/coach e vínculo athlete_id)
DROP FUNCTION IF EXISTS public.admin_review_athlete_portal(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_review_athlete_portal(
  p_portal_id uuid,
  p_status text,
  p_role text DEFAULT NULL,
  p_athlete_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.athlete_portal_users%ROWTYPE;
  v_auto_athlete_id uuid;
BEGIN
  IF NOT public.is_rifa_admin() THEN
    RAISE EXCEPTION 'Acesso negado. Apenas administradoras autorizadas.';
  END IF;

  IF p_status NOT IN ('approved', 'rejected', 'pending') THEN
    RAISE EXCEPTION 'Status inválido.';
  END IF;

  IF p_role IS NOT NULL AND p_role NOT IN ('athlete', 'coach') THEN
    RAISE EXCEPTION 'Perfil inválido.';
  END IF;

  SELECT * INTO v_row FROM public.athlete_portal_users WHERE id = p_portal_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cadastro não encontrado.';
  END IF;

  -- Tenta vincular automaticamente por nome/e-mail se for atleta e não informado
  v_auto_athlete_id := coalesce(p_athlete_id, v_row.athlete_id);
  IF v_auto_athlete_id IS NULL AND coalesce(p_role, v_row.role) = 'athlete' THEN
    SELECT id INTO v_auto_athlete_id
    FROM public.finance_athletes
    WHERE lower(trim(full_name)) = lower(trim(v_row.full_name))
       OR (nullif(trim(email), '') IS NOT NULL AND lower(trim(email)) = lower(trim(v_row.email)))
    LIMIT 1;
  END IF;

  UPDATE public.athlete_portal_users
  SET status = p_status,
      role = coalesce(p_role, role),
      athlete_id = CASE WHEN coalesce(p_role, role) = 'coach' THEN p_athlete_id ELSE v_auto_athlete_id END,
      reviewed_by = lower(auth.jwt() ->> 'email'),
      reviewed_at = now()
  WHERE id = p_portal_id
  RETURNING * INTO v_row;

  IF p_status = 'approved' THEN
    UPDATE auth.users
    SET email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = v_row.user_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'status', v_row.status,
    'role', v_row.role,
    'athlete_id', v_row.athlete_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_review_athlete_portal TO authenticated;

-- Atualizar get_my_portal_status para retornar role, is_coach e athlete_id
CREATE OR REPLACE FUNCTION public.get_my_portal_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.athlete_portal_users%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('authenticated', false);
  END IF;

  IF public.is_rifa_admin() THEN
    RETURN jsonb_build_object(
      'authenticated', true,
      'is_admin', true,
      'is_coach', true,
      'role', 'admin',
      'status', 'approved',
      'full_name', 'Diretoria Tremembé Big Valley',
      'email', lower(auth.jwt() ->> 'email'),
      'athlete_id', NULL
    );
  END IF;

  SELECT * INTO v_row
  FROM public.athlete_portal_users
  WHERE user_id = auth.uid();

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'authenticated', true,
      'is_admin', false,
      'is_coach', false,
      'role', CASE WHEN coalesce(auth.jwt() -> 'user_metadata' ->> 'portal_role', '') = 'coach_portal' THEN 'coach' ELSE 'athlete' END,
      'status', 'pending',
      'full_name', coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', ''),
      'email', lower(auth.jwt() ->> 'email'),
      'athlete_id', NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'is_admin', false,
    'is_coach', (v_row.role = 'coach' AND v_row.status = 'approved'),
    'role', v_row.role,
    'status', v_row.status,
    'full_name', v_row.full_name,
    'email', v_row.email,
    'whatsapp', v_row.whatsapp,
    'athlete_id', v_row.athlete_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_portal_status TO authenticated;

-- 2. CADASTRO DE ATLETA COM GERAÇÃO AUTOMÁTICA DE MENSALIDADE R$ 50,00 TODO MÊS (DIA 10)
CREATE OR REPLACE FUNCTION public.coach_create_athlete_with_fees(
  p_full_name text,
  p_whatsapp text DEFAULT '',
  p_position text DEFAULT '',
  p_jersey_number text DEFAULT '',
  p_email text DEFAULT '',
  p_monthly_fee numeric DEFAULT 50.00,
  p_due_day integer DEFAULT 10,
  p_months_count integer DEFAULT 12,
  p_start_month text DEFAULT NULL -- 'YYYY-MM' (padrão mês atual)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_athlete public.finance_athletes%ROWTYPE;
  v_start_ym text;
  v_start_date date;
  v_group_id uuid := gen_random_uuid();
  v_i integer;
  v_due_date date;
  v_ym text;
  v_clean_day integer := greatest(1, least(28, coalesce(p_due_day, 10)));
  v_fee numeric(10, 2) := greatest(1.00, coalesce(p_monthly_fee, 50.00));
  v_total_months integer := greatest(1, least(24, coalesce(p_months_count, 12)));
  v_actor text := coalesce(lower(auth.jwt() ->> 'email'), 'coach');
BEGIN
  IF NOT public.is_coach_or_admin() THEN
    RAISE EXCEPTION 'Acesso negado. Apenas Coach ou Diretoria.';
  END IF;

  IF length(trim(coalesce(p_full_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Informe o nome completo da atleta.';
  END IF;

  INSERT INTO public.finance_athletes (
    full_name, whatsapp, position, jersey_number, email, monthly_fee, due_day, active
  )
  VALUES (
    trim(p_full_name),
    regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'),
    trim(coalesce(p_position, '')),
    trim(coalesce(p_jersey_number, '')),
    lower(trim(coalesce(p_email, ''))),
    v_fee,
    v_clean_day,
    true
  )
  RETURNING * INTO v_athlete;

  -- Vincula automaticamente se a atleta já tiver conta no portal com mesmo nome/e-mail
  UPDATE public.athlete_portal_users
  SET athlete_id = v_athlete.id
  WHERE athlete_id IS NULL
    AND role = 'athlete'
    AND (
      lower(trim(full_name)) = lower(trim(v_athlete.full_name))
      OR (v_athlete.email <> '' AND lower(trim(email)) = v_athlete.email)
    );

  -- Gera mensalidades mensais automáticas no Financeiro (dia 10 de cada mês)
  v_start_ym := coalesce(nullif(trim(p_start_month), ''), to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM'));
  v_start_date := to_date(v_start_ym || '-01', 'YYYY-MM-DD');

  FOR v_i IN 1..v_total_months LOOP
    v_due_date := (v_start_date + ((v_i - 1) || ' months')::interval)::date + (v_clean_day - 1);
    v_ym := to_char(v_due_date, 'YYYY-MM');

    INSERT INTO public.finance_transactions (
      type,
      category,
      description,
      amount,
      transaction_date,
      reference_month,
      status,
      athlete_id,
      is_athlete_fee,
      installment_group_id,
      installment_number,
      installment_total,
      notes,
      created_by
    )
    VALUES (
      'income',
      'Mensalidade Atleta',
      v_athlete.full_name || ' (Parcela ' || v_i || '/' || v_total_months || ')',
      v_fee,
      v_due_date,
      v_ym,
      'pending',
      v_athlete.id,
      true,
      v_group_id,
      v_i,
      v_total_months,
      'Gerada automaticamente no cadastro da atleta',
      v_actor
    );
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'athlete', to_jsonb(v_athlete),
    'generated_fees', v_total_months
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.coach_create_athlete_with_fees TO authenticated;

-- 3. TRANSPARÊNCIA TRAVADA NO MÊS ATUAL PARA O PORTAL DA ATLETA (+ ORDEM CRESCENTE)
CREATE OR REPLACE FUNCTION public.get_transparency_report(
  p_month text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_allowed boolean := false;
  v_current_ym text := to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM');
  v_effective_month text;
  v_total_income_all numeric(12, 2) := 0;
  v_total_expense_all numeric(12, 2) := 0;
  v_cash_balance numeric(12, 2) := 0;
  v_period_income numeric(12, 2) := 0;
  v_period_expense numeric(12, 2) := 0;
  v_pending_expenses numeric(12, 2) := 0;
  v_items jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Faça login para acessar o Portal da Atleta.';
  END IF;

  IF public.is_rifa_admin() THEN
    v_is_allowed := true;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.athlete_portal_users
      WHERE user_id = auth.uid() AND status = 'approved'
    ) INTO v_is_allowed;
  END IF;

  IF NOT v_is_allowed THEN
    RAISE EXCEPTION 'Seu acesso ainda está aguardando aprovação da Diretoria.';
  END IF;

  -- Portal da Transparência sempre exibe exclusivamente o mês vigente
  v_effective_month := v_current_ym;

  -- Saldo real acumulado em caixa (Entradas pagas - Saídas pagas)
  SELECT
    coalesce(SUM(CASE WHEN type = 'income' AND status = 'paid' THEN amount ELSE 0 END), 0),
    coalesce(SUM(CASE WHEN type = 'expense' AND status = 'paid' THEN amount ELSE 0 END), 0)
  INTO v_total_income_all, v_total_expense_all
  FROM public.finance_transactions;

  v_cash_balance := v_total_income_all - v_total_expense_all;

  -- Totais somente do mês atual
  SELECT
    coalesce(SUM(CASE WHEN type = 'income' AND status = 'paid' THEN amount ELSE 0 END), 0),
    coalesce(SUM(CASE WHEN type = 'expense' AND status = 'paid' THEN amount ELSE 0 END), 0),
    coalesce(SUM(CASE WHEN type = 'expense' AND status = 'pending' THEN amount ELSE 0 END), 0)
  INTO v_period_income, v_period_expense, v_pending_expenses
  FROM public.finance_transactions
  WHERE coalesce(nullif(reference_month, ''), to_char(transaction_date, 'YYYY-MM')) = v_effective_month;

  -- Lançamentos do mês atual ordenados da data menor para a maior (mensalidades 100% anonimizadas)
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'type', t.type,
        'category', CASE WHEN t.type = 'income' AND (t.is_athlete_fee OR t.athlete_id IS NOT NULL OR lower(t.category) LIKE '%mensalidade%')
                         THEN 'Mensalidade Atleta'
                         ELSE t.category END,
        'description', CASE WHEN t.type = 'income' AND (t.is_athlete_fee OR t.athlete_id IS NOT NULL OR lower(t.category) LIKE '%mensalidade%')
                            THEN 'Mensalidade Atleta'
                            ELSE t.description END,
        'amount', t.amount,
        'transaction_date', t.transaction_date,
        'reference_month', coalesce(nullif(t.reference_month, ''), to_char(t.transaction_date, 'YYYY-MM')),
        'status', t.status,
        'installment_number', t.installment_number,
        'installment_total', t.installment_total
      )
      ORDER BY t.transaction_date ASC, t.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.finance_transactions t
  WHERE coalesce(nullif(t.reference_month, ''), to_char(t.transaction_date, 'YYYY-MM')) = v_effective_month;

  RETURN jsonb_build_object(
    'current_month', v_effective_month,
    'cash_balance', v_cash_balance,
    'total_income_all', v_total_income_all,
    'total_expense_all', v_total_expense_all,
    'pending_expenses', v_pending_expenses,
    'period_income', v_period_income,
    'period_expense', v_period_expense,
    'period_balance', (v_period_income - v_period_expense),
    'months', jsonb_build_array(v_effective_month),
    'transactions', v_items
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_transparency_report TO authenticated;

-- 4. INVENTÁRIO & SISTEMA DE EMPRÉSTIMOS (ESTILO BIBLIOTECA - ADMIN)
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  category text DEFAULT 'Equipamento',
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  condition text NOT NULL DEFAULT 'novo' CHECK (condition IN ('novo', 'bom', 'avariado')),
  is_championship_item boolean NOT NULL DEFAULT false,
  can_lend boolean NOT NULL DEFAULT true,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  borrower_name text NOT NULL,
  borrower_whatsapp text DEFAULT '',
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  loan_date date NOT NULL DEFAULT current_date,
  due_date date,
  returned_at timestamptz,
  status text NOT NULL DEFAULT 'loaned' CHECK (status IN ('loaned', 'returned')),
  return_condition text DEFAULT '',
  notes text DEFAULT '',
  created_by text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inv_loans_item_status ON public.inventory_loans(item_id, status);

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_loans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage inventory_items" ON public.inventory_items;
CREATE POLICY "Admins manage inventory_items"
  ON public.inventory_items FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

DROP POLICY IF EXISTS "Admins manage inventory_loans" ON public.inventory_loans;
CREATE POLICY "Admins manage inventory_loans"
  ON public.inventory_loans FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_loans TO authenticated;

-- 5. ASSIDUIDADE DE TREINOS (SÁBADO 80% / SEMANA 50% / ESTUDOS 75%)
CREATE TABLE IF NOT EXISTS public.training_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_date date NOT NULL,
  session_type text NOT NULL CHECK (session_type IN ('saturday', 'weekday', 'study')),
  title text DEFAULT '',
  notes text DEFAULT '',
  created_by text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.training_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.training_sessions(id) ON DELETE CASCADE,
  athlete_id uuid NOT NULL REFERENCES public.finance_athletes(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'justified')),
  notes text DEFAULT '',
  marked_by text DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, athlete_id)
);

CREATE INDEX IF NOT EXISTS idx_training_sessions_date ON public.training_sessions(session_date DESC);
CREATE INDEX IF NOT EXISTS idx_training_att_athlete ON public.training_attendance(athlete_id);
CREATE INDEX IF NOT EXISTS idx_training_att_session ON public.training_attendance(session_id);

ALTER TABLE public.training_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coaches manage training_sessions" ON public.training_sessions;
CREATE POLICY "Coaches manage training_sessions"
  ON public.training_sessions FOR ALL
  USING (public.is_coach_or_admin())
  WITH CHECK (public.is_coach_or_admin());

DROP POLICY IF EXISTS "Approved users read training_sessions" ON public.training_sessions;
CREATE POLICY "Approved users read training_sessions"
  ON public.training_sessions FOR SELECT
  USING (
    public.is_coach_or_admin()
    OR EXISTS (
      SELECT 1 FROM public.athlete_portal_users
      WHERE user_id = auth.uid() AND status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Coaches manage training_attendance" ON public.training_attendance;
CREATE POLICY "Coaches manage training_attendance"
  ON public.training_attendance FOR ALL
  USING (public.is_coach_or_admin())
  WITH CHECK (public.is_coach_or_admin());

DROP POLICY IF EXISTS "Athletes read own training_attendance" ON public.training_attendance;
CREATE POLICY "Athletes read own training_attendance"
  ON public.training_attendance FOR SELECT
  USING (
    public.is_coach_or_admin()
    OR EXISTS (
      SELECT 1 FROM public.athlete_portal_users p
      WHERE p.user_id = auth.uid()
        AND p.status = 'approved'
        AND p.athlete_id = training_attendance.athlete_id
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_attendance TO authenticated;

-- 6. RPC: DASHBOARD INDIVIDUAL DE ASSIDUIDADE DA ATLETA (METAS 80% / 50% / 75%)
CREATE OR REPLACE FUNCTION public.get_my_attendance_dashboard(
  p_athlete_id uuid DEFAULT NULL -- permite admin/coach visualizar uma atleta específica
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_portal public.athlete_portal_users%ROWTYPE;
  v_target_athlete_id uuid;
  v_athlete_name text := '';
  v_sat_total integer := 0; v_sat_present integer := 0; v_sat_pct numeric := 100;
  v_wk_total integer := 0;  v_wk_present integer := 0;  v_wk_pct numeric := 100;
  v_st_total integer := 0;  v_st_present integer := 0;  v_st_pct numeric := 100;
  v_sat_ok boolean := true;
  v_wk_ok boolean := true;
  v_st_ok boolean := true;
  v_sessions jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Faça login para consultar sua assiduidade.';
  END IF;

  IF p_athlete_id IS NOT NULL AND public.is_coach_or_admin() THEN
    v_target_athlete_id := p_athlete_id;
  ELSE
    SELECT * INTO v_portal FROM public.athlete_portal_users WHERE user_id = auth.uid();
    IF NOT FOUND AND NOT public.is_rifa_admin() THEN
      RAISE EXCEPTION 'Acesso aguardando aprovação.';
    END IF;
    v_target_athlete_id := v_portal.athlete_id;
    -- Fallback automático por nome caso ainda não vinculado manualmente
    IF v_target_athlete_id IS NULL AND v_portal.id IS NOT NULL THEN
      SELECT id INTO v_target_athlete_id
      FROM public.finance_athletes
      WHERE lower(trim(full_name)) = lower(trim(v_portal.full_name))
      LIMIT 1;
    END IF;
  END IF;

  IF v_target_athlete_id IS NULL THEN
    RETURN jsonb_build_object(
      'linked', false,
      'eligible', false,
      'athlete_name', coalesce(v_portal.full_name, 'Diretoria'),
      'saturday', jsonb_build_object('present', 0, 'total', 0, 'pct', 0, 'min', 80, 'ok', true),
      'weekday', jsonb_build_object('present', 0, 'total', 0, 'pct', 0, 'min', 50, 'ok', true),
      'study', jsonb_build_object('present', 0, 'total', 0, 'pct', 0, 'min', 75, 'ok', true),
      'sessions', '[]'::jsonb
    );
  END IF;

  SELECT full_name INTO v_athlete_name FROM public.finance_athletes WHERE id = v_target_athlete_id;

  -- Contabiliza apenas sessões em que a atleta tem registro (ou todas as sessões a partir do cadastro dela)
  SELECT
    COUNT(*) FILTER (WHERE s.session_type = 'saturday'),
    COUNT(*) FILTER (WHERE s.session_type = 'saturday' AND a.status = 'present'),
    COUNT(*) FILTER (WHERE s.session_type = 'weekday'),
    COUNT(*) FILTER (WHERE s.session_type = 'weekday' AND a.status = 'present'),
    COUNT(*) FILTER (WHERE s.session_type = 'study'),
    COUNT(*) FILTER (WHERE s.session_type = 'study' AND a.status = 'present')
  INTO v_sat_total, v_sat_present, v_wk_total, v_wk_present, v_st_total, v_st_present
  FROM public.training_attendance a
  JOIN public.training_sessions s ON s.id = a.session_id
  WHERE a.athlete_id = v_target_athlete_id;

  v_sat_pct := CASE WHEN v_sat_total > 0 THEN round((v_sat_present::numeric / v_sat_total) * 100, 1) ELSE 100 END;
  v_wk_pct  := CASE WHEN v_wk_total  > 0 THEN round((v_wk_present::numeric  / v_wk_total)  * 100, 1) ELSE 100 END;
  v_st_pct  := CASE WHEN v_st_total  > 0 THEN round((v_st_present::numeric  / v_st_total)  * 100, 1) ELSE 100 END;

  v_sat_ok := (v_sat_total = 0 OR v_sat_pct >= 80);
  v_wk_ok  := (v_wk_total  = 0 OR v_wk_pct  >= 50);
  v_st_ok  := (v_st_total  = 0 OR v_st_pct  >= 75);

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'session_id', s.id,
        'session_date', s.session_date,
        'session_type', s.session_type,
        'title', s.title,
        'status', coalesce(a.status, 'unmarked'),
        'notes', coalesce(a.notes, '')
      )
      ORDER BY s.session_date DESC, s.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_sessions
  FROM public.training_sessions s
  LEFT JOIN public.training_attendance a
    ON a.session_id = s.id AND a.athlete_id = v_target_athlete_id;

  RETURN jsonb_build_object(
    'linked', true,
    'athlete_id', v_target_athlete_id,
    'athlete_name', v_athlete_name,
    'eligible', (v_sat_ok AND v_wk_ok AND v_st_ok),
    'has_records', ((v_sat_total + v_wk_total + v_st_total) > 0),
    'saturday', jsonb_build_object('present', v_sat_present, 'total', v_sat_total, 'pct', v_sat_pct, 'min', 80, 'ok', v_sat_ok),
    'weekday',  jsonb_build_object('present', v_wk_present,  'total', v_wk_total,  'pct', v_wk_pct,  'min', 50, 'ok', v_wk_ok),
    'study',    jsonb_build_object('present', v_st_present,  'total', v_st_total,  'pct', v_st_pct,  'min', 75, 'ok', v_st_ok),
    'sessions', v_sessions
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_attendance_dashboard TO authenticated;
