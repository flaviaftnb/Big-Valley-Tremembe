-- ============================================================================
-- SISTEMA DE RIFAS - TREMEMBÉ BIG VALLEY
-- Execute este script completo no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Função de verificação dos administradores autorizados
CREATE OR REPLACE FUNCTION public.is_rifa_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT auth.role() = 'authenticated'
     AND lower(coalesce(auth.jwt() ->> 'email', '')) IN (
       'flavia.ftnb@gmail.com',
       'tremembebigvalley@gmail.com'
     );
$$;

-- 1.1 Função de validação matemática oficial de CPF (dígitos verificadores)
CREATE OR REPLACE FUNCTION public.is_valid_cpf(p_cpf text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  d text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  i integer;
  s integer;
  r integer;
BEGIN
  IF length(d) <> 11 OR d ~ '^(\d)\1{10}$' THEN
    RETURN false;
  END IF;

  s := 0;
  FOR i IN 1..9 LOOP
    s := s + substr(d, i, 1)::integer * (11 - i);
  END LOOP;
  r := 11 - (s % 11);
  IF r >= 10 THEN r := 0; END IF;
  IF r <> substr(d, 10, 1)::integer THEN
    RETURN false;
  END IF;

  s := 0;
  FOR i IN 1..10 LOOP
    s := s + substr(d, i, 1)::integer * (12 - i);
  END LOOP;
  r := 11 - (s % 11);
  IF r >= 10 THEN r := 0; END IF;
  RETURN r = substr(d, 11, 1)::integer;
END;
$$;

-- 2. Tabela de Rifas (suporta várias rifas simultâneas ou históricas)
CREATE TABLE IF NOT EXISTS public.raffles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  subtitle text DEFAULT '',
  title text NOT NULL,
  description text DEFAULT '',
  banner_url text,
  prize text NOT NULL DEFAULT '',
  prizes jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_numbers integer NOT NULL DEFAULT 100 CHECK (total_numbers >= 10 AND total_numbers <= 1000),
  price_per_number numeric(10, 2) NOT NULL DEFAULT 10.00 CHECK (price_per_number > 0),
  pix_key text NOT NULL DEFAULT '(12) 99175-7869',
  pix_holder text NOT NULL DEFAULT 'Tremembé Big Valley',
  draw_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'draft')),
  winner_number integer,
  winner_name text,
  drawn_numbers jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.raffles
  ADD COLUMN IF NOT EXISTS subtitle text DEFAULT '',
  ADD COLUMN IF NOT EXISTS banner_url text,
  ADD COLUMN IF NOT EXISTS prizes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS drawn_numbers jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 3. Tabela de Pedidos / Compradores
CREATE TABLE IF NOT EXISTS public.raffle_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raffle_id uuid NOT NULL REFERENCES public.raffles(id) ON DELETE CASCADE,
  buyer_name text NOT NULL,
  buyer_whatsapp text NOT NULL,
  buyer_cpf text NOT NULL,          -- apenas 11 dígitos numéricos
  buyer_birth_date date NOT NULL,
  seller_name text DEFAULT '',      -- atleta / vendedor que indicou
  numbers integer[] NOT NULL,       -- histórico dos números escolhidos neste pedido
  total_amount numeric(10, 2) NOT NULL,
  receipt_path text,                -- caminho no Storage (bucket: receipts)
  receipt_url text,                 -- URL direta do comprovante
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  rejection_reason text,
  is_manual boolean NOT NULL DEFAULT false,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.raffle_orders
  ADD COLUMN IF NOT EXISTS seller_name text DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_raffle_orders_raffle ON public.raffle_orders(raffle_id);
CREATE INDEX IF NOT EXISTS idx_raffle_orders_customer ON public.raffle_orders(buyer_cpf, buyer_birth_date);
CREATE INDEX IF NOT EXISTS idx_raffle_orders_status ON public.raffle_orders(status);

-- 4. Tabela de Números Ativos/Reservados (garante unicidade atômica por rifa!)
CREATE TABLE IF NOT EXISTS public.raffle_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raffle_id uuid NOT NULL REFERENCES public.raffles(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.raffle_orders(id) ON DELETE CASCADE,
  number integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (raffle_id, number)
);

CREATE INDEX IF NOT EXISTS idx_raffle_numbers_raffle ON public.raffle_numbers(raffle_id);
CREATE INDEX IF NOT EXISTS idx_raffle_numbers_order ON public.raffle_numbers(order_id);

-- 5. Habilitar Row-Level Security (RLS)
ALTER TABLE public.raffles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raffle_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raffle_numbers ENABLE ROW LEVEL SECURITY;

