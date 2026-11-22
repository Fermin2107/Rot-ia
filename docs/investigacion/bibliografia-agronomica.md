# Bibliografía agronómica para los motores de Rotia

Investigación documental (noviembre 2026) para rediseñar los motores de biomasa, crecimiento, pastoreo y demanda de Rotia. El foco es la pampa húmeda y templada: festuca, raigrás, alfalfa, campo natural y verdeos.

## Convenciones de verificación

Cada dato lleva una etiqueta según cómo se verificó:

- **[V]** Se leyó el texto completo, el resumen oficial o el código o los datos de la fuente.
- **[S]** Sólo se vio a través de un fragmento del buscador o de una fuente secundaria que cita la original. Hay que confirmarlo contra el original antes de pasarlo a producción.
- **[NV]** No se pudo verificar. Se anota como hipótesis y no debe ir a código sin revisión.

En cada tema se separa lo **bien establecido** de lo **incierto**. En las secciones "Aplicabilidad", las "heurísticas de diseño" son decisiones de ingeniería y no datos de la literatura.

---

## A. NDVI → biomasa (Sentinel-2) ★

### A.1 Hallazgos clave

**Bien establecido**

- **El NDVI se satura con biomasa alta.** En 3161 pares de plato y satélite de 80 potreros (16 tambos de NSW, Australia, raigrás anual y kikuyo), el NDVI "se aplana cerca de 0,80" mientras la biomasa sigue subiendo por encima de ~3000 kg MS/ha. Los autores ubican la saturación en ">~3 t MS/ha". Una regresión polinómica de NDVI contra biomasa explicó apenas R² = 0,20 (Azubuike et al. 2025) [V].
- **El NDVI solo rinde menos que las bandas completas con clima.** Con XGBoost, sólo NDVI dio RMSE 439 y MAE 359 kg MS/ha (R² 0,28). NDVI con clima dio RMSE 363 y MAE 284 (R² 0,50). Todas las bandas S2 con clima dieron RMSE 313 y MAE 243 (R² 0,63) (Azubuike et al. 2025) [V].
- **El red-edge aporta.** NDRE fue el predictor individual más correlacionado con la biomasa (r = 0,49), seguido de EVI (0,45), NDVI (0,44) y SAVI (0,44). NDRE fue el único coeficiente positivo significativo en la zona saturada (Azubuike et al. 2025) [V]. Con pasto de alta densidad (*Cenchrus ciliaris*), el NDVI estándar dio R² = 0,26, contra ~0,77 de NDVI de banda angosta en el red-edge (Mutanga & Skidmore 2004) [S].
- **El error de una herramienta comercial sube con la biomasa.** Pasture.io sobre 14 tambos de NSW tuvo, sin entrenamiento local, MAE 498 y RMSE 602 kg MS/ha. Con 4 semanas de datos de plato por mes bajó a MAE 293 y RMSE 362. En el tercil más alto (~3580 kg MS/ha) el MAE fue 895 sin entrenamiento y 541 con él. Los autores lo atribuyen a la saturación del NDVI tras el cierre del canopeo de raigrás (estado de ~3 hojas) (Correa-Luna et al. 2024) [V].
- **La inversión física también supera al NDVI.** Una inversión física con PROSAIL sobre Sentinel-2A estimó el IAF de pasturas de raigrás perenne mejor que la recuperación basada en NDVI y sin calibración local. En mezclas con IAF alto sobreestimó algo (Punalekar et al. 2018) [S].
- **El índice verde ve sobre todo el estrato superior.** INTA Balcarce advierte que el índice verde detecta principalmente el estrato superior del canopeo, y que la concentración de N y clorofila cae alométricamente al aumentar la biomasa. Por eso la cantidad de forraje acumulado no se asocia de forma directa con el verde (Agnusdei et al. 2001) [V].

**Incierto**

- **No hay una regresión NDVI→kg MS/ha publicada y transferible** para festuca, raigrás o alfalfa en la pampa con Sentinel-2. Ninguna fuente encontrada da una ecuación lista para usar en la región.
- **El umbral de saturación depende de la especie y la estructura.** Correa-Luna et al. (2024) señalan que el kikuyo quizá no cierra canopeo en el mismo punto que el raigrás.

### A.2 Parámetros numéricos

| Parámetro | Valor | Contexto | Fuente |
|---|---|---|---|
| Saturación del NDVI | NDVI ≈ 0,80 a ~3000 kg MS/ha | Raigrás anual y kikuyo, NSW, plato EC20 | Azubuike 2025 [V] |
| Biomasa "indeseable" por calidad y crecimiento | >3000–3200 kg MS/ha | Raigrás, tambos NSW | Correa-Luna 2024 [V] |
| Error típico del NDVI solo | RMSE 439, MAE 359 kg MS/ha, R² 0,28 | XGBoost, test 80:20 | Azubuike 2025 [V] |
| Error típico con bandas completas y clima | RMSE 313, MAE 243 kg MS/ha, R² 0,63 | Ídem | Azubuike 2025 [V] |
| Validación externa (otras granjas) | R² 0,41 y 0,48, MAE 267 y 235 | Modelo con interpolación | Azubuike 2025 [V] |
| Pasture.io de referencia | R² 0,66, MAE 240 kg MS/ha | Mismo set de NSW | Azubuike 2025 [V] |
| Red neuronal con serie temporal S2 y clima | R² ≈ 0,6, RMSE ≈ 356, MAE 262 kg MS/ha | 5 tambos, Tasmania | Chen et al. 2021 [S] |
| Raigrás perenne (SE Australia) | Validación independiente con RMSE 457 kg MS/ha | 11 tambos | Remote Sens. 15:2915 (2023) [S] |
| Revisita de Sentinel-2 | 5 días en el ecuador con 2 satélites | S2C reemplazó a S2A el 21-01-2025 | ESA/Copernicus [S] |
| Revisita útil real (sin nubes) | Imagen completamente libre de nubes cada 23 ± 10 días (65 % de "downtime" frente a un objetivo semanal) | Canelones, Uruguay, 2017–18 | Ortega et al. 2023 [V] |
| Resolución | 10 m (B02, B03, B04, B08); 20 m (red-edge B05, B06, B07, B8A y SWIR) | — | ESA [S] |

**Índices alternativos.** Las fórmulas de NDRE, EVI y SAVI son estándar, pero en esta investigación sólo se verificó la de MTCI.

- **MTCI** (Dash & Curran 2004) en Sentinel-2: `(B06 − B05) / (B05 − B04)` [S, documentación de ESA SNAP].
- **NDRE**: `(NIR − B05) / (NIR + B05)`, con NIR = B8A o B08 [NV en cuanto a la variante de banda; Azubuike lo usa sin detallar].
- **EVI**: `2.5·(NIR − R)/(NIR + 6R − 7.5B + 1)` [NV, fórmula estándar no abierta].
- **SAVI**: `1.5·(NIR − R)/(NIR + R + 0.5)` [NV, fórmula estándar no abierta].

**Clases SCL de Sentinel-2 L2A** (Sentinel Hub) [V]:

| SCL | Clase | ¿Excluir? |
|---|---|---|
| 0 | No data | Sí |
| 1 | Pixel saturado o defectuoso | Sí |
| 2 | Sombra topográfica ("dark features" antes del 25-01-2022) | Recomendado (es raro en la pampa) |
| 3 | Sombra de nube | **Sí** |
| 4 | Vegetación | No |
| 5 | No vegetado | No (un potrero pastoreado al ras puede caer acá) |
| 6 | Agua | Sí |
| 7 | Sin clasificar | Opcional, conviene excluirlo en modo conservador |
| 8 | Nube de probabilidad media | **Sí** |
| 9 | Nube de probabilidad alta | **Sí** |
| 10 | Cirro fino | **Sí** |
| 11 | Nieve o hielo | Sí |

La fuente aclara que la SCL es un producto de clasificación de escena y no un mapa de cobertura [V]. Azubuike et al. usaron Fmask: conservaron sólo los píxeles "válidos" y descartaron agua, nube, sombra y nieve. Recortaron a los límites del potrero y eliminaron por potrero y fecha los valores espectrales fuera de 1,5 IQR antes de promediar [V].

### A.3 Aplicabilidad a Rotia y recomendación

