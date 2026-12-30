-- Adiciona foto, altura, data de nascimento, idade e testes físicos no cadastro de atletas (finance_athletes)
ALTER TABLE public.finance_athletes
  ADD COLUMN IF NOT EXISTS photo_url text DEFAULT '',
  ADD COLUMN IF NOT EXISTS height text DEFAULT '',
  ADD COLUMN IF NOT EXISTS birth_date date,
  ADD COLUMN IF NOT EXISTS age integer,
  ADD COLUMN IF NOT EXISTS physical_tests jsonb NOT NULL DEFAULT '[]'::jsonb;