-- Políticas: raffles
DROP POLICY IF EXISTS "Public can view active raffles" ON public.raffles;
CREATE POLICY "Public can view active raffles"
  ON public.raffles FOR SELECT
  USING (status IN ('active', 'closed') OR public.is_rifa_admin());

DROP POLICY IF EXISTS "Admins manage raffles" ON public.raffles;
CREATE POLICY "Admins manage raffles"
  ON public.raffles FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

-- Políticas: raffle_orders (NUNCA expõe CPF/WhatsApp publicamente; só admins leem direto)
DROP POLICY IF EXISTS "Admins manage orders" ON public.raffle_orders;
CREATE POLICY "Admins manage orders"
  ON public.raffle_orders FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

-- Políticas: raffle_numbers (público vê apenas quais números estão ocupados/pagos)
DROP POLICY IF EXISTS "Public can view occupied numbers" ON public.raffle_numbers;
CREATE POLICY "Public can view occupied numbers"
  ON public.raffle_numbers FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage numbers" ON public.raffle_numbers;
CREATE POLICY "Admins manage numbers"
  ON public.raffle_numbers FOR ALL
  USING (public.is_rifa_admin())
  WITH CHECK (public.is_rifa_admin());

-- 6. RPC Atômica: Cliente reserva/compra números (evita venda duplicada simultânea!)
DROP FUNCTION IF EXISTS public.create_raffle_order(uuid, text, text, text, date, integer[], text, text, boolean, text);
CREATE OR REPLACE FUNCTION public.create_raffle_order(
  p_raffle_id uuid,
  p_buyer_name text,
  p_buyer_whatsapp text,
  p_buyer_cpf text,
  p_buyer_birth_date date,
  p_numbers integer[],
  p_receipt_path text DEFAULT NULL,
  p_receipt_url text DEFAULT NULL,
  p_is_manual boolean DEFAULT false,
  p_initial_status text DEFAULT 'pending',
  p_seller_name text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raffle public.raffles%ROWTYPE;
  v_clean_cpf text;
  v_clean_wa text;
  v_sorted_nums integer[];
  v_conflict integer;
  v_num integer;
  v_order_id uuid;
  v_status text;
  v_total numeric(10, 2);
BEGIN
  -- Busca rifa
  SELECT * INTO v_raffle FROM public.raffles WHERE id = p_raffle_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rifa não encontrada.';
  END IF;

  -- Apenas admin pode criar venda manual ou já marcada como paga
  IF p_is_manual OR p_initial_status = 'paid' THEN
    IF NOT public.is_rifa_admin() THEN
      RAISE EXCEPTION 'Acesso negado para cadastro manual.';
    END IF;
    v_status := CASE WHEN p_initial_status IN ('pending', 'paid') THEN p_initial_status ELSE 'paid' END;
  ELSE
    IF v_raffle.status <> 'active' THEN
      RAISE EXCEPTION 'Esta rifa não está aberta para compras no momento.';
    END IF;
    v_status := 'pending';
  END IF;

  -- Higieniza CPF e WhatsApp
  v_clean_cpf := regexp_replace(coalesce(p_buyer_cpf, ''), '\D', '', 'g');
  v_clean_wa := regexp_replace(coalesce(p_buyer_whatsapp, ''), '\D', '', 'g');

  IF length(trim(coalesce(p_buyer_name, ''))) < 3 THEN
    RAISE EXCEPTION 'Informe o nome completo do comprador.';
  END IF;

  IF length(v_clean_wa) < 10 THEN
    RAISE EXCEPTION 'Informe um WhatsApp válido com DDD.';
  END IF;

  IF NOT public.is_valid_cpf(v_clean_cpf) THEN
    RAISE EXCEPTION 'CPF inválido. Verifique os dígitos informados.';
  END IF;

  IF p_buyer_birth_date IS NULL THEN
    RAISE EXCEPTION 'Informe a data de nascimento.';
  END IF;

  -- Remove duplicados e ordena números
  SELECT array_agg(DISTINCT n ORDER BY n) INTO v_sorted_nums
  FROM unnest(p_numbers) AS n;

  IF v_sorted_nums IS NULL OR array_length(v_sorted_nums, 1) IS NULL THEN
    RAISE EXCEPTION 'Selecione ao menos um número.';
  END IF;

  -- Valida faixa de números da rifa
  FOREACH v_num IN ARRAY v_sorted_nums LOOP
    IF v_num < 1 OR v_num > v_raffle.total_numbers THEN
      RAISE EXCEPTION 'Número % fora do intervalo permitido (1 a %).', v_num, v_raffle.total_numbers;
    END IF;
  END LOOP;

  -- Verifica se algum número já está reservado/pago
  SELECT rn.number INTO v_conflict
  FROM public.raffle_numbers rn
  WHERE rn.raffle_id = p_raffle_id
    AND rn.number = ANY(v_sorted_nums)
  LIMIT 1;

  IF v_conflict IS NOT NULL THEN
    RAISE EXCEPTION 'O número % acabou de ser escolhido por outra pessoa. Escolha outro número disponível.', lpad(v_conflict::text, 2, '0');
  END IF;

  v_total := array_length(v_sorted_nums, 1) * v_raffle.price_per_number;

  -- Cria o pedido
  INSERT INTO public.raffle_orders (
    raffle_id, buyer_name, buyer_whatsapp, buyer_cpf, buyer_birth_date,
    seller_name, numbers, total_amount, receipt_path, receipt_url, status, is_manual,
    reviewed_by, reviewed_at
  ) VALUES (
    p_raffle_id, trim(p_buyer_name), v_clean_wa, v_clean_cpf, p_buyer_birth_date,
    trim(coalesce(p_seller_name, '')), v_sorted_nums, v_total, p_receipt_path, p_receipt_url, v_status, p_is_manual,
    CASE WHEN v_status = 'paid' THEN lower(auth.jwt() ->> 'email') ELSE NULL END,
    CASE WHEN v_status = 'paid' THEN now() ELSE NULL END
  )
  RETURNING id INTO v_order_id;

  -- Bloqueia os números na tabela única
  INSERT INTO public.raffle_numbers (raffle_id, order_id, number, status)
  SELECT p_raffle_id, v_order_id, n, v_status
  FROM unnest(v_sorted_nums) AS n;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'numbers', v_sorted_nums,
    'total_amount', v_total,
    'status', v_status
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Um dos números selecionados acabou de ser reservado por outra pessoa. Atualize a cartela e tente novamente.';
END;
$$;

-- 7. RPC Segura: Perfil do Cliente (login por CPF + Data de Nascimento)
CREATE OR REPLACE FUNCTION public.get_customer_orders(
  p_cpf text,
  p_birth_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_cpf text;
  v_orders jsonb;
  v_profile jsonb;
BEGIN
  v_clean_cpf := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');

  IF length(v_clean_cpf) <> 11 OR p_birth_date IS NULL THEN
    RAISE EXCEPTION 'Informe CPF e data de nascimento válidos.';
  END IF;

  SELECT jsonb_build_object(
    'buyer_name', o.buyer_name,
    'buyer_whatsapp', o.buyer_whatsapp,
    'buyer_cpf', o.buyer_cpf,
    'buyer_birth_date', o.buyer_birth_date
  ) INTO v_profile
  FROM public.raffle_orders o
  WHERE o.buyer_cpf = v_clean_cpf
    AND o.buyer_birth_date = p_birth_date
  ORDER BY o.created_at DESC
  LIMIT 1;

  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('found', false, 'orders', '[]'::jsonb);
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'raffle_id', o.raffle_id,
        'raffle_title', r.title,
        'raffle_prize', r.prize,
        'raffle_draw_date', r.draw_date,
        'raffle_status', r.status,
        'raffle_winner_number', r.winner_number,
        'raffle_drawn_numbers', coalesce(r.drawn_numbers, '[]'::jsonb),
        'seller_name', coalesce(o.seller_name, ''),
        'numbers', o.numbers,
        'total_amount', o.total_amount,
        'status', o.status,
        'receipt_url', o.receipt_url,
        'rejection_reason', o.rejection_reason,
        'created_at', o.created_at
      )
      ORDER BY o.created_at DESC
    ),
    '[]'::jsonb
  ) INTO v_orders
  FROM public.raffle_orders o
  JOIN public.raffles r ON r.id = o.raffle_id
  WHERE o.buyer_cpf = v_clean_cpf
    AND o.buyer_birth_date = p_birth_date;

  RETURN jsonb_build_object(
    'found', true,
    'profile', v_profile,
    'orders', v_orders
  );