1. **Bug a corregir.** El evalscript actual (`supabase/functions/ndvi/index.ts`, líneas 35–45) sólo enmascara agua (SCL = 6). No excluye nubes (8, 9), sombras de nube (3), cirros (10), nieve (11) ni los píxeles defectuosos (0, 1). Cualquier nube parcial baja el NDVI medio y el motor lo interpreta como pérdida de biomasa. La corrección es construir `dataMask = 0` si SCL ∈ {0, 1, 3, 6, 8, 9, 10, 11} (más 2 y 7 en modo conservador).
2. **Fracción de píxeles válidos.** Hay que pedir la estadística de píxeles válidos (`sampleCount` y `noDataCount` en la Statistics API) y descartar la fecha si la fracción válida dentro del potrero es baja. El umbral, por ejemplo 60–80 %, es una **heurística de diseño** y no un dato de la literatura.
3. **Borde del potrero.** Conviene aplicar un buffer interno de ~10–20 m (1–2 píxeles de 10 m) para evitar píxeles mezclados con alambrados, caminos y potreros vecinos, y usar la mediana o el filtro de 1,5 IQR en lugar de la media. El buffer es una **heurística de diseño**; el filtro IQR está tomado de Azubuike et al. 2025. Esto encaja con el umbral de NDVI de 1 ha que ya existe en el Bloque H.
4. **Tope de biomasa.** El tope de la curva NDVI→biomasa (`BIOMASA_MAX_KG_MS_HA = 4000`) promete una resolución que el NDVI no tiene por encima de ~3000 kg MS/ha. Se recomienda:
   - marcar las estimaciones por encima de ~2800–3000 kg MS/ha como "saturadas, de baja confianza";
   - agregar NDRE con B05 (20 m) como segundo índice para el rango alto;
   - preferir que la biomasa salga de un **balance de masas** (biomasa previa + crecimiento − consumo) **actualizado** con el satélite (ver F), en lugar de un mapeo estático de NDVI a kg MS/ha.
5. **Frecuencia esperable.** Con revisita útil de ~3 semanas en el Río de la Plata (Ortega 2023), el motor no puede depender de una imagen semanal. Debe interpolar o proyectar entre imágenes (Ortega usó interpolación lineal de fPAR entre fechas, siguiendo a Oyarzabal et al. 2011).

### A.4 Limitaciones

- Casi toda la evidencia cuantitativa de Sentinel-2 contra plato viene de tambos australianos e irlandeses. No hay ecuaciones calibradas para la pampa con estas especies y la medición con plato también tiene error: en Correa-Luna 2024 la calibración estacional del plato contra cortes tuvo RMSE 432–497 kg MS/ha.
- Los R² de validación externa caen bastante (0,63 → 0,41–0,48), así que cualquier modelo entrenado en un campo pierde precisión en otro.

### A.5 Referencias

- Azubuike B.N., Chlingaryan A., Correa-Luna M., Clark C.E.F., Garcia S.C. (2025). Data Augmentation and Interpolation Improves Machine Learning-Based Pasture Biomass Estimation from Sentinel-2 Imagery. *Remote Sensing* 17(23):3787. https://doi.org/10.3390/rs17233787 [V]
- Correa-Luna M., Gargiulo J., Beale P., Deane D., Leonard J., Hack J., Geldof Z., Wilson C., Garcia S. (2024). Accounting for minimum data required to train a machine learning model to accurately monitor Australian dairy pastures using remote sensing. *Scientific Reports* 14:16927. https://doi.org/10.1038/s41598-024-68094-3 (https://pmc.ncbi.nlm.nih.gov/articles/PMC11266514) [V]
- Ortega G., Chilibroste P., Garrido J.M., Waller A., Fariña S.R., Lattanzi F.A. (2023). Monitoring herbage mass and pasture growth rate of large grazing areas: a comparison of the correspondence, cost and reliability of indirect methods. *J. Agric. Sci.* 161:502–511. https://doi.org/10.1017/S0021859623000333 [V]
- Chen Y. et al. (2021). Estimating pasture biomass using Sentinel-2 imagery and machine learning. *Remote Sensing* 13(4):603. https://doi.org/10.3390/rs13040603 [S, sólo resumen]
- Remote Sensing 15(11):2915 (2023), raigrás perenne en SE Australia. https://doi.org/10.3390/rs15112915 [S, sólo resumen indexado; autores no verificados]
- Mutanga O., Skidmore A.K. (2004). Narrow band vegetation indices overcome the saturation problem in biomass estimation. *Int. J. Remote Sensing* 25(19). https://researchers.mq.edu.au/en/publications/narrow-band-vegetation-indices-overcome-the-saturation-problem-in/ [S]
- Punalekar S.M., Verhoef A., Quaife T.L., Humphries D., Bermingham L., Reynolds C.K. (2018). Application of Sentinel-2A data for pasture biomass monitoring using a physically based radiative transfer model. *Remote Sens. Environ.* 218:207–220. https://doi.org/10.1016/j.rse.2018.09.028 [S]
- Sentinel Hub. Sentinel-2 L2A Scene Classification Map. https://custom-scripts.sentinel-hub.com/sentinel-2/scene-classification [V]
- ESA SNAP. MTCI Algorithm Specification. https://step.esa.int/main/wp-content/help/versions/10.0.0/snap-toolboxes/eu.esa.opt.opttbx.radiometric.indices.ui/mtci/MtciAlgorithmSpecification.html [S]
- Copernicus. Sentinel-2 mission update: transfer of duty from Sentinel-2A to Sentinel-2C (21-01-2025). https://sentinels.copernicus.eu/-/copernicus-sentinel-2-mission-update-transfer-of-duty-from-sentinel-2a-to-sentinel-2c-on-21-january-2025 [S]

---

## B. Modelos de crecimiento de pasturas ★

### B.1 Hallazgos clave

**Bien establecido: el enfoque de Monteith (RUE × APAR) es el estándar regional**

- **Sistema de seguimiento forrajero de FAUBA/LART.** El sistema estima la PPNA mensual por potrero como APAR × EUR. La fPAR sale del NDVI de MODIS (250 m) y la EUR se calibra empíricamente con cortes para dos tipos de recurso: pasturas implantadas de loma y pasturas naturalizadas de bajo. En 2007 monitoreaba 212.794 ha en 83 campos y entregaba cada mes el dato del mes anterior y 6 años de historia. El uso dependió mucho de la actitud del asesor (Grigera et al. 2007) [S, resumen indexado].
- **Regresiones calibradas de Grigera et al. 2007** [S, resumen indexado en la página de MODIS Science Team; no se pudo abrir el texto completo]:
  - Pasturas implantadas: PPNA = 0,6 × APAR + 12 (R² = 0,86).
  - Pasturas naturalizadas: PPNA = 0,27 × APAR + 26 (R² = 0,74).
  - Unidades: g/m² por 60 días y MJ/m² por 60 días.
- **El sistema oficial actual (MAGyP con soporte del LART).** Usa NDVI de MOD13Q1 (colección 6 desde enero de 2017) y radiación incidente media mensual histórica de INPE/CPTEC. Reporta productividad mensual en kg MS/ha para lotes clasificados en 19 categorías, en un área con ~50 % del rodeo bovino (MAGyP) [V].
- **La EUR varía según la estación.** En pastizales de la Pampa Deprimida, la EUR estimada por teledetección varió entre ~0,2 y 1,2 g MS/MJ según combinaciones de precipitación y temperatura, y el NDVI explicó 63–93 % de la variación de la PPNA según el sitio. Hay que modelar la variación estacional de la EUR para estimar bien la PPNA estacional (Piñeiro et al. 2006) [S, resumen].
- **Usar una EUR promedio en lugar de la estacional cambia mucho la PPNA estimada.** En festuca y alfalfa (INIA La Estanzuela, 2020–21) la diferencia llegó al 60 %, y al 75 % considerando el cultivar. Hubo diferencias de EUR entre festucas mediterráneas y continentales y entre alfalfas con y sin latencia (Tommasino et al., póster) [V].
- **Alfalfa (Lincoln, NZ), sobre PAR interceptada.** La RUE de parte aérea fue 1,6 g MS/MJ PARi en el promedio anual, ~1,8 en primavera-verano y 1,0–1,2 en otoño. La RUE total, con raíces y corona, fue ~2,2 g MS/MJ PARi. La defoliación frecuente redujo la RUE de parte aérea un 20 % en verano (Teixeira 2006, tesis) [S]. En la versión publicada, la RUE de parte aérea va de 1,7–2,0 en primavera a ≤1,0 g/MJ PARi en otoño (Teixeira, Moot & Brown 2008) [S].
- **Uruguay (tambo, Sentinel-2).** Ortega et al. 2023 usaron EUR constante = 0,9 g MS/MJ (Chilibroste 2009, 169 cortes). El crecimiento anual acumulado estimado por satélite quedó apenas 4–7 % por debajo de las mediciones con C-DAX y rendimiento comparativo [V].
- **Ecuación de fPAR desde NDVI usada en el Río de la Plata** (Oyarzabal et al. 2011, citada en Ortega et al. 2023) [V vía Ortega; original no abierto]:

  ```
  SR   = (1 + NDVI) / (1 − NDVI)
  fPAR = min( (SR − 1,55) / (11,62 − 1,55) , 0,95 )
  ```

  Grigera y Oesterheld describen la fPAR como función no lineal del NDVI de MODIS. Esta forma basada en el SR es no lineal en el NDVI.
