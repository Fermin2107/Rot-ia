/**
 * Motor 1 — Estimación de biomasa (kg MS/ha, a ras del suelo).
 *
 * 1. Observaciones: satélite (NDVI → curva saturada) y mediciones de campo
 *    (corte, plato, regla, visual) se convierten a kg MS/ha con un desvío
 *    estándar propio de cada método.
 * 2. Asimilación: un filtro de Kalman 1D propaga el estado día a día con el
 *    modelo de crecimiento y el consumo, y lo corrige cada vez que llega una
 *    observación, ponderando por la incertidumbre de cada fuente.
 */

import { estacionDe } from "./fechas";

export const NDVI_SUELO = 0.18;
export const NDVI_MAX = 0.88;
export const BIOMASA_MIN = 200;
/** Curvatura de la saturación por estación (k alto ≈ más lineal en NDVI bajo/medio). */
export const K_ESTACION = { primavera: 2.4, verano: 2.2, otonio: 1.7, invierno: 1.4 };

/** NDVI por encima del cual la relación con biomasa satura (más incertidumbre). */
export const NDVI_SATURACION = 0.75;

/** Coeficiente de variación por método de observación (provisorios, ver docs). */
export const CV_METODO = {
  corte: 0.1,
  plato: 0.15,
  regla: 0.2,
  visual: 0.3,
  satelite: 0.3,
};

function kDe(fecha) {
  return K_ESTACION[estacionDe(fecha)] ?? K_ESTACION.primavera;
}

export function ndviABiomasa(ndvi, recurso, fecha) {
  if (ndvi == null || !Number.isFinite(Number(ndvi))) return null;
  const x = Math.min(1, Math.max(0, (Number(ndvi) - NDVI_SUELO) / (NDVI_MAX - NDVI_SUELO)));
  const k = kDe(fecha);
  const frac = 1 - Math.exp(-k * x);
  return BIOMASA_MIN + (recurso.biomasaMaxKgHa - BIOMASA_MIN) * frac;
}

/** Inversa de la curva: NDVI esperado para una biomasa dada. */
export function biomasaANdvi(biomasa, recurso, fecha = "2000-10-01") {
  if (biomasa == null || !Number.isFinite(biomasa)) return null;
  const span = recurso.biomasaMaxKgHa - BIOMASA_MIN;
  const frac = Math.min(0.999, Math.max(0, (biomasa - BIOMASA_MIN) / span));
  const x = -Math.log(1 - frac) / kDe(fecha);
  return NDVI_SUELO + Math.min(1, x) * (NDVI_MAX - NDVI_SUELO);
}

/**
 * Observación satelital → kg MS/ha con incertidumbre.
 * @param {{ ndvi: number, fecha: string, nPixeles?: number|null, heredado?: boolean }} obs
 */
export function observacionSatelital(obs, recurso) {
  const kg = ndviABiomasa(obs.ndvi, recurso, obs.fecha);
  if (kg == null) return null;
  let cv = CV_METODO.satelite;
  const motivos = [];
  if (obs.ndvi >= NDVI_SATURACION) {
    cv += 0.15;
    motivos.push("NDVI alto: el índice satura y subestima biomasas altas");
  }
  if (obs.nPixeles != null && obs.nPixeles < 8) {
    cv += 0.1;
    motivos.push(`pocos píxeles limpios (${obs.nPixeles})`);
  }
  if (obs.heredado) {
    cv += 0.15;
    motivos.push("valor heredado del potrero completo");
  }
  return { fecha: obs.fecha, kgMsHa: kg, sigma: kg * cv, fuente: "satelite", motivos };
}

/**
 * Medición de campo → kg MS/ha.
 * @param {{ fecha: string, metodo: string, kgMsHa?: number|null, alturaCm?: number|null }} m
 */
export function observacionMedicion(m, recurso) {
  let kg = m.kgMsHa != null && Number.isFinite(Number(m.kgMsHa)) ? Number(m.kgMsHa) : null;
  if (kg == null && m.alturaCm != null && Number.isFinite(Number(m.alturaCm))) {
    kg = Number(m.alturaCm) * recurso.kgMsPorCm;
  }
  if (kg == null || kg < 0) return null;
  const cv = CV_METODO[m.metodo] ?? CV_METODO.visual;
  return { fecha: m.fecha, kgMsHa: kg, sigma: Math.max(80, kg * cv), fuente: m.metodo, motivos: [] };
}

/** Paso de predicción: el estado avanza con crecimiento y consumo; la varianza crece. */
export function predecir(estado, crecimientoKgHa, desaparicionKgHa) {
  const x = Math.max(BIOMASA_MIN, estado.x + crecimientoKgHa - desaparicionKgHa);
  const q = (0.25 * crecimientoKgHa + 5) ** 2 + (0.15 * desaparicionKgHa) ** 2;
  return { x, P: estado.P + q };
}

/** Paso de corrección con una observación (kgMsHa, sigma). */
export function corregir(estado, obs) {
  const R = obs.sigma ** 2;
  const K = estado.P / (estado.P + R);
  return { x: estado.x + K * (obs.kgMsHa - estado.x), P: (1 - K) * estado.P, ganancia: K };
}

/** Intervalo predictivo ~80% (±1.28σ) acotado a valores físicos. */
export function intervalo(estado) {
  const s = Math.sqrt(Math.max(0, estado.P));
  return {
    p10: Math.max(BIOMASA_MIN, estado.x - 1.28 * s),
    p90: estado.x + 1.28 * s,
    sigma: s,
  };
}
