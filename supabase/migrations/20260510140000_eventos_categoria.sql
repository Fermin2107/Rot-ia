ALTER TABLE eventos
ADD COLUMN IF NOT EXISTS categoria TEXT CHECK (
  categoria IS NULL OR categoria IN (
    'vaca_cria',
    'vaca_invernada',
    'novillo',
    'vaquillona',
    'ternero',
    'toro'
  )
);