- **ModVege, modelo mecanístico de pasturas permanentes** (Jouven et al. 2006). Valores verificados en la implementación abierta ClimAg/modvege (`params.csv` y `lib_modvege.py`) [V]:
  - Crecimiento potencial: `PGRO = PARi × RUEmax × (1 − exp(−0,6·IAF)) × 10` (kg MS/ha/d), con **RUEmax = 3 g MS/MJ**.
  - Crecimiento real: `PGRO × ENV × SEA`, con `ENV = f(T) × NNI × f(PARi) × f(W)`.
  - **f(T) por tramos** con la temperatura media de 10 días: 0 si T < T0 o T ≥ 40; (T − T0)/(T1 − T0) entre T0 y T1; 1 entre T1 y T2; (40 − T)/(40 − T2) entre T2 y 40. **T0 = 4 °C, T1 = 10 °C, T2 = 20 °C, Tmáx = 40 °C** (C3).
  - **f(PARi)**: 1 si PARi < 5 MJ/m²/d; si no, max(1 − 0,044·(PARi − 5), 0).
  - **Estrés hídrico**, con `W = min(Reserva/WHC, 1)`:
    - ETP ≤ 3,8 mm/d: 4W (W ≤ 0,2); 0,75W + 0,65 (≤ 0,4); 0,25W + 0,85 (≤ 0,6); 1 en el resto.
    - 3,8 < ETP ≤ 6,5: 2W (≤ 0,2); 1,5W + 0,1 (≤ 0,4); W + 0,3 (≤ 0,6); 0,5W + 0,6 (≤ 0,8); 1 en el resto.
    - ETP > 6,5: f(W) = W.
  - **Estacionalidad SEA** entre minSEA = 0,8 y maxSEA = 1,2, en función de la suma térmica (ST1 = 600 y ST2 = 1200 °C·d).
  - Otros valores por defecto: NNI = 0,9, WHC = 200 mm, SLA = 0,033, %lámina = 0,68, vida media foliar LLS = 500 °C·d.
- **C4 / campo natural.** PampaGraze (adaptación de ModVege a pastizales del Campos de Rio Grande do Sul, dominados por C4) usó temperatura base 9 °C (original 4) y óptimo 25–35 °C (original 10–20) (Wallau et al., póster CSSA 2017) [S]. Para *Paspalum notatum*, el crecimiento de estolones tuvo base 14,3 °C, óptimo 30 °C y techo 39,2 °C [S].
- **PAR / radiación global.** Szeicz (1975) halló que la fracción fotosintéticamente útil de la radiación total se mantiene en ~50 % (± 3 %). Un estudio nórdico midió PAR/G = 0,48 (DE 0,02) en el promedio anual, con 0,45 en invierno y 0,50 a fines del verano. En la práctica se usan fracciones fijas de 42–52 % [S]. **El valor 0,48 es razonable**, pero no se pudo atribuir a una fuente pampeana.

**Balance hídrico tipo "balde" (FAO-56)** [V salvo la forma de Ks]:

- `TAW = 1000·(θCC − θPMP)·Zr` (mm, con θ en m³/m³ y Zr en m).
- `RAW = p·TAW`, con p ajustado como `p = p_tabla + 0,04·(5 − ETc)` y acotado entre 0,1 y 0,8.
- `Ks = (TAW − Dr) / ((1 − p)·TAW)` cuando Dr > RAW; si no, Ks = 1. Es equivalente a `(TAW − Dr)/(TAW − RAW)` [S, la ecuación 84 aparece como imagen en FAO].
- Tabla 22 de FAO-56 [V]:

  | Recurso | Zr (m) | p |
  |---|---|---|
  | Pastura pastoreada, rotativa o extensiva | 0,5–1,5 | 0,60 |
  | Alfalfa para heno | 1,0–2,0 | 0,55 |
  | Césped de estación fría (raigrás, festuca) | 0,5–1,0 | 0,40 |
  | Trébol (berseem) | 0,6–0,9 | 0,50 |

**Tasas de crecimiento de referencia (sudeste bonaerense)**

- **Agnusdei, Colabelli y Fernández Grecco (2001), INTA Balcarce, Boletín Técnico 152.** Cortes secuenciales en 1992–95 en Tandil, Pieres, Chascomús, Rauch, Ayacucho, Gral. Madariaga y Balcarce [V]:
  - **Contraste estacional**: la relación entre las tasas de invierno y primavera es 1:5 hasta 1:10.
  - **Mezclas de Tandil y Pieres**: tasas máximas **~90 kg MS/ha/d a mediados de octubre y principios de noviembre**; mínimas de **5–10 kg MS/ha/d** a fines de otoño e invierno; **~80 % de la producción anual entre principios de septiembre y fines de diciembre**; producción anual de 11.200 kg MS/ha (Tandil) y 9.150 (Pieres).
  - **Agropiro con 150 kg N/ha**: tasas de ~100 kg MS/ha/d durante ~100 días desde septiembre.
  - **Respuesta a fertilización**: el N a fines de invierno triplica la tasa de los verdeos (avena y raigrás) y adelanta 20–30 días el pico. El N en pastizal y agropiro adelanta el rebrote ~30 días. En raigrás, el N de otoño rinde ~6 kg MS por kg de N.
  - **Calidad bajo cortes frecuentes**: DIVMS 57,6–70,4 %, FDN ~50 %, PB ~16,5 %.
  - Las curvas mes a mes están en figuras y no se pudieron extraer como números.
- **Informe semanal de INTA Balcarce.** Estima la tasa de crecimiento de alfalfa, festuca alta y raigrás anual para 10 partidos del sudeste [S]. Según una nota de prensa (DataPortuaria) sobre el informe de abril de 2026, lo esperado para mayo era: raigrás anual 22–40, alfalfa 17–20 y festuca 12–15 kg MS/ha/d [S, fuente secundaria].
- **Festuca mediterránea con N, más alfalfa (tesis UNMdP, Giacchino).** Las tasas máximas de festuca fueron 42–64 kg MS/ha/d en septiembre y octubre, según la dosis de N (0–150). La alfalfa promedió 72 kg MS/ha/d en diciembre y 109 en enero [S, fragmento del resumen].
- **Alfalfa pura contra alfalfa con festuca mediterránea** (Reserva 7, INTA Balcarce, 28-10-2015 al 11-04-2016). La alfalfa pura produjo 16.773 kg MS/ha y la mezcla 12.913. La ventaja vino de más radiación interceptada y de más EUR; la festuca bajó la EUR de la mezcla (Solana, resumen de tesis UNMdP) [V; los valores de EUR no figuran en el resumen].

### B.2 Parámetros recomendados para código

| Parámetro | Valor de partida | Rango o alternativa | Fuente | Confianza |
|---|---|---|---|---|
| PAR / radiación global | 0,48 | 0,45–0,50 | Szeicz 1975; estudio nórdico [S] | Media-alta |
| fPAR(NDVI) | Ecuación SR con 1,55 / 11,62 y tope 0,95 | — | Oyarzabal 2011 vía Ortega 2023 [V] | Media (calibrada con MODIS o sensor) |
| EUR "satelital" pastura implantada | 0,6 g MS/MJ APAR (pendiente) | 0,9 en Uruguay | Grigera 2007 [S]; Ortega 2023 [V] | Media |
| EUR "satelital" pastura naturalizada o campo natural | 0,27 g MS/MJ APAR | 0,2–1,2 según estación | Grigera 2007 [S]; Piñeiro 2006 [S] | Media-baja |
| RUE de campo, alfalfa (parte aérea) | 1,6 g/MJ PARi | 1,0 (otoño) a 2,0 (primavera) | Teixeira 2006/2008 [S] | Media |
| RUEmax potencial (ModVege) | 3 g/MJ PARi | Luego se multiplica por ENV y SEA | ClimAg/modvege [V] | Alta como parámetro del modelo |
| T0, T1, T2, Tmáx en C3 | 4, 10, 20, 40 °C | — | ModVege [V] | Media |
| Tbase y Topt en C4 (campo natural) | 9 °C y 25–35 °C | Paspalum: 14,3 / 30 / 39,2 °C | PampaGraze [S]; Paspalum [S] | Baja-media |
| p de FAO-56 en pastura | 0,60 | Alfalfa 0,55 | FAO-56, tabla 22 [V] | Alta |
| Zr en pastura | 0,5–1,5 m | Alfalfa 1–2 m | FAO-56 [V] | Alta (pero varía según el sitio) |
| Pico de primavera en mezcla mejorada (SE bonaerense) | ~90 kg MS/ha/d (oct-nov) | — | Agnusdei 2001 [V] | Alta (con P sin limitación) |
| Mínimo invernal | 5–10 kg MS/ha/d | — | Agnusdei 2001 [V] | Alta |

