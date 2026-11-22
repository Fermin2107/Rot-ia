-- Motor agronómico v2. NO aplicada en producción: revisar y aplicar con `supabase db push`
-- cuando el dueño lo decida. La app funciona sin estas tablas/columnas (degrada sola).

-- Agua útil del perfil (mm) por campo. Sin dato el motor usa 120 mm.
alter table campos add column if not exists capacidad_agua_mm numeric
  check (capacidad_agua_mm is null or capacidad_agua_mm between 20 and 400);

-- Overrides de parámetros del recurso por potrero (remanente, entrada, RUE, altura→masa…).
alter table potreros add column if not exists parametros jsonb default null;

-- Lecturas del motor: movimientos/mediciones por potrero y deduplicación de la cola offline.
create index if not exists idx_eventos_potrero_tipo_fecha on eventos (potrero_id, tipo, fecha desc);
create index if not exists idx_eventos_client_id on eventos ((datos ->> 'clientId'));

-- Recomendaciones emitidas, para compararlas después con lo que realmente pasó.
create table if not exists recomendaciones_historial (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  campo_id uuid not null references campos (id) on delete cascade,
  potrero_origen_id uuid references potreros (id) on delete set null,
  potrero_destino_id uuid references potreros (id) on delete set null,
  fecha_emision date not null,
  fecha_salida_estimada date,
  dias_rango_min integer,
  dias_rango_max integer,
  biomasa_estimada_kg_ha numeric,
  confianza text check (confianza in ('alta', 'media', 'baja')),
  version_motor text not null,
  created_at timestamptz default now(),
  unique (campo_id, potrero_origen_id, fecha_emision)
);
create index if not exists idx_reco_campo_fecha on recomendaciones_historial (campo_id, fecha_emision desc);
alter table recomendaciones_historial enable row level security;
create policy "reco: dueño lee" on recomendaciones_historial for select using (auth.uid() = user_id);
create policy "reco: dueño inserta" on recomendaciones_historial for insert with check (auth.uid() = user_id);
create policy "reco: dueño borra" on recomendaciones_historial for delete using (auth.uid() = user_id);

-- Calibraciones evaluadas (aceptadas o no), con sus métricas de validación.
create table if not exists calibraciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  campo_id uuid not null references campos (id) on delete cascade,
  fecha date not null default current_date,
  version_motor text not null,
  pares integer not null,
  n_calibracion integer,
  n_validacion integer,
  mae_base numeric,
  rmse_base numeric,
  sesgo_base numeric,
  rmse_corregido numeric,
  correccion jsonb,
  aceptada boolean not null,
  created_at timestamptz default now()
);
create index if not exists idx_calibraciones_campo on calibraciones (campo_id, fecha desc);
alter table calibraciones enable row level security;
create policy "calib: dueño lee" on calibraciones for select using (auth.uid() = user_id);
create policy "calib: dueño inserta" on calibraciones for insert with check (auth.uid() = user_id);

-- Si `eventos.tipo` tiene un CHECK con la lista de tipos, hay que sumar 'medicion' y
-- 'observacion' (la app ya los usa). No se hace acá porque el nombre del constraint
-- no está versionado en el repo; verificar con:
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'eventos'::regclass and contype = 'c';
