/**
 * Constantes agronómicas del motor de reglas (Bloque D).
 *
 * IMPORTANTE: casi todos estos valores son PUNTOS DE PARTIDA PROVISORIOS
 * (literatura / rangos INTA-like), no calibraciones de campo. Están pensados
 * para ajustarse sin tocar la lógica de los motores. Marcar como "calibrable"
 * lo que se espera validar con datos propios acumulados.
 */

/** Hemisferio sur — claves usadas en tasas y curvas NDVI→biomasa. */
export const ESTACION_KEYS = ["verano", "otonio", "invierno", "primavera"];

/**
 * NDVI de suelo desnudo / máximo teórico.
 * Calibrable por región y tipo de suelo (literatura ~0.15–0.20 / ~0.85–0.90).
 */
export const NDVI_SUELO_DESNUDO = 0.18;
export const NDVI_MAX_TEORICO = 0.88;

/**
 * Curva saturación NDVI→biomasa: k más alto ≈ más lineal en el rango bajo-medio.
 * Calibrable por estación.
 */
export const K_POR_ESTACION = {
  primavera: 2.4,
  verano: 2.2,
  otonio: 1.7,
  invierno: 1.4,
};

/**
 * Biomasa (kg MS/ha) en extremos de la curva.
 * A futuro se podrá sobreescribir por campo/tipo de pastura (calibración terreno).
 */
export const BIOMASA_MIN_KG_MS_HA = 200;
export const BIOMASA_MAX_KG_MS_HA = 4000;

/**
 * Remanente post-pastoreo objetivo, en kg MS/ha (medido desde el ras del suelo).
 * Fuente: INTA/CONICET Balcarce — rango recomendado 1500-2000 kg MS/ha para
 * pasturas templadas mixtas (festuca, raigrás, agropiro, alfalfa y mezclas).
 * Se toma el piso del rango como default conservador. Ajustable a futuro si
 * se carga tipo de pastura específico por potrero (pastoreos intensivos de
 * recría en la misma fuente usan remanentes más bajos, 800-1200, pero no
 * como default general).
 */
export const BIOMASA_REMANENTE_OBJETIVO_KG_MS_HA = 1500;

/**
 * Consumo diario por categoría de eventos (`eventos.categoria`).
 * % peso vivo en MS/día × peso de referencia (kg).
 * Calibrable — supuestos de partida sin validación local.
 */
export const PESO_VIVO_REF_KG = {
  vaca_cria: 450,
  vaca_invernada: 420,
  novillo: 380,
  vaquillona: 350,
  ternero: 180,
  toro: 700,
};

/** % PV en MS/día — calibrable. */
export const CONSUMO_PCT_PV_POR_CATEGORIA = {
  vaca_cria: 0.028, // ~2.8% (mix mantenimiento/lactancia)
  vaca_invernada: 0.025,
  novillo: 0.027,
  vaquillona: 0.026,
  ternero: 0.03,
  toro: 0.022,
};

/**
 * kg MS/animal/día derivados (ref × %). Se pueden editar directo si se prefiere
 * fijar el consumo sin pasar por % PV.
 */
export const CONSUMO_KG_MS_DIA_POR_CATEGORIA = Object.fromEntries(
  Object.keys(PESO_VIVO_REF_KG).map((id) => {
    const kg =
      PESO_VIVO_REF_KG[id] * (CONSUMO_PCT_PV_POR_CATEGORIA[id] ?? 0.025);
    return [id, Math.round(kg * 10) / 10];
  }),
);

/** Fallback si no hay categoría (kg MS/EV/día aprox.). */
export const CONSUMO_KG_MS_DIA_FALLBACK = 11;

/**
 * Tasa potencial de crecimiento (kg MS/ha/día) por mes 0–11 (ene=0).
 * Calibrable — orden de magnitud pastoril templado hemisferio sur.
 */
export const TASA_POTENCIAL_KG_MS_HA_DIA_POR_MES = [
  25, // ene
  22, // feb
  18, // mar
  12, // abr
  8, // may
  5, // jun
  5, // jul
  8, // ago
  15, // sep
  22, // oct
  28, // nov
  28, // dic
];

/**
 * Temperatura base / óptima (°C) para factor de crecimiento.
 * Aproximaciones razonables sin validación específica.
 */
export const TEMP_BASE_CRECIMIENTO_C = 5;
export const TEMP_OPTIMA_CRECIMIENTO_C = 22;

/**
 * Lluvia acumulada 14d (mm) que se considera “óptima” para factor = 1.
 * Calibrable.
 */
export const LLUVIA_REFERENCIA_OPTIMA_14D_MM = 40;

/** Horizonte de proyección del balance de plataforma (días). */
export const BALANCE_HORIZONTE_DIAS = 16;

/** Umbral de alerta: balance diario proyectado negativo (kg MS/día). */
export const BALANCE_ALERTA_UMBRAL_KG_MS_DIA = 0;