**Atención: no se pueden mezclar las dos familias de EUR.** La "satelital" (0,27–0,9) está calibrada contra APAR derivada del NDVI y absorbe los sesgos de la relación fPAR(NDVI). La "de campo" (1,0–3,0) se mide sobre PAR interceptada medida en el canopeo. No son intercambiables.

### B.3 Aplicabilidad a Rotia y recomendación

1. **Reemplazar la tabla mensual fija.** `TASA_POTENCIAL_KG_MS_HA_DIA_POR_MES` (pico de 28 kg MS/ha/d en noviembre) está muy por debajo de lo medido por INTA Balcarce en pasturas mejoradas (pico ~90) y no distingue recursos. La propuesta es un motor de crecimiento diario por potrero:

   ```
   TC (kg MS/ha/d) = Rg(MJ/m²/d) × 0,48 × fPAR(NDVI_interp) × EUR_recurso_estación × 10
                     × f(T) × Ks(balance hídrico)      [factores sólo si la EUR es "potencial"]
   ```

   Con la EUR satelital (Grigera, LART), los efectos de temperatura y agua ya quedan parcialmente capturados en el NDVI. Si se aplican además f(T) y Ks, hay riesgo de doble penalización. **Opción A (preferida)**: EUR satelital por recurso y estación, sin factores extra, como LART. **Opción B (sin imagen reciente)**: pronóstico con RUEmax × f(T) × Ks × IAF modelado, al estilo ModVege. Esta opción es para proyectar días o semanas hacia adelante.
2. **Curvas por recurso como prior.** Conviene precargar curvas mensuales para cada recurso (festuca, raigrás, alfalfa, mezcla, campo natural y verdeo) y usarlas como "prior" del balance forrajero y para rellenar huecos sin imagen. Los valores de Agnusdei 2001 (figuras) y del informe semanal de INTA Balcarce sirven de punto de partida. Habría que digitalizar las figuras del Boletín 152 o pedir las series al grupo de Producción y Utilización de Pasturas de INTA Balcarce.
3. **Balance hídrico diario.** La propuesta es un balde FAO-56 con ET0 Penman-Monteith (de la API meteorológica que ya se use), Kc ≈ 1 para pastura activa (no verificado en esta investigación), p = 0,6 (0,55 en alfalfa) y TAW por suelo (sección E). Reemplazaría la "lluvia de 14 días óptima = 40 mm", que no tiene base bibliográfica.
4. **Temperatura.** Habría que reemplazar `TEMP_BASE = 5` y `TEMP_OPTIMA = 22` por la función trapezoidal de ModVege (4 / 10 / 20 / 40) para C3. Para campo natural con C4 corresponde una función distinta (9 / 25–35) o una mezcla ponderada por proporción C3/C4.

### B.4 Limitaciones

- La EUR es la mayor fuente de incertidumbre. Un artículo de divulgación de El Litoral sobre un metaanálisis la promedia en 1,9 g MS/MJ y aclara que su variabilidad es alta [S, divulgación]. Grigera y Oesterheld (2021, *Grassland Science*) muestran que la defoliación afecta la fAPAR, una debilidad del sistema al comparar regímenes de defoliación contrastantes [S].
- La relación fPAR(NDVI) de Oyarzabal se derivó para MODIS y sensores de mano. Con Sentinel-2 (10 m) debería recalibrarse, porque depende del sensor (Pellegrini et al. 2020, citado en Ortega 2023).
- No se consiguieron valores numéricos de RUE de festuca alta en Argentina; los de Bélanger et al. 1992 no se pudieron abrir.

### B.5 Referencias

- Grigera G., Oesterheld M., Pacín F. (2007). Monitoring forage production for farmers' decision making. *Agricultural Systems* 94(3):637–648. https://doi.org/10.1016/j.agsy.2007.01.001 [S, resumen]
- Grigera G., Oesterheld M., Pacín F. Seguimiento de la productividad forrajera a partir de sensores remotos (divulgación). https://www.agro.uba.ar/sites/default/files/documentos/publicaciones/ggrigera.pdf [V]
- Grigera G., Oesterheld M. (2021). Variability of radiation use efficiency in mixed pastures under varying resource availability, defoliation and time scale. *Grassland Science* 67:156–166. https://doi.org/10.1111/grs.12302 [S]
- Piñeiro G., Oesterheld M., Paruelo J.M. (2006). Seasonal variation in aboveground production and radiation-use efficiency of temperate rangelands estimated through remote sensing. *Ecosystems* 9:357–373. [S, resumen]
- Oyarzabal M., Oesterheld M., Grigera G. (2011). ¿Cómo estimar la eficiencia en el uso de la radiación mediante sensores remotos y cosechas de biomasa? En: *Bases fisiológicas y tecnologías para el manejo de pastizales*, Proyecto FPTA 175, pp. 119–131. INIA, Montevideo. [Cita tomada de Ortega 2023; original no abierto]
- MAGyP. Sistema de Monitoreo de Recursos Forrajeros. https://magyp.gob.ar/sitio/areas/bovinos/natural/ [V]
- Tommasino A., Castro M., Cuitiño M.J., Morales X., Paruelo J.M. Variación estacional de la eficiencia en el uso de la radiación (póster, UdelaR/INIA). https://redi.anii.org.uy/jspui/bitstream/20.500.12381/3711/1/poster%20congreso%20vfinal%20tommasino.pdf [V]
- Teixeira E.I. (2006). Understanding growth and development of lucerne crops with contrasting levels of perennial reserves. Tesis doctoral, Lincoln University. https://researcharchive.lincoln.ac.nz/bitstream/handle/10182/1471/teixeira_phd.pdf [S]
- Teixeira E.I., Moot D.J., Brown H.E. (2008). *European Journal of Agronomy* 28:103–111. [S]
- Jouven M., Carrère P., Baumont R. (2006). Model predicting dynamics of biomass, structure and digestibility of herbage in managed permanent pastures. 1. Model description. *Grass and Forage Science* 61:112–124. Implementación: https://github.com/ClimAg/modvege (parámetros en `params.csv`) [V]
- Wallau M. et al. (2017). PampaGraze (póster CSSA). https://scisoc.confex.com/crops/2017am/webprogram/Handout/Paper107796/CSSA%202017%20poster%20Wallau.pdf [S]
- Allen R.G., Pereira L.S., Raes D., Smith M. (1998). FAO Irrigation and Drainage Paper 56, cap. 8. https://www.fao.org/4/X0490e/x0490e0e.htm [V]
- Szeicz G. (1975), *J. Applied Ecology*. https://www.britishecologicalsociety.org/applied-ecology-resources/document/19740723105/ [S]
- Agnusdei M.G., Colabelli M.R., Fernández Grecco R.C. (2001). Crecimiento estacional de forraje de pasturas y pastizales naturales para el sudeste bonaerense. INTA EEA Balcarce, Boletín Técnico 152:1–17. https://www.produccion-animal.com.ar/produccion_y_manejo_pasturas/pasturas%20naturales/06-crecimiento_estacional.pdf [V]
- Solana F. Resumen de tesis (UNMdP/INTA Balcarce). https://fca.mdp.edu.ar/wp-content/uploads/2019/06/Solana_Francisco_resumen_breve_tesis.pdf [V]
- Giacchino G. Resumen de tesis (UNMdP). https://fca.mdp.edu.ar/wp-content/uploads/2019/11/Giacchino_Guillermo_resumen_breve_tesis.pdf [S]
- INTA Agrometeorología Balcarce. https://inta.gob.ar/paginas/agrometeorologia-balcarce [S]

