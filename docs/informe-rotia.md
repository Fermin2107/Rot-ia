# Rotia — informe de investigación y desarrollo (noviembre 2026)

Rama: `bloque-h-asignacion-coordinada`. Nada fue desplegado ni se tocó la base de producción.
Convención: **[I]** investigado · **[H]** implementado · **[P]** probado (tests o navegador) · **[V-campo]** requiere validación con mediciones reales.
Bibliografía completa con nivel de verificación: [`investigacion/bibliografia-agronomica.md`](investigacion/bibliografia-agronomica.md).

---

## 1. Diagnóstico del producto (estado encontrado)

**Qué había.** Mapa de potreros (Leaflet), eventos en Supabase, NDVI de Sentinel-2 vía edge function, clima de Open-Meteo, motores de descanso, balance y rotación, y los bloques E–H en ramas sin mergear.

**Problemas que comprometían la confianza (todos corregidos salvo los marcados):**

| # | Problema | Impacto para el productor | Estado |
|---|---|---|---|
| 1 | Una salida "a otro lote" no generaba la entrada en el destino | Los animales desaparecían del conteo y el plan subestimaba la carga | [H][P] |
| 2 | Los movimientos se leían sin paginar (PostgREST corta en 1000) | Con historia larga, el rodeo derivado quedaba mal | [H] |
| 3 | El NDVI solo enmascaraba agua: nubes, sombras y cirros entraban al promedio; píxel de ~100 m | Una nube parecía "pasto comido" | [H] en código · **falta desplegar** |
| 4 | El balance alertaba cuando el crecimiento diario < consumo, ignorando el stock | Falsas alarmas cada invierno | [H] reemplazado |
| 5 | 1.500 kg MS/ha usado como remanente; en INTA es el **stock medio de la plataforma** | Días de ocupación mal calculados | [I][H] |
| 6 | Tasas de crecimiento con pico de 28 kg MS/ha/d; INTA Balcarce mide ~90 en pasturas mejoradas | Plan muy conservador en primavera | [I][H] |
| 7 | El mapa decía "Listo" por días de descanso y otra pantalla decidía por biomasa | Mensajes contradictorios | [H][P] |
| 8 | Sin tests (solo el de plantilla, que fallaba) | Cualquier cambio podía romper cálculos | [H] 71 tests |
| 9 | Sin uso offline | Inutilizable con mala señal | [H][P] |
| 10 | Evento "foto" guarda solo el nombre del archivo | Promete algo que no hace | **pendiente** (requiere Storage) |
| 11 | Tablas principales sin migraciones versionadas | No se puede recrear ni auditar el RLS | **pendiente** (ver §6) |

## 2. Investigación agronómica (resumen) [I]

Detalle y referencias: `investigacion/bibliografia-agronomica.md`. Lo que entró al código:

- **NDVI → biomasa:** el NDVI satura ~0,80 con ~3.000 kg MS/ha; con NDVI solo el error típico es RMSE ≈ 440 kg MS/ha (Azubuike 2025). No existe regresión publicada para Sentinel-2 en la pampa → la curva es un *prior* que las mediciones corrigen.
- **Revisita útil:** una imagen totalmente sin nubes cada 23 ± 10 días en el Río de la Plata (Ortega 2023) → el motor no puede depender de la imagen: **propaga con un modelo y asimila observaciones**.
- **Crecimiento:** eficiencia de uso de la radiación (Monteith) con fPAR, temperatura y balance hídrico FAO-56 (p = 0,6 en pasturas). RUE efectiva anclada a magnitudes de INTA Balcarce (pico ~90 kg MS/ha/d oct–nov, 5–10 en invierno; Agnusdei 2001) dentro del rango satelital 0,6–0,9 (Grigera 2007; Ortega 2023).
- **Manejo:** remanente por altura (raigrás 4–5 cm, festuca 6–8 cm, alfalfa ≥ 5 cm); ocupación < 3 días en raigrás; stock de plataforma 1.500–2.000 kg MS/ha (Berone 2022); calidad cae por encima de ~3.000–3.200 kg MS/ha (Correa-Luna 2024).
- **Consumo:** ecuaciones NRC/NASEM por categoría (vaca, recría, ternero, preñez, lactancia) desde la digestibilidad. Las vacas consumen ~2,0–2,4 % del PV (el 2,8 % anterior era alto).
- **Modelado:** se eligió un **híbrido mecanístico + asimilación** (filtro de Kalman) en lugar de ML: hay pocos datos locales, se necesita interpretabilidad y el error del ML con S2 en tambos (R² 0,4–0,6) no justifica la opacidad. ML queda para cuando haya cientos de mediciones propias.

