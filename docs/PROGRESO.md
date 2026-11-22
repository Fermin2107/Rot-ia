# Rotia — registro de avance (para retomar si se corta la sesión)

Rama de trabajo: `bloque-h-asignacion-coordinada` (incluye bloques E–H). No se mergeó a `main`.
Reglas vigentes: no tocar la base de producción, no desplegar, no gastar dinero.

## Ciclo 1 — Motor agronómico v2 (en curso)

### Hecho
- `src/motor/`: motores puros y testeados
  - `recursos.js` catálogo por tipo de pastura (remanente, entrada, RUE, temperatura, digestibilidad). Valores **provisorios**.
  - `crecimiento.js` RUE·PAR·fAPAR·fT·fW·fSen + balance hídrico tipo balde (FAO-56). Fallback a tabla mensual.
  - `biomasa.js` curva NDVI→biomasa, error por método de observación, filtro de Kalman 1D.
  - `estadoPotrero.js` reconstruye la biomasa actual: última observación + crecimiento con clima real − consumo registrado. Devuelve intervalo p10–p90, confianza y razones.
  - `demanda.js` consumo NRC (vaca, recría, ternero, preñez, lactancia) a partir de la digestibilidad.
  - `planificador.js` simulación de todo el campo, asignación coordinada (sin dos lotes en el mismo potrero), déficit, escenarios e incertidumbre (pesimista/central/optimista).
  - `calibracion.js` MAE/RMSE/sesgo, división temporal calibración/validación, corrección lineal encogida, validación dejando un campo afuera.
  - `parserOperaciones.js` intérprete de frases ("Pasé las 40 vaquillonas del lote 2 al potrero 6").
- `utils/motorRodeo.js`: orden por fecha, transferencias entre lotes (incluye las salidas históricas sin entrada) e inconsistencias reportadas.
- Tests: 51 en verde (`CI=true npx react-scripts test --watchAll=false`).

### Errores encontrados en la auditoría (estado)
- [x] Las salidas hacia otro lote no generaban la entrada en el destino → arreglado en la derivación (pendiente: guardar el par al registrar).
- [ ] Los movimientos se leen sin paginar (Supabase corta en 1000 filas).
- [ ] La edge function de NDVI no enmascara nubes (solo excluye agua, SCL 6) y usa píxel de ~100 m (resx 0.001°).
- [ ] El evento "foto" guarda solo el nombre del archivo, no la imagen.
- [ ] Hay dos sistemas de categorías (`CATEGORIAS_HACIENDA` con EV, sin uso, y `CATEGORIA_HACIENDA_OPTIONS`).
- [ ] Las tablas principales (campos, potreros, eventos, parcelas, aguadas) no están en las migraciones.
- [ ] El balance viejo alerta cuando crecimiento < demanda aunque haya stock de pasto (genera falsas alarmas en invierno).

### Próximo
1. Clima: pedir a Open-Meteo radiación, ET0, mín/máx.
2. Integrar el motor v2 en la UI ("Hoy" = centro de operaciones) con explicación e incertidumbre.
3. Migraciones nuevas (mediciones, recursos por potrero, suelo) — solo archivos, no aplicar.
4. Registro de transferencias como par, paginación, NDVI con máscara de nubes.
5. Ajustar los parámetros con la investigación bibliográfica (`docs/investigacion/`).