---

## C. Manejo del pastoreo ★

### C.1 Hallazgos clave

**Bien establecido**

- **"Stock" no es "remanente".** La guía de INTA Balcarce (Berone et al. 2022) maneja las pasturas por **stock de pasto** y **tasa de crecimiento**: mantener un stock estable y consumir por día y por hectárea una cantidad similar a la tasa de crecimiento. Para festuca alta, raigrás anual, alfalfa y mezclas recomienda stocks de **1.500–2.000 kg MS/ha medidos desde el ras del suelo** [S para la cifra, vía fragmento; V para el resumen]. Este valor es el **stock medio de la plataforma**, no el residuo poscosecha de cada parcela. En el módulo de Reserva 7 (EEA Balcarce) el enfoque dio 1.000–1.300 kg carne/ha/año, con cosecha de forraje de ~10.000–12.000 kg MS/ha/año y carga media de 5–7 cab/ha [V, resumen del repositorio INTA].
- **Estructura y calidad.** La proporción de hojas cae a ~50–60 % cuando la biomasa acumulada llega a ~1.500–2.000 kg MS/ha, de forma similar en avena, gramíneas y alfalfa. Con pasturas y pastizales de 1.000–1.500 kg MS/ha se lograron ganancias de 700–1.000 g/d en recría (Agnusdei & Wade 2002) [V]. El IAF crítico de intercepción es ~2,5–3 en raigrás perenne y festuca alta [V].
- **Raigrás, criterio de hojas.** Fulkerson & Donaghy (2001) fijan el **intervalo mínimo en 2 hojas por macollo**, por la reposición de carbohidratos solubles. Pastorear antes reduce el rebrote y la persistencia [S]. Fulkerson (1994) recomienda ocupaciones de menos de 3 días para no repastorear el rebrote [S]. INIA Uruguay indica entrar al raigrás anual con 2,5–3 hojas, lo que suele equivaler a ~1.500–1.800 kg MS/ha [S]. El filocrono del raigrás anual va de 90 a 120 °C·d [S].
- **Teagasc (Irlanda, raigrás perenne)** [S]:
  - Pre-pastoreo de 1.300–1.600 kg MS/ha (≈ 8–10 cm).
  - Pos-pastoreo de **4 cm en primavera y 4–5 cm a mitad de temporada**.
  - Rotación de 18–21 días.
  - Teagasc advierte que las pautas para bovinos de carne están menos desarrolladas que las de tambo.
- **Festuca alta (Balcarce)** [S]:
  - Pastorear al llegar a **~2,5 hojas por macollo** (Berone, Recavarren y Marino).
  - Para controlar la encañazón: pastoreos frecuentes (cada 20–28 días) y severos (**3–4 cm**).
  - En recría sobre bajos, entrada con 2–3 hojas y salida con **800–1.200 kg MS/ha (6–8 cm)** (Di Marco, Agnusdei et al.).
- **Alfalfa (INTA)** [S]:
  - Criterio clásico: 10 % de floración o rebrote basal de ~10 cm.
  - Manejo anticipado (INTA General Villegas): pre-pastoreo de 30–40 cm, **remanente de 5–7 cm**, ocupación de **3–5 días como máximo**.
  - Una guía INTA indica un remanente no menor a 5 cm. Los pastoreos rasantes retrasan hasta 2 semanas el reingreso.
  - Del botón floral al 10 % de floración pasan ~500–600 °C·d; el manejo anticipado ronda los ~350 °C·d (Mott et al. 2014, citado por Morris et al.).
- **Altura y masa (plato y C-DAX)**:
  - DairyNZ propone `kg MS/ha = 140 × altura comprimida + 500` como mejor ajuste general. La misma tabla muestra `×150 + 400` [S]. Las unidades exactas de altura (clicks del plato) no se verificaron [NV].
  - En mezclas con llantén (Lincoln, NZ) la pendiente fue 145 ± 6,2 kg MS/ha por unidad de plato. El intercepto cambió según la estación: −128 (fin de invierno), 82 (primavera), 251 (verano) y −81 (otoño) [S].
  - C-DAX en Uruguay: `HM (kg MS/ha) = 13,78 × altura (mm) + 774` (R² = 0,41; 774 pares; dactylis/trébol y alfalfa/bromus) (Ortega 2023) [V].
  - En INTA Balcarce se calibra con regla, cortando 3–5 marcos de 50 × 50 cm, pero no se encontró una pendiente kg MS/cm publicada para festuca [S].
- **Eficiencia de cosecha.** Con un régimen de cortes ajustado a la vida foliar, la eficiencia fue ~90 % (Agnusdei 2001; son **cortes, no pastoreo**) [V]. GrazFeed, en simulación de rotativo intensivo, asume pisoteo y ensuciado iguales al **100 % de lo consumido** (Kyabram, Victoria) [V].

**Incierto o débil**

- No se encontraron coeficientes de eficiencia de pastoreo verificados por sistema (continuo, rotativo o franjas diarias) para la pampa. Los valores típicos que circulan (50 % continuo, 70–80 % franjas) **no se pudieron verificar** [NV].
- No se encontraron pautas de remanente para campo natural expresadas en cm o kg MS/ha en fuentes abiertas [NV].

### C.2 Parámetros recomendados

| Recurso | Ingreso | Remanente | Ocupación | Fuente |
|---|---|---|---|---|
| Raigrás anual o perenne | 2,5–3 hojas/macollo (mínimo 2); ~1.500–1.800 kg MS/ha | 4–5 cm (Teagasc) | < 3 días (Fulkerson) | [S] |
| Festuca alta | ~2,5 hojas/macollo | 6–8 cm / 800–1.200 kg MS/ha en recría; 3–4 cm para controlar la encañazón | — | [S] |
| Alfalfa | Botón floral al 10 % de floración o rebrote basal de ~10 cm; anticipado ~350 °C·d o 30–40 cm | ≥ 5 cm (5–7 cm) | ≤ 3–5 días | [S] |
| Plataforma (stock medio) | — | Stock objetivo de 1.500–2.000 kg MS/ha | — | Berone 2022 [S/V] |
| Campo natural | Sin dato verificado | Sin dato verificado | — | [NV] |

### C.3 Aplicabilidad a Rotia y recomendación

1. **Corrección conceptual importante.** `BIOMASA_REMANENTE_OBJETIVO_KG_MS_HA = 1500` (en `src/constants/agronomia.js`) cita como fuente el rango de 1.500–2.000 de INTA Balcarce, pero ese rango es el **stock medio de la plataforma**, no el remanente poscosecha de la parcela. Un remanente de 1.500 kg MS/ha desde el ras está por encima de las pautas de festuca (800–1.200 en recría) y probablemente subestima el forraje cosechable de cada parcela. Se recomienda:
   - separar dos constantes, `STOCK_OBJETIVO_PLATAFORMA` (1.500–2.000) y `REMANENTE_POR_RECURSO` (en cm, convertidos a kg MS/ha con la relación altura-masa del recurso);
   - definir el forraje disponible por parcela como (biomasa de ingreso − remanente) × eficiencia, y calcular días de ocupación = disponible / consumo diario.
2. **Criterio de ingreso fenológico.** Convertir el criterio de hojas a suma térmica: hojas = Σ(Tmedia − Tbase) / filocrono. Para raigrás hay un filocrono de 90–120 °C·d [S]. El filocrono de festuca no se verificó y debe tomarse como **calibrable**. En alfalfa, ~350 °C·d (manejo anticipado) a 500–600 °C·d (10 % de floración). Así Rotia puede sugerir "potrero listo para entrar" sin depender sólo de la biomasa.
3. **Altura a masa.** Ofrecer una calibración editable por campo (pendiente e intercepto), con valores por defecto de la familia DairyNZ y Lincoln (~140–145 kg MS/ha por unidad de plato), avisando que la pendiente cambia según la estación y que requiere calibración local con cortes. Para regla no hay un valor regional verificado.
4. **Eficiencia de cosecha.** Dejarla como parámetro explícito **calibrable** por sistema (franja diaria, parcela de pocos días, continuo), sin presentarla como dato de literatura.

### C.4 Limitaciones

Casi todas las pautas por recurso de esta sección se verificaron sólo por fragmentos [S] de documentos de INTA e INIA a los que no se pudo acceder completos (los repositorios bloquean la descarga automática). Antes de fijarlas en código conviene leer la guía de Berone et al. (2022) completa.

### C.5 Referencias

