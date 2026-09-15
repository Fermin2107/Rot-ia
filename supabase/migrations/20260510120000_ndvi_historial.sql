CREATE TABLE ndvi_historial (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  potrero_id UUID NOT NULL REFERENCES potreros(id) ON DELETE CASCADE,
  parcela_id UUID REFERENCES parcelas(id) ON DELETE SET NULL,
  fecha DATE NOT NULL,
  ndvi_valor NUMERIC(4,3) NOT NULL CHECK (ndvi_valor >= -1 AND ndvi_valor <= 1),
  fuente TEXT NOT NULL DEFAULT 'sentinel2',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ndvi_historial_potrero_fecha
  ON ndvi_historial(potrero_id, fecha DESC);
CREATE INDEX idx_ndvi_historial_user
  ON ndvi_historial(user_id);

ALTER TABLE ndvi_historial ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own ndvi_historial"
  ON ndvi_historial FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own ndvi_historial"
  ON ndvi_historial FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own ndvi_historial"
  ON ndvi_historial FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own ndvi_historial"
  ON ndvi_historial FOR DELETE
  USING (auth.uid() = user_id);
