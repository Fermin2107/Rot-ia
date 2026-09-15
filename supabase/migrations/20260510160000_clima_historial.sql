-- Historial climático por campo (Open-Meteo). RLS vía ownership del campo.
CREATE TABLE IF NOT EXISTS clima_historial (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campo_id UUID NOT NULL REFERENCES campos(id) ON DELETE CASCADE,
  fecha DATE NOT NULL,
  lluvia_mm NUMERIC(8,2),
  temp_media NUMERIC(5,2),
  fuente TEXT NOT NULL DEFAULT 'open-meteo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (campo_id, fecha, fuente)
);

CREATE INDEX IF NOT EXISTS idx_clima_historial_campo_fecha
  ON clima_historial(campo_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_clima_historial_user
  ON clima_historial(user_id);

ALTER TABLE clima_historial ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own clima_historial"
  ON clima_historial FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own clima_historial"
  ON clima_historial FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own clima_historial"
  ON clima_historial FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own clima_historial"
  ON clima_historial FOR DELETE
  USING (auth.uid() = user_id);