- Berone G.D., Cicore P., Errecart P., Insua J., Jaimes F. (2022). *Guía para el manejo de pasturas en función del stock de pasto y la tasa de crecimiento*. Ediciones INTA. ISBN 978-987-679-319-3. https://repositorio.inta.gob.ar/xmlui/handle/20.500.12123/11337 [V resumen, S contenido]
- Agnusdei M., Wade M.H. (2002). Factores del crecimiento y del manejo que determinan la estructura de las pasturas. Taller AAPA. https://produccion-animal.com.ar/produccion_y_manejo_pasturas/pasturas%20artificiales/60-crecimiento_y_%20manejo.pdf [V]
- Fulkerson W.J., Donaghy D.J. (2001). Plant-soluble carbohydrate reserves and senescence – key criteria for developing an effective grazing management system for ryegrass-based pastures: a review. *Aust. J. Exp. Agric.* 41(2):261–275. https://doi.org/10.1071/EA00062 [S]
- Teagasc. Grazing Management for dairy beef systems. https://teagasc.ie/wp-content/uploads/2025/05/Grazing-Management-for-dairy-beef-systems.pdf [S]
- Insua J.R., Di Marco O.N., Agnusdei M.G. (2013). Trabajo en RIA (rebrotes de festuca con 2, 3 y 4 hojas). https://doaj.org/article/b58cd4d2267d44858b24327f6babec76 [S, autoría y año no verificados en el texto completo]
- DairyNZ. Facts & Figures, cap. 3. https://dairynz.co.nz/media/wszbbplj/facts_and_figures_chapter_3_updated_december_2021.pdf [S, bloqueado para descarga]
- Calibración de plato en mezclas con llantén (Lincoln University). https://www.cambridge.org/core/journals/journal-of-agricultural-science/article/calibration-of-a-rising-plate-metre-for-herbage-mass-estimation-in-ryegrasswhite-clover-mixed-swards-containing-different-proportions-of-plantain-plantago-lanceolata-l/3DEA7DA159FAFA1DA0AF38BCFA50DC52 [S]
- Ortega et al. (2023), ver A.5. [V]
- INTA, manejo de alfalfa (folleto). https://argentina.gob.ar/sites/default/files/2023/11/alfalfa_folleto.pdf [S]

---

## D. Consumo y requerimientos animales ★

### D.1 Ecuaciones verificadas

**NASEM (2016) / NRC: consumo de bovinos en crecimiento** [V, Vargas et al. 2025, tabla 2]:

```
DMI (kg/d) = SBW^0,75 × (0,2435·NEm − 0,0466·NEm² − 0,1128) / NEm      (M5)
DMI (kg/d) = SBW^0,75 × (0,2435·NEm − 0,0466·NEm² − 0,0869) / NEm      (M6)
SBW = 0,96 × PV  (kg) ;  NEm = concentración de la dieta (Mcal/kg MS)
```

En la implementación R `beefnrc`, el término −0,1128 corresponde a **terneros** y −0,0869 a **yearlings** [S, código de terceros].

**NRC (1996), vacas de cría** [V, Gross et al. 2024]:

```
No lactando (gestación):  DMI = SBW^0,75 × (0,04997·NEm² + 0,04631) / NEm
Lactando:                 DMI = [SBW^0,75 × (0,04997·NEm² + 0,04631) + 0,2 × leche(kg/d)] / NEm
```

Según el texto de NRC visto vía buscador, la forma "vaca no preñada" usa la constante 0,03840 y para NEm < 1,0 Mcal/kg se usa 0,95 como divisor [S].

**Desempeño de la ecuación de vacas.** Gross et al. (2024), en vacas en confinamiento [V]:

- NRC 1996 en vacas no lactantes: r² 0,46, RMSD 2,4 kg/d, pendiente 1,52.
- NRC 1996 en vacas lactantes: r² 0,66, RMSD 3,0 kg/d, con sesgo como principal fuente de error (79 %).
- El término de 0,2 × leche viene de datos de tambo y no está validado en vacas de carne.
- Los autores proponen la siguiente ecuación (R² ajustado 0,68, Sy.x 1,31 kg/d; requiere validación independiente):

  ```
  DMI = 3,27·ETAPA + 9,21·NEm + 0,133·SBW^0,75 − 14,38      (ETAPA: 0 seca, 1 lactando)
  ```

  El signo del intercepto se tomó como negativo y debe verificarse en el PDF.

**Requerimientos de energía** [V, Proctor et al. 2024, tablas 3 y 4]:

```
NEm requerida (Mcal/d) = 0,077 × SBW^0,75                 (CNES/NASEM 2016, Bos taurus)
NEg requerida (Mcal/d) = 0,0557 × EQSBW^0,75 × SWG^1,097  (Zinn et al. 2008)
RE (Mcal/d)            = 0,0635 × EBW^0,75 × EBG^1,097    (NRC 1984)
EQSBW = SBW × (SRW / PV final a igual grasa) ; SRW = 428 kg (27,8 % grasa corporal vacía)
EBW = 0,891 × SBW ; EBG = 0,956 × ganancia vacía
```

NASEM 2016 también predice la ganancia desde la energía retenida: `SWG = 13,91 × RE^0,9116 × EQSBW^−0,6837` [S].

**CSIRO GRAZPLAN / GrazFeed** (Freer, Moore & Donnelly, revisión de diciembre de 2012) [V; la tabla de parámetros salió desordenada al extraerla del PDF y las asignaciones marcadas con * deben revisarse en el original]:

- **Consumo potencial**: `Imax = CI1 × SRW × Z × (CI2 − Z) × CF × YF × TF × LF`. En bovinos, CI1 = 0,025 y CI2 = 1,7. Z es el tamaño relativo (peso normal / SRW, máximo 1). CF reduce el consumo con condición corporal > 1, TF por calor y LF por lactancia.
  - Ejemplo propio (cálculo, no dato de la fuente): una vaca adulta (Z = 1) de SRW 500 kg da Imax = 0,025 × 500 × 0,7 = 8,75 kg MS/d con forraje de digestibilidad ≥ 80 %.
- **Consumo relativo** = disponibilidad relativa × ingestibilidad relativa.
  - **Ingestibilidad**: `RQ = 1 − CR3 × (CR1 − DMD)`, con CR1 = 0,80 y CR3 = 1,7. Por cada punto de digestibilidad debajo de 80 %, el consumo cae 1,7 puntos. Para C4 se suma el factor SF = 0,16, porque a igual digestibilidad su consumo es mayor.
  - **Disponibilidad**: `RR = 1 − exp(−(1 + CR13·prop)·CR4·HF·ZF·B)` (tasa de ingestión) y `RT = 1 + CR5·exp(−((1 + CR13·prop)·CR6·HF·ZF·B)²)` (tiempo de pastoreo). B es la masa de forraje disponible en kg MS/ha. Bovinos: CR4 ≈ 0,78×10⁻³ ha/kg*, CR5 = 0,6*, CR6 ≈ 0,74×10⁻³*.
  - **Ajuste por altura**: se aplica si la altura difiere de 3 cm por t MS/ha.
  - **Terneros**: el factor ZF les permite alcanzar su consumo potencial con menos forraje.
  - **Rotativo intensivo**: el cálculo se repite 5 veces al día descontando lo consumido y lo pisoteado (100 % de lo consumido).

**Asignación de forraje (vacas lecheras)** (Pérez-Prieto & Delagarde 2013, metaanálisis de 56 trabajos y 97 comparaciones) [S]:

- El consumo de pasto aumenta ~0,13 kg por kg de asignación en asignaciones bajas, ~0,21 en medias y ~0,28 en altas.
- Las curvas exponenciales, cuadráticas o lineales dependen de la altura de referencia de la medición.
- En el trabajo de 2012 de los mismos autores, con asignación constante el consumo sube 1,58 kg MS/d por t de masa pre-pastoreo medida a nivel del suelo.

**Consumo como % del peso vivo** (tablas NRC 1984, Oregon State Extension; los % son cálculo propio a partir de la tabla) [V]:

| Categoría | % PV en MS/d |
|---|---|
| Vacas secas, tercio medio de gestación | 1,66–1,91 % |
| Vacas secas, último tercio | 1,78–2,10 % |
| Vacas lactando (4,5–9 kg leche/d) | 1,83–2,16 % |
| Novillos en crecimiento (225–455 kg, ganancia 0,45–0,7 kg/d) | 1,9–2,3 % |

### D.2 Aplicabilidad a Rotia y recomendación

