/**
 * Estimación NDVI → biomasa (kg MS/ha) con curva saturada.
 * Coeficientes en constants/agronomia.js (calibrables).
 */

import {
  BIOMASA_MAX_KG_MS_HA,
  BIOMASA_MIN_KG_MS_HA,
  K_POR_ESTACION,
  NDVI_MAX_TEORICO,
  NDVI_SUELO_DESNUDO,
} from "../constants";
import { getEpocaActual } from "./motorCalibracion";

/**
 * @param {number} ndvi
 * @param {{
 *   estacion?: string,
 *   biomasaMin?: number,
 *   biomasaMax?: number,
 *   k?: number,
 *   ndviSuelo?: number,
 *   ndviMax?: number,
 * }} [opts] — overrides futuros por campo/tipo de pastura
 * @returns {number | null} kg MS/ha estimados
 */
export function estimarBiomasaKgMsHa(ndvi, opts = {}) {
  if (ndvi == null || !Number.isFinite(Number(ndvi))) return null;
  const n = Math.min(1, Math.max(-1, Number(ndvi)));

  const estacion = opts.estacion ?? getEpocaActual();
  const k =
    opts.k ??
    K_POR_ESTACION[estacion] ??
    K_POR_ESTACION.primavera;
  const biomasaMin = opts.biomasaMin ?? BIOMASA_MIN_KG_MS_HA;
  const biomasaMax = opts.biomasaMax ?? BIOMASA_MAX_KG_MS_HA;
  const ndviSuelo = opts.ndviSuelo ?? NDVI_SUELO_DESNUDO;
  const ndviMax = opts.ndviMax ?? NDVI_MAX_TEORICO;

  const denom = ndviMax - ndviSuelo;
  if (!(denom > 0)) return biomasaMin;

  const ndviAjustado = Math.min(1, Math.max(0, (n - ndviSuelo) / denom));
  // biomasa = min + (max-min) * (1 - e^(-k * ndviAjustado))
  const frac = 1 - Math.exp(-k * ndviAjustado);
  const kg = biomasaMin + (biomasaMax - biomasaMin) * frac;
  return Math.round(kg);
}

/**
 * Biomasa utilizable (tras coeficiente de utilización) en kg MS del potrero.
 * @param {number | null} biomasaKgHa
 * @param {number | null} areaHa
 * @param {number} coefUtil
 */
export function biomasaUtilizablePotrero(biomasaKgHa, areaHa, coefUtil) {
  if (
    biomasaKgHa == null ||
    !Number.isFinite(biomasaKgHa) ||
    areaHa == null ||
    !Number.isFinite(areaHa) ||
    areaHa <= 0
  ) {
    return null;
  }
  const c = Number.isFinite(coefUtil) ? coefUtil : 0.7;
  return biomasaKgHa * areaHa * c;
}
