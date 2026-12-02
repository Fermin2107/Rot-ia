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

import { alturaAKgMsHa } from "./recursos";

/**
 * Curva NDVI→biomasa saturada. No hay regresión publicada para Sentinel-2 en la
 * pampa: se usa una forma exponencial que satura ~3.000 kg MS/ha con NDVI ≈ 0,80
 * (Azubuike 2025 [V]). Es un prior: las mediciones de campo la corrigen.
 */
export const NDVI_SUELO = 0.18;
export const NDVI_MAX = 0.88;
export const BIOMASA_MIN = 200;
export const NDVI_ASINTOTA_KG = 3300;
export const NDVI_K = 2.6;

/** Por encima de este NDVI (o ~2.800 kg) la estimación está saturada. */
export const NDVI_SATURACION = 0.75;
export const BIOMASA_SATURACION = 2800;

/** Error típico NDVI solo: RMSE 439 kg MS/ha (Azubuike 2025 [V]). */
export const SIGMA_SATELITE_KG = 440;

/** Coeficiente de variación por método de medición a campo (supuestos de diseño [NV]). */
export const CV_METODO = {
  corte: 0.1,
  plato: 0.15,
  regla: 0.2,
  visual: 0.3,
};

export function ndviABiomasa(ndvi) {
  if (ndvi == null || !Number.isFinite(Number(ndvi))) return null;
  const x = Math.min(1, Math.max(0, (Number(ndvi) - NDVI_SUELO) / (NDVI_MAX - NDVI_SUELO)));
  return BIOMASA_MIN + (NDVI_ASINTOTA_KG - BIOMASA_MIN) * (1 - Math.exp(-NDVI_K * x));
}

/** Inversa de la curva: NDVI esperado para una biomasa dada. */
export function biomasaANdvi(biomasa) {
  if (biomasa == null || !Number.isFinite(biomasa)) return null;
  const frac = Math.min(0.999, Math.max(0, (biomasa - BIOMASA_MIN) / (NDVI_ASINTOTA_KG - BIOMASA_MIN)));
  const x = -Math.log(1 - frac) / NDVI_K;
  return NDVI_SUELO + Math.min(1, x) * (NDVI_MAX - NDVI_SUELO);
}

/**
 * Observación satelital → kg MS/ha con incertidumbre.
 * @param {{ ndvi: number, fecha: string, nPixeles?: number|null, heredado?: boolean }} obs
 */
export function observacionSatelital(obs) {
  const kg = ndviABiomasa(obs.ndvi);
  if (kg == null) return null;
  let sigma = SIGMA_SATELITE_KG;
  const motivos = [];
  const saturado = obs.ndvi >= NDVI_SATURACION || kg >= BIOMASA_SATURACION;
  if (saturado) {
    sigma += 250;
    motivos.push("pasto alto: el satélite deja de distinguir por encima de ~3.000 kg MS/ha");
  }
  if (obs.nPixeles != null && obs.nPixeles < 8) {
    sigma += 150;
    motivos.push(`pocos píxeles limpios (${obs.nPixeles})`);
  }
  if (obs.fraccionValida != null && obs.fraccionValida < 0.8) {
    sigma += 150;
    motivos.push(`imagen con ${Math.round((1 - obs.fraccionValida) * 100)}% del potrero tapado`);
  }
  if (obs.heredado) {
    sigma += 200;
    motivos.push("valor heredado del potrero completo");
  }
  return { fecha: obs.fecha, kgMsHa: kg, sigma, fuente: "satelite", motivos, saturado };
}

/**
 * Medición de campo → kg MS/ha.
 * @param {{ fecha: string, metodo: string, kgMsHa?: number|null, alturaCm?: number|null }} m
 */
export function observacionMedicion(m, recurso) {
  let kg = m.kgMsHa != null && Number.isFinite(Number(m.kgMsHa)) ? Number(m.kgMsHa) : null;
  if (kg == null && m.alturaCm != null && Number.isFinite(Number(m.alturaCm))) {
    kg = alturaAKgMsHa(Number(m.alturaCm), recurso);
  }
  if (kg == null || kg < 0) return null;
  const cv = CV_METODO[m.metodo] ?? CV_METODO.visual;
  return { fecha: m.fecha, kgMsHa: kg, sigma: Math.max(80, kg * cv), fuente: m.metodo, motivos: [] };
}

/**
 * Error relativo del crecimiento y del consumo simulados. Son errores
 * sistemáticos (parámetros sin calibrar), así que crecen con el acumulado desde
 * la última observación y no como ruido diario independiente. Supuestos [NV].
 */
export const CV_CRECIMIENTO_ACUM = 0.35;
export const CV_CONSUMO_ACUM = 0.2;

export function estadoInicial(obs) {
  const P = obs.sigma ** 2;
  return { x: obs.kgMsHa, P, Pbase: P, G: 0, D: 0 };
}

/** Paso de predicción: el estado avanza con crecimiento y consumo; la varianza crece. */
export function predecir(estado, crecimientoKgHa, desaparicionKgHa) {
  const x = Math.max(BIOMASA_MIN, estado.x + crecimientoKgHa - desaparicionKgHa);
  const G = (estado.G ?? 0) + crecimientoKgHa;
  const D = (estado.D ?? 0) + desaparicionKgHa;
  const Pbase = estado.Pbase ?? estado.P;
  const P = Pbase + (CV_CRECIMIENTO_ACUM * G) ** 2 + (CV_CONSUMO_ACUM * D) ** 2 + 25;
  return { x, P: Math.max(P, estado.P), Pbase, G, D };
}

/**
 * Paso de corrección con una observación (kgMsHa, sigma). Una lectura satelital
 * saturada sólo dice "hay al menos ~X": si el estado ya está por encima no lo baja.
 */
export function corregir(estado, obs) {
  if (obs.saturado && estado.x >= obs.kgMsHa) return { ...estado, ganancia: 0 };
  const R = obs.sigma ** 2;
  const K = estado.P / (estado.P + R);
  const P = (1 - K) * estado.P;
  return { x: estado.x + K * (obs.kgMsHa - estado.x), P, Pbase: P, G: 0, D: 0, ganancia: K };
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