1. **Revisar los porcentajes actuales.** `CONSUMO_PCT_PV_POR_CATEGORIA` usa 2,8 % para vaca de cría y 3,0 % para ternero. Son altos frente a las tablas NRC: las vacas de cría quedan en 1,7–2,2 %. Con estos valores la demanda queda sobreestimada en ~30 %, lo que genera alertas de déficit falsas y sugiere menos días de ocupación de los reales.
2. **Modelo de consumo propuesto, en 3 capas**:
   1. **Potencial por categoría** con NASEM (SBW^0,75 y la NEm del forraje). La NEm puede salir de una digestibilidad típica por recurso y estación, por ejemplo la DIVMS de 57–70 % de Agnusdei 2001. La conversión de digestibilidad a NEm **no se verificó** en esta investigación y debe tomarse de NASEM.
   2. **Restricción por disponibilidad** con la forma de GrazFeed: `RR × RT` en función de la biomasa disponible B. Así el consumo cae cuando la parcela se acerca al remanente.
   3. **Restricción por calidad** con `RQ = 1 − 1,7 × (0,80 − DMD)`.
3. **Requerimientos.** Para mantenimiento usar 0,077 Mcal × SBW^0,75. Para ganancia de peso, la ecuación de NEg de Zinn/NASEM. Los requerimientos de gestación y lactancia **no se verificaron** en esta investigación [NV] y deben tomarse del texto de NASEM 2016 antes de implementarlos.

### D.3 Limitaciones

- Las ecuaciones NRC y NASEM vienen de animales en confinamiento. En pastoreo, la selectividad y la estructura del canopeo agregan error (Vargas 2025; Wiseman et al. 2022, informe de Nebraska: la ecuación de NASEM no fue precisa para terneros en dietas de forraje) [S].
- La ecuación de vacas tiene sesgo documentado (Gross 2024).
- La asignación de los parámetros CR4, CR5 y CR6 de GrazFeed debe confirmarse en la tabla 2 del PDF original.

### D.4 Referencias

- Vargas J.d.J. et al. (2025). Use of animal performance and gas flux for estimating dry matter intake in growing steers. *Transl. Anim. Sci.* 9:txaf111. https://doi.org/10.1093/tas/txaf111 (https://pmc.ncbi.nlm.nih.gov/articles/PMC12405688/) [V]
- Gross M.A., Holder A.L., Moehlenpah A.N., Freetly H.C., Goad C.L., Beck P.A., DeVuyst E.A., Lalman D.L. (2024). Predicting feed intake in confined beef cows. *Transl. Anim. Sci.* 8:txae001. https://doi.org/10.1093/tas/txae001 [V]
- Proctor J.A. et al. (2024). Utilizing gas flux from automated head chamber systems to estimate dietary energy values for beef cattle fed a finishing diet. *J. Anim. Sci.* 102:skae167. https://doi.org/10.1093/jas/skae167 [V]
- NASEM (2016). *Nutrient Requirements of Beef Cattle*, 8.ª ed. revisada. National Academies Press. https://nap.nationalacademies.org/resource/19014/19014_summary.pdf [no abierto; ecuaciones verificadas vía Vargas 2025 y Proctor 2024]
- Freer M., Moore A.D., Donnelly J.R. (2012). *The GRAZPLAN animal biology model for sheep and cattle and the GrazFeed decision support tool*. CSIRO Plant Industry Technical Paper. https://grazplan.csiro.au/wp-content/uploads/2007/08/TechPaperMay12.pdf (original: *Agricultural Systems* 54:77–126, 1997) [V]
- Pérez-Prieto L.A., Delagarde R. (2013). Meta-analysis of the effect of pasture allowance on pasture intake, milk production, and grazing behavior of dairy cows grazing temperate grasslands. *J. Dairy Sci.* 96:6671–6689. https://doi.org/10.3168/jds.2013-6964 [S]
- Filley S. (2011, revisado en 2024). Basic nutrient requirements of beef cattle. Oregon State University Extension. https://extension.oregonstate.edu/animals-livestock/beef/basic-nutrient-requirements-beef-cattle [V]
- beefnrc (código R, S. Gadberry). https://rdrr.io/github/sgadberry/beefnrc/src/R/growingcattle.R [S]

---

## E. Suelo y ambiente

### E.1 Hallazgos

- **SoilGrids 250 m v2.0 (ISRIC)** [V, catálogo de Earth Engine]:
  - Contenido volumétrico de agua a 10, 33 y 1.500 kPa en seis profundidades (0–5, 5–15, 15–30, 30–60, 60–100 y 100–200 cm).
  - Unidades de 10⁻³ cm³/cm³ (= 1 mm/m). Cuantiles Q0,05, Q0,5 y Q0,95; la incertidumbre se estima como (Q0,95 − Q0,05)/Q0,5.
  - Método de quantile random forest. Licencia CC-BY-4.0.
  - Cita: Turek et al. (2023), *Int. Soil Water Conserv. Res.* 11(2):225–239.
  - El agua útil sale de (θ33 − θ1500) × espesor de cada capa.
- **INTA, cartas de suelo 1:50.000 de Buenos Aires.** Están en formato vectorial con descarga libre (Zenodo) y tienen scripts en GitHub (INTA-Suelos/SuelosBA). Incluyen el **Índice de Productividad** y la capacidad de uso. También están disponibles en el visor GeoINTA [S]. No se verificó que incluyan agua útil por serie.

### E.2 Aplicabilidad

- **TAW por potrero.** En orden de prioridad: (1) dato del usuario o análisis de suelo; (2) serie de suelo de INTA 1:50.000 con parámetros hidráulicos por serie, si existen; (3) SoilGrids (θ33 − θ1500) integrado hasta Zr. Guardar el cuantil para propagar la incertidumbre.
- **Ambientes.** El índice de productividad de INTA puede servir como covariable para escalar la EUR o la tasa de crecimiento potencial por potrero. Es una **hipótesis de diseño sin validación** [NV].
- **Pixel grueso.** SoilGrids (250 m) es más grueso que muchos potreros, así que conviene considerarlo sólo un prior.

### E.3 Referencias

- ISRIC SoilGrids250m 2.0, contenido volumétrico de agua. https://developers.google.com/earth-engine/datasets/catalog/ISRIC_SoilGrids250m_v2_0 [V]
- INTA. Cartas de Suelos de la República Argentina, Provincia de Buenos Aires (Zenodo). https://zenodo.org/records/7837681 [S]
- INTA-Suelos/SuelosBA. https://github.com/INTA-Suelos/SuelosBA [S]

---

## F. Enfoque de modelado predictivo

### F.1 Hallazgos

- **Modelo mecanístico operativo (Irlanda).** El Moorepark St Gilles Grass Growth model (MoSt GG) es un modelo dinámico diario por potrero. Su error de predicción (RMSPE) fue **505 kg MS/ha por medición** y **321 kg MS/ha promediado por semana del año**. Desde 2019 predice el crecimiento en 40 campos vía PastureBase Ireland. Teagasc remarca que **la tendencia (sube o baja contra la semana anterior) importa más que el número** (Ruelle, Hennessy & Delaby 2018) [S].
- **Aprendizaje automático con satélite.** Con datos de plato del propio campo, Pasture.io pasó de MAE 498 a 293 kg MS/ha. La ganancia se estabilizó con **2 semanas de datos por mes (~10 % del área cada quince días)** (Correa-Luna 2024) [V]. El aumento de datos con interpolación y el entrenamiento progresivo redujeron el error ~30 % (Azubuike 2025) [V].
- **Validación de proveedores comerciales.** Cibo Labs, en informes a MLA, reporta R² > 0,9 y error mediano < 250 kg/ha; en otra presentación, error mediano < 200 kg/ha y R² 0,85 en ~2.000 sitios. Un artículo con coautor de Cibo reporta RMSE 903 kg MS/ha de materia seca total en pie. Son métricas no comparables y en su mayoría autoinformadas [S].
- **Asimilación de datos.** Las tres vías clásicas para integrar teledetección en modelos de cultivo son: (1) reemplazar variables de estado como IAF o biomasa por la observación; (2) recalibrar parámetros; (3) actualizar el estado cuando llega una observación (filtro de Kalman o EnKF). Con EnKF asimilando IAF, el RMSE del rendimiento de trigo bajó 53 %. Hay casos de asimilación de NDVI de Sentinel-2 y Landsat en pastizales con enfoque de ensamble [S]. No se encontró un caso publicado de ModVege con EnKF sobre Sentinel-2 en pasturas.
- **Validación.** Los buenos ejemplos estratifican por campo o potrero (80:20) y hacen validación externa en campos no vistos, donde los R² caen a 0,41–0,48 (Azubuike 2025) [V]. Correa-Luna (2024) descompone el error en tendencia central, pendiente y aleatorio [V].