**Sin evidencia verificada (marcado en código como `[NV]` / provisorio):** eficiencia de cosecha por sistema, remanente de campo natural, relación altura–masa con regla para la región, temperaturas de C4, Kc de pastura, curvas mensuales completas por recurso.

## 3. Arquitectura objetivo

```
                ┌─────────────────────── datos ───────────────────────┐
 Sentinel-2 ──► edge fn NDVI (máscara SCL, 10 m, mediana)            │
 Open-Meteo ──► clima diario 92 d + 16 d (radiación, ET0, T, lluvia) │
 Supabase  ───► potreros · eventos (movimientos, mediciones, lluvia) │
                └──────────────┬──────────────────────────────────────┘
                               ▼
 src/motor/adaptador.js  (puro: arma entradas, calibra, traduce a mensajes)
   1 biomasa.js        curva NDVI, error por fuente, filtro de Kalman
   2 crecimiento.js    RUE·PAR·fAPAR·fT·Ks·fSen + balance hídrico
   3 estadoPotrero.js  biomasa actual con intervalo p10–p90 y confianza
   4 demanda.js        consumo NRC por categoría
   5–6 planificador.js simulación diaria del campo, asignación sin choques
   7 escenarios        menos lluvia, ± carga
   8 incertidumbre     escenarios pesimista/central/optimista
   + calibracion.js    MAE/RMSE/sesgo, validación temporal, corrección encogida
   + parserOperaciones.js  "pasé las 40 vaquillonas del 2 al 6"
                               ▼
 UI: Hoy (CentroOperaciones) · mapa (badges) · ficha del potrero
 Offline: cola local + caché del campo + service worker
```

Principios: motores **puros y testeables**, unidades documentadas (kg MS/ha, kg MS/día, mm, MJ/m², °C), cada número con su fuente, cada recomendación con **razones e incertidumbre**, y nunca un número inventado cuando falta el dato ("Sin dato de pasto: medí antes de decidir").

## 4. Roadmap priorizado

| Prioridad | Qué | Por qué | Depende de |
|---|---|---|---|
| 1 | **Desplegar la edge function NDVI corregida** | Hoy las nubes contaminan todo el motor | Decisión del dueño |
| 2 | Aplicar `20261122100000_motor_v2.sql` y verificar el CHECK de `eventos.tipo` | Sin eso las mediciones pueden fallar en producción | Decisión del dueño |
| 3 | Validación a campo (§10) | Ningún parámetro está calibrado con datos propios | Productores |
| 4 | Caché de NDVI en servidor: llamar a Copernicus solo si la última lectura tiene > 5 días | Hoy se pide NDVI de cada potrero en cada carga: es el principal costo y límite de escala (§11) | — |
| 5 | Guardar recomendaciones emitidas y avisar "esto no coincidió" | Cierra el ciclo de aprendizaje y confianza | Migración (prioridad 2) |
| 6 | Notificaciones push (mover mañana, déficit, lluvia que cambia el plan) | Es lo que hace volver a abrir la app | Web Push + backend programado |
| 7 | Roles: dueño / encargado / asesor por campo | Un campo lo operan varias personas | Esquema + RLS |
| 8 | NDRE (red-edge B05) como segundo índice para pasto alto | Mitiga la saturación del NDVI | Validación |
| 9 | Suelo por campo/ambiente (agua útil desde mapa de suelos) | Mejora el balance hídrico | Fuente de datos |
| 10 | Pesadas, ganancia diaria, sanidad, pariciones | Valor productivo y económico | Decisión de integración con MiGanado |
| 11 | Exportes (CSV/PDF), reportes mensuales para asesor | Confianza y uso profesional | — |
| 12 | Fotos con Supabase Storage | Hoy el evento foto no guarda la imagen | Costo de almacenamiento |

**Integración con MiGanado (propuesta):** MiGanado es dueño del **animal** (identidad, pesadas, sanidad, reproducción); Rotia es dueña del **potrero y del pasto** (biomasa, crecimiento, movimientos de lote entre potreros, mediciones). Rotia consume de MiGanado categorías, cantidades y pesos por lote (lectura), y MiGanado consume de Rotia la ubicación del lote y la oferta forrajera. Los movimientos entre potreros los registra Rotia; las altas/bajas del rodeo (compra, venta, muerte) las registra MiGanado y Rotia las recibe. Así no hay doble carga.

## 5. Funcionalidades implementadas [H]

