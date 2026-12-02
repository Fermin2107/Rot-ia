# Rotia — registro de avance (para retomar si se corta la sesión)

Rama de trabajo: `bloque-h-asignacion-coordinada` (incluye bloques E–H). No se mergeó a `main` y **no está subida a GitHub** (solo local).
Reglas para agentes (Claude Code y Cursor): `AGENTS.md`.
Reglas: no tocar la base de producción, no desplegar, no gastar dinero.
Tests: `CI=true npx react-scripts test --watchAll=false` · Build: `npm run build`
Demo de UI sin login (solo desarrollo, datos sintéticos): `npm start` → `http://localhost:3000/?demo=1`

## Ciclo 1 — Motor agronómico v2 ✅ (commit 0ee9b83)
Motores puros en `src/motor/` (recursos, crecimiento + balance hídrico, biomasa + Kalman,
estado del potrero, demanda NRC, planificador coordinado, escenarios, calibración, intérprete NL).

## Ciclo 2 — Integración, datos e investigación ✅ (commits 9f9e098, ed28943)
- Pantalla **Hoy** (`CentroOperaciones.jsx`) reemplaza Dashboard + PanelRecomendaciones.
- Mapa, ficha y Hoy comparten un único cálculo (`construirPlanCampo` en MapaPotrero).
- Clima: Open-Meteo forecast con `past_days=92` (radiación, ET0, temp, lluvia) en una llamada.
- Transferencias como par salida+entrada (`utils/eventos.js`), lectura paginada de movimientos.
- Medición de pasto y observación como eventos (`tipo: medicion | observacion`) → sin migración.
- Parámetros ajustados con `docs/investigacion/bibliografia-agronomica.md`.
- Edge function NDVI corregida en código (máscara SCL, 10 m, píxeles válidos, mediana). **Falta desplegarla (decisión del dueño).**
- Verificado en navegador (modo demo): registro NL, transferencia, medición, sin errores de consola.

## Errores de auditoría
- [x] Salidas a otro lote sin entrada en destino
- [x] Lectura de movimientos truncada a 1000 filas
- [x] NDVI sin máscara de nubes / píxel de 100 m (código; falta deploy)
- [x] Balance viejo con falsas alarmas (reemplazado)
- [x] Categorías duplicadas y constantes muertas
- [ ] Evento "foto" guarda solo el nombre del archivo (requiere Supabase Storage: decisión de costo/infra)
- [ ] Tablas principales fuera de migraciones (no se pudo leer el esquema: la anon key no permite introspección y no hay Docker para `db dump`)

## Ciclo 3 — Calibración, offline y entregables ✅
- Calibración visible en Hoy (mediciones vs predicción sin conocerlas; ajuste solo si valida).
- Offline: `utils/colaOffline.js` (clientId + verificación), caché de campos/potreros, service worker, manifiesto.
- Migración `20261122100000_motor_v2.sql` (solo archivo, NO aplicada).
- Informe con los 12 entregables: `docs/informe-rotia.md`.
- 71 tests en verde, build OK.

## Pendiente / siguiente (ver docs/informe-rotia.md §4 y §12)
1. Decisiones del dueño: desplegar edge function NDVI, aplicar migración v2 (y revisar CHECK de eventos.tipo).
2. ~~Caché de NDVI~~ hecho (lee ndvi_historial; Copernicus solo si > 5 días).
3. Historial de recomendaciones + aviso "no coincidió".
4. Push, roles, exportes, fotos con Storage, partir MapaPotrero.jsx.
