# Rotia — reglas para agentes (Claude Code, Cursor y cualquier otro)

Rotia es una app web para planificar el pastoreo rotativo de productores ganaderos argentinos.
El usuario final es un productor, encargado o asesor que la usa **desde el celular, en el campo,
con mala señal y una mano ocupada**. Toda la interfaz está en español rioplatense.

## Antes de tocar nada
1. Leé `docs/PROGRESO.md` (estado actual y qué sigue) y, si vas a tocar el motor, `docs/informe-rotia.md`.
2. `git status`: si hay cambios sin commitear que no son tuyos, **no los pises**; preguntá.
3. Trabajá en una rama propia por tarea. No commitees directo a `main`.

## Comandos
- Dev: `npm start` → http://localhost:3000
- Demo sin login ni base real (solo desarrollo, datos sintéticos): http://localhost:3000/?demo=1
- Tests: `CI=true npx react-scripts test --watchAll=false` (tienen que pasar todos antes de commitear)
- Build: `npm run build` (tiene que compilar sin errores)

## Stack
React 19 (Create React App) · Leaflet/react-leaflet · Supabase (auth, Postgres con RLS, edge function `ndvi`)
· Vercel · Sentinel-2 vía Copernicus Data Space · Open-Meteo.

## Arquitectura
- `src/motor/` — **motores agronómicos puros** (sin React, sin fetch, sin Supabase). Cada uno documenta
  entradas, salidas y unidades. Tests en `src/motor/__tests__/`.
  - `recursos.js` parámetros por tipo de pastura · `biomasa.js` NDVI→biomasa + filtro de Kalman ·
    `crecimiento.js` RUE + balance hídrico · `estadoPotrero.js` biomasa actual con intervalo ·
    `demanda.js` consumo NRC · `planificador.js` simulación y asignación coordinada · `calibracion.js`
    métricas y ajuste validado · `parserOperaciones.js` intérprete de frases · `adaptador.js` conecta
    datos de la app con los motores y genera los mensajes · `vistaPotrero.js` estado visible del potrero.
- `src/components/` — UI. `MapaPotrero.jsx` carga datos y calcula **una sola vez** el plan
  (`construirPlanCampo`) que usan el mapa, la ficha (`PotreroSheet`) y la pantalla Hoy (`CentroOperaciones`).
  No dupliques ese cálculo en otro componente.
- `src/utils/` — servicios: clima (Open-Meteo), NDVI, eventos, cola offline, paginación, rodeo derivado.
- `src/demo/supabaseDemo.js` — backend simulado para `?demo`. Si agregás una llamada nueva a Supabase,
  verificá que el simulador la soporte.
- `supabase/migrations/` — esquema versionado. `supabase/functions/ndvi/` — proxy a Copernicus.

## Reglas que no se negocian
1. **Producción:** no modificar la base real, no aplicar migraciones, no desplegar funciones ni el sitio.
   Las migraciones se escriben como archivos y las aplica el dueño.
2. **Parámetros agronómicos:** todo valor numérico del motor lleva su fuente y nivel de verificación
   ([V] verificado, [S] fuente secundaria, [NV] supuesto de diseño) según
   `docs/investigacion/bibliografia-agronomica.md`. **No cambies un parámetro sin documentar por qué.**
   No "redondees" ni "simplifiques" valores del motor por estética.
3. **Honestidad de los números:** nunca mostrar un valor inventado. Si falta el dato, la UI lo dice
   ("Sin dato de pasto: medí antes de decidir") y toda estimación muestra su rango o confianza.
   No presentar datos sintéticos como reales.
4. **Motores puros + tests:** lógica nueva del motor va con tests. Si un test falla, se arregla la causa,
   no se borra ni se debilita el test.
5. **Datos del rodeo:** una transferencia entre lotes se guarda como par salida+entrada con el mismo
   `transferenciaId` (`utils/eventos.js`). Todo evento lleva `datos.clientId` (deduplica la cola offline).
6. **Offline:** los registros pasan por `insertarOEncolar` (`utils/colaOffline.js`); no insertes eventos
   directo en Supabase desde un componente.
7. **Secretos:** nunca commitear `.env*` ni claves.

## Convenciones
- Fechas del motor: strings `YYYY-MM-DD` (`src/motor/fechas.js`), no `Date` sueltos.
- Unidades: biomasa kg MS/ha a ras del suelo · consumo kg MS/día · lluvia y ET0 mm · radiación MJ/m²/día.
- UI mobile-first: botones de al menos 48 px, alto contraste, textos cortos en lenguaje de campo
  ("Salir en ~5 días", no "días de ocupación estimados").
- Comentarios solo cuando el porqué no es obvio (una línea). Nada de comentarios que repitan el código.

## Coordinación entre agentes
- **No trabajar dos agentes sobre los mismos archivos a la vez.** Una tarea = una rama.
- Hacé commit antes de pasarle el trabajo al otro agente; mensajes en español que expliquen el porqué.
- Al terminar una tarea, actualizá `docs/PROGRESO.md` (qué se hizo, qué quedó pendiente).
- Antes de mergear a `main`, pedí revisión del otro agente sobre el diff de la rama.