- **Pantalla "Hoy"** (botón *Hoy* del encabezado): clima y agua en el suelo, alertas que importan, recomendación por lote ("Salir en ~N días", rango, próximo potrero con motivo, **¿Por qué?**), botón **"Ya los moví"**, registro por texto o **voz** ("pasé las 40 vaquillonas del lote 2 al 6") con confirmación, **medir pasto**, **¿Y si…?** (llueve la mitad, no llueve, ±20 % de hacienda), tabla de pasto por potrero con rango y confianza, **precisión del modelo en tu campo**.
- **Consejos accionables:** franjas cuando un lote está subcargado; excedente de pasto (cerrar para reserva); stock de plataforma bajo el objetivo; potrero siguiente no listo.
- **Mapa y ficha** con el mismo cálculo: tarjeta "Pasto estimado" (kg MS/ha, rango, confianza, aprovechable, crecimiento) y botón *Medir pasto acá*. Sin dato satelital, vuelve al criterio por días de descanso configurado en el campo.
- **Registro:** mediciones (regla, plato, corte, visual) y observaciones; transferencias como par salida+entrada.
- **Calibración automática y honesta:** solo se aplica si mejora en mediciones que no usó para ajustarse.
- **Offline / PWA:** cola local sin duplicados, caché de campos y potreros, aviso de "sin conexión" y "registros sin enviar", service worker (app shell + clima).
- **Modo demo** de desarrollo (`?demo=1`, datos sintéticos) para revisar la UI sin tocar Supabase.

## 6. Tests y resultados [P]

`CI=true npx react-scripts test --watchAll=false` → **71 tests, 6 suites, todos en verde**. `npm run build` compila sin errores.

Qué cubren: fechas; recursos; temperatura, balance hídrico y magnitudes de crecimiento contra INTA (invierno 3–12, noviembre 70–110 kg MS/ha/d); curva NDVI, saturación y fPAR de Oyarzabal; filtro de Kalman (pondera la fuente más precisa, lectura saturada como cota inferior); consumo NRC (rango % PV, lactancia, preñez, recría); estado del potrero (descuento por pastoreo posterior a la imagen, medición domina); planificador (sin destinos repetidos, sale en el remanente, prefiere el cercano, respeta descanso, detecta déficit, intervalo ordenado, escenarios coherentes); calibración (métricas, división temporal, encogimiento, acepta sesgo real, rechaza ruido, por campo); rodeo (orden, transferencias legadas y pareadas, inconsistencias); intérprete (frases reales, números en palabras, venta/muerte, contexto, faltantes); cola offline (sin red, sin duplicados, corte a mitad, error de permisos); integración completa con datos sintéticos.

**Probado en navegador** (modo demo, 375 px): registro por texto → transferencia → plan recalculado; medición → potrero sin dato entra al plan; sin errores de consola. **No probado** con la cuenta real (requiere credenciales; no se usaron).

**Esquema de base:** no se pudo leer el esquema real (la anon key no permite introspección y no hay Docker para `supabase db dump`). Para versionarlo: `supabase db dump --linked --schema public -f supabase/esquema-actual.sql` desde una máquina con Docker.

## 7. Mejoras visuales y de experiencia

- Una pantalla de entrada que responde "¿qué hago hoy?" en lugar de un mapa que hay que interpretar.
- Lenguaje de campo ("Salir en ~5 días", "Sin dato de pasto: medí antes de decidir"), cifras redondeadas en kg MS/ha y cm.
- Botones de 48 px, alto contraste, una mano: registrar un movimiento planificado es **un toque**; uno no planificado, una frase.
- Confianza siempre visible (Dato firme / aproximado / Verificar) y rango, en vez de falsa precisión.
- Mensajes de sin señal explícitos: el productor sabe que lo que cargó no se perdió.

## 8. Limitaciones

**Agronómicas:** ningún parámetro está calibrado con mediciones de un campo de Rotia; la curva NDVI→biomasa no tiene respaldo regional; el NDVI no distingue por encima de ~3.000 kg MS/ha; campo natural sin pautas verificadas; la eficiencia de cosecha es un supuesto; calidad del forraje fija por recurso (no varía con la madurez); más allá de 16 días se usan tasas de referencia mensuales con meses intermedios interpolados.

**Técnicas:** la edge function corregida no está desplegada; la consulta de percentiles del Statistical API debe verificarse al desplegar; el NDVI se pide a Copernicus en cada carga de potreros; un solo balance hídrico por campo (no por ambiente); el reconocimiento de voz depende del navegador (Chrome/Android sí; iOS Safari limitado); el intérprete es por reglas y no entiende frases muy libres; `MapaPotrero.jsx` sigue siendo un componente de ~2.600 líneas.