### F.2 Recomendación para Rotia (arquitectura híbrida)

1. **Estado por potrero.** Biomasa B y su varianza σ².
2. **Pronóstico diario.** `B(t+1) = B(t) + TC(t) − consumo(t) − senescencia(t)`, con TC del motor B (APAR × EUR, más f(T) y Ks en la proyección) y consumo del motor D con la restricción de disponibilidad. La varianza crece cada día sin observación. Los ritmos de crecimiento de la varianza son **heurísticas de diseño** a calibrar.
3. **Actualización con observaciones**, ponderando por la confianza de cada fuente:
   - **Imagen válida**: convertir NDVI o NDRE a biomasa, con una varianza de observación que crece por encima de ~3000 kg MS/ha (saturación), y hacer la actualización tipo Kalman `B ← B + K·(B_obs − B)` con `K = σ²/(σ² + σ_obs²)`. Para σ_obs, el RMSE de la literatura es de ~300–450 kg MS/ha [V], más alto en el tercil alto.
   - **Medición de campo** (regla, plato o aforo): σ_obs menor, porque la calibración del plato tiene RMSE ~430–500 kg MS/ha contra cortes [V], pero es representativa del potrero.
   - **Registro de entrada o salida de hacienda**: reinicio parcial del estado (al salir, B ≈ remanente observado o estimado).
4. **Calibración local.** Con cada medición de campo, actualizar por potrero un factor multiplicativo de EUR o un sesgo de la curva NDVI→biomasa, con un suavizado exponencial (heurística). Esto replica el "entrenamiento local" que la literatura muestra que es clave.
5. **Métricas a registrar**: MAE, RMSE y sesgo por recurso y estación; validación temporal (entrenar hasta t, evaluar en t+1…) y dejando un campo fuera. Mostrar al productor la **tendencia** y un **rango**, no sólo un número puntual, en línea con lo que observa Teagasc.

### F.3 Referencias

- Ruelle E., Hennessy D., Delaby L. (2018). Development of the Moorepark St Gilles grass growth model (MoSt GG model). *European Journal of Agronomy*. https://research.ucc.ie/en/publications/development-of-the-moorepark-st-gilles-grass-growth-model-most-gg/ [S]
- Hennessy D. (2018). Precision Grazing (Teagasc). https://teagasc.ie/wp-content/uploads/media/website/publications/2018/6334_Precision_Grazing_Deirdre_Hennessy_AGRIP.pdf [S]
- MLA. Cibo Labs: satellite-assisted forage budgeting (2021). https://mla.com.au/research-and-development/reports/2021/cibo-labs--satellite-assisted-forage-budgeting ; informe final 2024: https://www.mla.com.au/contentassets/9d148c6d96b344de8cff0ab0ac6b2c6a/p.psh.1286-cibo-finalreport_feb2024_final.pdf [S]
- Asimilación de NDVI de Sentinel-2 y Landsat 8 en un modelo de superficie y vegetación (Cerdeña). https://iris.unica.it/retrieve/106b08d9-484c-41e5-a833-ad9d1129847d/ [S]
- Correa-Luna 2024 y Azubuike 2025, ver A.5. [V]

---

## G. Benchmark de productos

| Producto | Lo verificado | Fuente |
|---|---|---|
| **Pasture.io** | Combina lecturas de pasto, curva de cobertura por potrero (feed wedge), planes de pastoreo y registros; el planificador muestra pasto, suplemento, asignación y ración con totales diarios; reportes de rotación. Usa PlanetScope (3–4 m, revisita mediana de ~30 h) y Sentinel-2; mejora mucho con datos de plato locales | pasture.io/features [S]; Correa-Luna 2024 [V] |
| **MaiaGrazing** | Planes de rotación, seguimiento de descansos, comparación de carga contra receptividad, presupuesto forrajero, gráficos de pastoreo, escenarios de lluvia y puntos de decisión críticos, reportes de stock y margen bruto | maiagrazing.com/features [S] |
| **PastureMap** | Pronóstico estacional y escenarios, cálculo de carga y receptividad, seguimiento de potreros y hacienda, planificación de rotaciones y movimientos; gráfico de pastoreo (pago, según una reseña de 2019) | USDA Climate Hubs [S]; The Pastoralist [S] |
| **AgriWebb** | Mapas con disponibilidad de pasto, presión de pastoreo y **días restantes** por potrero; herramientas de rotación | agriwebb.com [S] |
| **FarmIQ** | Sólo se confirmó que tiene módulos de planificación de potreros y pastoreo | [S, débil] |
| **Farmote** | Sin resultados verificables | [NV] |
| **PastureBase Ireland** | Base nacional de mediciones con predicción de crecimiento (MoSt GG) en 40 campos | Teagasc [S] |
| **LART / MAGyP (Argentina)** | Productividad mensual por lote y recurso (MODIS), con series desde 2000 | MAGyP [V]; Grigera 2007 [S] |

**Lo que más valoran los productores, según los estudios encontrados** [S]:

- **Barreras a la adopción**:
  - En Bélgica (61 tambos), las herramientas de manejo de pasturas fueron las menos usadas, aunque eran las que más interés despertaban, por costo y tiempo.
  - En Irlanda, las barreras fueron el esfuerzo percibido, la falta de habilidad y la incertidumbre sobre el valor.
  - En Tasmania, la poca precisión de los datos y los cálculos complejos.
  - En NZ se pidió integrar la captura en el potrero con devolución en tiempo real, en herramientas flexibles.
- **Lo que valoraron los usuarios del LART**: las comparaciones entre potreros y la caída de producción con la edad de la pastura, para planificar rotaciones (informe del proyecto citado en la búsqueda).

**Implicancias para Rotia**: las funciones de mayor valor percibido son (1) los **días restantes** por potrero y en el campo (AgriWebb); (2) la curva de cobertura y el presupuesto forrajero con escenarios de lluvia (Pasture.io, MaiaGrazing); (3) la **captura mínima de datos** con valor inmediato; (4) la comparación entre potreros. Esto respalda el enfoque de asimilación (F.2): pocos datos de campo bien usados mejoran mucho la precisión.

Referencias de G:

- https://pasture.io/features
- https://maiagrazing.com/features
- https://www.climatehubs.usda.gov/hubs/southeast/tools/pasturemap
- https://thepastoralist.squarespace.com/home/2019/2/8/grazing-and-cattle-management-software-a-review-of-pasturemap
- https://www.agriwebb.com/us/solutions/grazing-management/
- https://popups.uliege.be/1780-4507/index.php?id=19928 (Bélgica)
- https://agris.fao.org/search/en/records/65dfd1c04c5aef494fe5af4a (Irlanda)
- https://www.publish.csiro.au/AN/AN18321 (Tasmania)

---

## Resumen de solidez de la evidencia

| Tema | Solidez | Comentario |
|---|---|---|
| A. Saturación del NDVI y máscara SCL | **Alta** | Saturación ~0,80 / ~3 t MS/ha; clases SCL oficiales; bug en el evalscript actual |
| A. Regresión NDVI→kg MS/ha local | **Débil** | No hay ecuación pampeana con Sentinel-2 |
| B. Enfoque APAR × EUR y fPAR(SR) | **Alta** | Grigera, LART, Oyarzabal, Ortega |
| B. Valores de EUR por recurso y estación | **Media-baja** | Muy variable; hasta 60 % de error con un promedio |
| B. Tasas mensuales del SE bonaerense | **Media** | Picos y mínimos verificados; curvas mes a mes sólo en figuras |
| B. Temperatura C4 / campo natural | **Débil** | Póster y estudios de órganos |
| C. Remanentes por recurso | **Media-baja** | Verificados sólo por fragmentos; campo natural sin dato |
| C. Eficiencia de pastoreo | **Débil / sin evidencia** | — |
| D. Ecuaciones NASEM/NRC y GrazFeed | **Alta** (ecuaciones) / media (aplicación en pastoreo) | Requerimientos de gestación y lactancia sin verificar |
| E. Suelo | **Media** | Fuentes de datos claras; falta validar su uso |
| F. Asimilación aplicada a pasturas | **Media-baja** | Principios claros; pocos casos en pasturas |
| G. Benchmark | **Media** | Basado en páginas de producto |