END;
$$;

-- 8. RPC Admin: Aprovar ou Recusar pedido (sincroniza raffle_numbers automaticamente!)
CREATE OR REPLACE FUNCTION public.admin_review_order(
  p_order_id uuid,
  p_action text, -- 'approve' | 'reject' | 'reopen'
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.raffle_orders%ROWTYPE;
  v_admin_email text;
BEGIN
  IF NOT public.is_rifa_admin() THEN
    RAISE EXCEPTION 'Acesso negado. Apenas administradores autorizados.';
  END IF;

  SELECT * INTO v_order FROM public.raffle_orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;

  v_admin_email := lower(auth.jwt() ->> 'email');

  IF p_action = 'approve' THEN
    -- Caso esteja reativando um pedido recusado, tenta bloquear novamente os números
    IF v_order.status = 'rejected' THEN
      INSERT INTO public.raffle_numbers (raffle_id, order_id, number, status)
      SELECT v_order.raffle_id, v_order.id, n, 'paid'
      FROM unnest(v_order.numbers) AS n;
    ELSE
      UPDATE public.raffle_numbers
      SET status = 'paid'
      WHERE order_id = p_order_id;
    END IF;

    UPDATE public.raffle_orders
    SET status = 'paid',
        rejection_reason = NULL,
        reviewed_by = v_admin_email,
        reviewed_at = now()
    WHERE id = p_order_id;

  ELSIF p_action = 'reject' THEN
    -- Libera os números imediatamente para outros compradores
    DELETE FROM public.raffle_numbers WHERE order_id = p_order_id;

    UPDATE public.raffle_orders
    SET status = 'rejected',
        rejection_reason = coalesce(nullif(trim(p_reason), ''), 'Comprovante não confirmado pelo financeiro.'),
        reviewed_by = v_admin_email,
        reviewed_at = now()
    WHERE id = p_order_id;

  ELSIF p_action = 'reopen' THEN
    UPDATE public.raffle_numbers SET status = 'pending' WHERE order_id = p_order_id;
    UPDATE public.raffle_orders
    SET status = 'pending',
        rejection_reason = NULL,
        reviewed_by = v_admin_email,
        reviewed_at = now()
    WHERE id = p_order_id;
  ELSE
    RAISE EXCEPTION 'Ação inválida: %', p_action;
  END IF;

  RETURN jsonb_build_object('ok', true, 'order_id', p_order_id, 'action', p_action);
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Não é possível aprovar: um dos números deste pedido já foi reservado por outro comprador.';
END;
$$;

-- Permissões de tabela (RLS continua restringindo todas as linhas com segurança!)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.raffles TO anon;
GRANT SELECT ON public.raffle_numbers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.raffles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.raffle_orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.raffle_numbers TO authenticated;

-- Permissões de execução das RPCs
GRANT EXECUTE ON FUNCTION public.create_raffle_order TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_orders TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_order TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_rifa_admin TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_valid_cpf TO anon, authenticated;

-- 9. Storage Bucket para Comprovantes Pix
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- Permite upload anônimo de comprovantes com nomes UUID não adivinháveis
DROP POLICY IF EXISTS "Anyone can upload receipts" ON storage.objects;
CREATE POLICY "Anyone can upload receipts"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'receipts');