## 9. Datos reales que hay que recolectar

1. **Biomasa con corte** (marcos de 0,25 m², 3–5 por potrero, secado en estufa) emparejada con altura de regla y fecha: calibra la curva NDVI y la relación altura–masa. Meta: ≥ 30 pares por recurso y estación.
2. **Jaulas de exclusión** (2–3 por recurso, cortadas cada 30 días): tasa de crecimiento real para calibrar la RUE.
3. **Pre y post pastoreo** en cada cambio: desaparición real → consumo y eficiencia de cosecha.
4. **Pesadas** por lote (aunque sea trimestral): consumo NRC con peso real en lugar de peso de referencia.
5. **Lluvia de pluviómetro** propio: contrastar con Open-Meteo.
6. **Tipo de suelo / agua útil** por campo o ambiente.

Rotia ya registra 1, 3 (como mediciones), 5 y las calibra automáticamente con 1 y 3.

## 10. Propuesta de validación con establecimientos

- **Muestra:** 4–6 campos (recría y cría, al menos uno con campo natural), 2 temporadas de crecimiento.
- **Protocolo:** semana a semana, medición con regla en todos los potreros por recorrer; cortes de calibración 2 veces por mes en 3 potreros por recurso; registro de todos los movimientos en Rotia.
- **Evaluación:** temporal (calibrar con las primeras 8 semanas, validar con las siguientes) y **dejando un campo afuera** (`validacionPorCampo`). Métricas: MAE, RMSE y sesgo de biomasa; error en días de salida recomendados vs reales; tasa de recomendaciones seguidas.
- **Criterio de éxito propuesto:** MAE de biomasa < 350 kg MS/ha tras calibrar (mejor que NDVI solo, ~360–440 publicado) y error de fecha de salida ≤ 2 días en el 70 % de los casos. Son objetivos de diseño, no resultados.
- **Cualitativo:** entrevistas al mes 1 y 3: ¿qué decisión le cambió?, ¿qué ignora?, ¿qué le falta?

## 11. Modelo de costos operativos

| Servicio | Situación verificada | Implicancia |
|---|---|---|
| Open-Meteo | Gratis **solo uso no comercial**, < 10.000 llamadas/día ([condiciones](https://open-meteo.com/en/terms)) | Para vender Rotia hace falta plan comercial (precio a confirmar en [open-meteo.com/en/pricing](https://open-meteo.com/en/pricing)). Uso actual: 1 llamada por campo y hora (caché) |
| Copernicus (Sentinel Hub en CDSE) | Cuenta general: ~10.000 unidades de procesamiento/mes (fuentes secundarias; [cuotas](https://documentation.dataspace.copernicus.eu/Quotas.html)) | Es el cuello de botella: hoy se consulta cada potrero en cada carga. Con caché servidor (roadmap 4) bastan ~1 consulta/potrero/5 días |
| Vercel | Hobby es **solo uso personal no comercial**; lo comercial requiere Pro ([política](https://vercel.com/docs/plans/hobby)) | Pasar a Pro antes de cobrar |
| Supabase | Free: 500 MB de base, 5 GB de egreso, pausa tras 1 semana inactivo. Pro: US$ 25/mes con 8 GB y 250 GB de egreso ([precios](https://supabase.com/pricing)) | Un campo con 5 años de eventos ocupa pocos MB: Pro alcanza para cientos de campos |

Estimación de orden de magnitud (a confirmar con precios vigentes): **Supabase Pro + Vercel Pro + plan comercial de Open-Meteo ≈ US$ 60–100/mes fijos**, prácticamente independientes de la cantidad de campos hasta varios cientos, siempre que se implemente la caché de NDVI. No se contrató ni gastó nada.

## 12. Próxima misión recomendada

**"Primer campo calibrado".** En un campo real durante 6 semanas:
1. Desplegar la edge function NDVI y aplicar la migración v2 (con revisión del dueño).
2. Implementar la caché de NDVI en servidor y el historial de recomendaciones con aviso "no coincidió".
3. Cargar mediciones semanales con regla y cortes quincenales.
4. Al cierre: informe automático de precisión (MAE/RMSE/sesgo por recurso), ajustar RUE y curva NDVI con validación temporal, y decidir con datos qué parámetros dejan de ser provisorios.

Es el paso que convierte a Rotia de "estimador razonable" en "herramienta calibrada en la que el productor confía".
