-- ============================================================================
-- MÓDULO FINANCEIRO, PRESTAÇÃO DE CONTAS & PORTAL DA TRANSPARÊNCIA
-- TREMEMBÉ BIG VALLEY
-- Execute este script no SQL Editor do projeto Supabase (big-valley-rifas).
-- ============================================================================

-- 1. Cadastro de Atletas (para controle de mensalidades até o dia 10)
CREATE TABLE IF NOT EXISTS public.finance_athletes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  whatsapp text DEFAULT '',
  due_day integer NOT NULL DEFAULT 10 CHECK (due_day >= 1 AND due_day <= 28),
  monthly_fee numeric(10, 2) NOT NULL DEFAULT 50.00 CHECK (monthly_fee > 0),
  active boolean NOT NULL DEFAULT true,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Lançamentos Financeiros (Mensalidades, Entradas Extras, Saídas e Parcelas)
CREATE TABLE IF NOT EXISTS public.finance_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  category text NOT NULL,
  description text NOT NULL,
  amount numeric(10, 2) NOT NULL CHECK (amount > 0),
  transaction_date date NOT NULL DEFAULT current_date,
  reference_month text,            -- formato 'YYYY-MM' (usado em mensalidades e filtros)
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending')),
  athlete_id uuid REFERENCES public.finance_athletes(id) ON DELETE SET NULL,
  is_athlete_fee boolean NOT NULL DEFAULT false,
  installment_group_id uuid,       -- agrupa parcelas de uma mesma conta
  installment_number integer,      -- ex.: 1
  installment_total integer,       -- ex.: 3
  notes text DEFAULT '',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_tx_date ON public.finance_transactions(transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_fin_tx_type_status ON public.finance_transactions(type, status);
CREATE INDEX IF NOT EXISTS idx_fin_tx_ref_month ON public.finance_transactions(reference_month);
CREATE INDEX IF NOT EXISTS idx_fin_tx_athlete_month ON public.finance_transactions(athlete_id, reference_month);

-- 3. Contas das Atletas para o Portal da Transparência (aprovadas pelo Admin)
CREATE TABLE IF NOT EXISTS public.athlete_portal_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL,
  whatsapp text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_athlete_portal_status ON public.athlete_portal_users(status);

-- 4. Row-Level Security (RLS) rigoroso
ALTER TABLE public.finance_athletes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.athlete_portal_users ENABLE ROW LEVEL SECURITY;

-- Somente admins acessam tabelas financeiras diretamente (garante 100% privacidade!)
DROP POLICY IF EXISTS "Admins manage finance_athletes" ON public.finance_athletes;
CREATE POLICY "Admins manage finance_athletes"
  ON public.finance_athletes FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

DROP POLICY IF EXISTS "Admins manage finance_transactions" ON public.finance_transactions;
CREATE POLICY "Admins manage finance_transactions"
  ON public.finance_transactions FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

-- Portal users: atleta vê apenas a própria linha; admin gerencia todas
DROP POLICY IF EXISTS "Users read own portal profile" ON public.athlete_portal_users;
CREATE POLICY "Users read own portal profile"
  ON public.athlete_portal_users FOR SELECT
  USING (auth.uid() = user_id OR public.is_rifa_admin());

DROP POLICY IF EXISTS "Users insert own pending portal profile" ON public.athlete_portal_users;
CREATE POLICY "Users insert own pending portal profile"
  ON public.athlete_portal_users FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS "Admins manage athlete_portal_users" ON public.athlete_portal_users;
CREATE POLICY "Admins manage athlete_portal_users"
  ON public.athlete_portal_users FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

-- Permissões de tabela (RLS continua restringindo todas as linhas!)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_athletes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.athlete_portal_users TO authenticated;

-- 5. Trigger automática: quando uma atleta cria conta no Portal da Transparência,
-- registra automaticamente em athlete_portal_users com status 'pending'
CREATE OR REPLACE FUNCTION public.handle_new_athlete_portal_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(NEW.raw_user_meta_data ->> 'portal_role', '') = 'athlete_portal' THEN
    INSERT INTO public.athlete_portal_users (user_id, full_name, email, whatsapp, status)
    VALUES (
      NEW.id,
      coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
      lower(NEW.email),
      coalesce(NEW.raw_user_meta_data ->> 'whatsapp', ''),
      'pending'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_athlete_portal ON auth.users;
CREATE TRIGGER on_auth_user_created_athlete_portal
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_athlete_portal_user();

-- 6. RPC Admin: Aprovar ou Recusar conta da atleta (também confirma o e-mail no Auth!)
CREATE OR REPLACE FUNCTION public.admin_review_athlete_portal(
  p_portal_id uuid,
  p_status text -- 'approved' | 'rejected' | 'pending'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.athlete_portal_users%ROWTYPE;
BEGIN
  IF NOT public.is_rifa_admin() THEN
    RAISE EXCEPTION 'Acesso negado. Apenas administradoras autorizadas.';
  END IF;

  IF p_status NOT IN ('approved', 'rejected', 'pending') THEN
    RAISE EXCEPTION 'Status inválido.';
  END IF;

  UPDATE public.athlete_portal_users
  SET status = p_status,
      reviewed_by = lower(auth.jwt() ->> 'email'),
      reviewed_at = now()
  WHERE id = p_portal_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cadastro de atleta não encontrado.';
  END IF;

  -- Ao aprovar, garante que o usuário no Auth esteja confirmado para entrar direto
  IF p_status = 'approved' THEN
    UPDATE auth.users
    SET email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = v_row.user_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status);
END;
$$;

-- 7. RPC Segura: Portal da Transparência (ANONIMIZA nomes de atletas no servidor!)
CREATE OR REPLACE FUNCTION public.get_transparency_report(
  p_month text DEFAULT NULL -- formato 'YYYY-MM' ou NULL para geral
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_allowed boolean := false;
  v_total_income_all numeric(12, 2) := 0;
  v_total_expense_all numeric(12, 2) := 0;
  v_cash_balance numeric(12, 2) := 0;
  v_period_income numeric(12, 2) := 0;
  v_period_expense numeric(12, 2) := 0;
  v_pending_expenses numeric(12, 2) := 0;
  v_items jsonb := '[]'::jsonb;
  v_months jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Faça login para acessar o Portal da Transparência.';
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

  -- Saldo real acumulado em caixa (Entradas pagas - Saídas pagas)
  SELECT
    coalesce(SUM(CASE WHEN type = 'income' AND status = 'paid' THEN amount ELSE 0 END), 0),
    coalesce(SUM(CASE WHEN type = 'expense' AND status = 'paid' THEN amount ELSE 0 END), 0),
    coalesce(SUM(CASE WHEN type = 'expense' AND status = 'pending' THEN amount ELSE 0 END), 0)
  INTO v_total_income_all, v_total_expense_all, v_pending_expenses
  FROM public.finance_transactions;

  v_cash_balance := v_total_income_all - v_total_expense_all;

  -- Totais do período selecionado (ou geral se p_month IS NULL)
  SELECT
    coalesce(SUM(CASE WHEN type = 'income' AND status = 'paid' THEN amount ELSE 0 END), 0),
    coalesce(SUM(CASE WHEN type = 'expense' AND status = 'paid' THEN amount ELSE 0 END), 0)
  INTO v_period_income, v_period_expense
  FROM public.finance_transactions
  WHERE (
    p_month IS NULL
    OR p_month = ''
    OR to_char(transaction_date, 'YYYY-MM') = p_month
    OR reference_month = p_month
  );

  -- Lista de meses disponíveis para filtro
  SELECT coalesce(jsonb_agg(m ORDER BY m DESC), '[]'::jsonb)
  INTO v_months
  FROM (
    SELECT DISTINCT coalesce(nullif(reference_month, ''), to_char(transaction_date, 'YYYY-MM')) AS m
    FROM public.finance_transactions
  ) sub;

  -- Lançamentos (MENSALIDADES DE ATLETAS 100% ANONIMIZADAS NO SERVIDOR!)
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
      ORDER BY t.transaction_date DESC, t.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.finance_transactions t
  WHERE (
    p_month IS NULL
    OR p_month = ''
    OR to_char(t.transaction_date, 'YYYY-MM') = p_month
    OR t.reference_month = p_month
  );

  RETURN jsonb_build_object(
    'cash_balance', v_cash_balance,
    'total_income_all', v_total_income_all,
    'total_expense_all', v_total_expense_all,
    'pending_expenses', v_pending_expenses,
    'period_income', v_period_income,
    'period_expense', v_period_expense,
    'period_balance', (v_period_income - v_period_expense),
    'months', v_months,
    'transactions', v_items
  );
END;
$$;

-- 8. RPC para verificar status do perfil da atleta logada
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
      'status', 'approved',
      'full_name', 'Diretoria Tremembé Big Valley',
      'email', lower(auth.jwt() ->> 'email')
    );
  END IF;

  SELECT * INTO v_row
  FROM public.athlete_portal_users
  WHERE user_id = auth.uid();

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'authenticated', true,
      'is_admin', false,
      'status', 'pending',
      'full_name', coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', ''),
      'email', lower(auth.jwt() ->> 'email')
    );
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'is_admin', false,
    'status', v_row.status,
    'full_name', v_row.full_name,
    'email', v_row.email,
    'whatsapp', v_row.whatsapp
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_review_athlete_portal TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_transparency_report TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_portal_status TO authenticated;