-- Apenas admins podem listar/deletar objetos do bucket
DROP POLICY IF EXISTS "Admins manage receipts" ON storage.objects;
CREATE POLICY "Admins manage receipts"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'receipts' AND public.is_rifa_admin())
  WITH CHECK (bucket_id = 'receipts' AND public.is_rifa_admin());

-- 9.1 Storage Bucket para Imagens das Rifas (Banner 1x1 e Fotos dos Prêmios)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'raffle-media',
  'raffle-media',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public can view raffle media" ON storage.objects;
CREATE POLICY "Public can view raffle media"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'raffle-media');

DROP POLICY IF EXISTS "Admins manage raffle media" ON storage.objects;
CREATE POLICY "Admins manage raffle media"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'raffle-media' AND public.is_rifa_admin())
  WITH CHECK (bucket_id = 'raffle-media' AND public.is_rifa_admin());

-- 10. Primeira Rifa Inicial: Natal Solidário - Rifa Beneficente Big Valley
INSERT INTO public.raffles (
  slug, subtitle, title, description, banner_url, prize, prizes, total_numbers, price_per_number, pix_key, pix_holder, status
)
VALUES (
  'natalsolidario',
  'NATAL SOLIDÁRIO',
  'RIFA BENEFICENTE BIG VALLEY',
  E'Cada número comprado ajuda a levar alegria e esperança para crianças de Tremembé neste Natal! 🎄❤️\n\nSua participação contribui para tornar nossa primeira ação social possível. Juntos, podemos transformar o Natal de muitas crianças!',
  NULL,
  E'1º Lugar: 150 reais em produtos Cacau Show\n2º Lugar: Kit Deleite Natal Boticário\n3º Lugar: 1 Sessão de Massagem',
  '[
    {"place": "1º Lugar", "name": "150 reais em produtos Cacau Show", "image_url": ""},
    {"place": "2º Lugar", "name": "Kit Deleite Natal Boticário", "image_url": ""},
    {"place": "3º Lugar", "name": "1 Sessão de Massagem", "image_url": ""}
  ]'::jsonb,
  100,
  10.00,
  '(12) 99175-7869',
  'Tremembé Big Valley',
  'active'
)
ON CONFLICT (slug) DO NOTHING;
