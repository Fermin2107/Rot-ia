/**
 * Motor 2 — Predicción de crecimiento (kg MS/ha/día).
 *
 * Modelo de eficiencia de uso de la radiación (Monteith):
 *   crecimiento = RUE · PAR · fAPAR · fT · fW · fSen
 *   PAR (MJ/m²/d) = 0.48 · radiación global
 *   RUE g MS/MJ → ×10 para pasar g/m² a kg/ha
 * fAPAR se deriva del NDVI observado o, en la simulación, de la biomasa simulada;
 * fT es una respuesta trapezoidal a temperatura, fW viene del balance hídrico
 * y fSen frena la acumulación neta por senescencia cerca del techo de biomasa.
 *
 * Si no hay radiación (clima incompleto) cae a la tasa potencial mensual.
 */

import { mesDe } from "./fechas";

export const FRACCION_PAR = 0.48;

/** Kc de pastura activa ≈ 1 según FAO-56 (no verificado en el informe): provisorio. */
export const KC_PASTURA = 0.95;

/** p de FAO-56 (tabla 22): fracción del agua útil que se agota sin estrés. Pastura 0,60 [V]. */
export const P_AGOTAMIENTO = 0.6;

/** Agua útil por defecto (mm) si el campo no cargó suelo. */
export const AGUA_UTIL_DEFAULT_MM = 120;

/**
 * Fallback sin radiación: tasa mensual ene..dic (kg MS/ha/d) de pastura mejorada.
 * Sólo el pico (~90 oct–nov) y el mínimo invernal (5–10) están verificados
 * (Agnusdei 2001 [V]); los meses intermedios son interpolación provisoria.
 */
export const TASA_POTENCIAL_MENSUAL = [45, 40, 38, 28, 15, 8, 7, 14, 40, 80, 85, 60];

const clamp01 = (x) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

export function factorTemperatura(t, { tBase, tOpt1, tOpt2, tMax }) {
  if (t == null || !Number.isFinite(t)) return null;
  if (t <= tBase || t >= tMax) return 0;
  if (t < tOpt1) return (t - tBase) / (tOpt1 - tBase);
  if (t <= tOpt2) return 1;
  return (tMax - t) / (tMax - tOpt2);
}

/** fPAR desde NDVI: SR = (1+N)/(1−N); (SR − 1,55)/(11,62 − 1,55), tope 0,95 (Oyarzabal 2011 [V]). */
export function fAparDesdeNdvi(ndvi) {
  if (ndvi == null || !Number.isFinite(ndvi) || ndvi >= 1) return null;
  const sr = (1 + ndvi) / (1 - ndvi);
  return Math.min(0.95, Math.max(0, (sr - 1.55) / (11.62 - 1.55)));
}

/**
 * fAPAR desde la biomasa simulada (supuesto provisorio): saturación exponencial
 * sobre la biomasa por encima de una base de tallos/material muerto.
 * ≈0.6 con remanente típico (1500 kg MS/ha), ≈0.83 con 2800.
 */
export const BIOMASA_BASE_FAPAR = 300;
export const BIOMASA_ESCALA_FAPAR = 1200;
export function fAparDesdeBiomasa(biomasa) {
  if (biomasa == null || !Number.isFinite(biomasa)) return null;
  return 0.95 * (1 - Math.exp(-Math.max(0, biomasa - BIOMASA_BASE_FAPAR) / BIOMASA_ESCALA_FAPAR));
}

export function factorSenescencia(biomasa, recurso) {
  if (biomasa == null) return 1;
  const { entradaKgHa, biomasaMaxKgHa } = recurso;
  if (biomasa <= entradaKgHa) return 1;
  return clamp01((biomasaMaxKgHa - biomasa) / (biomasaMaxKgHa - entradaKgHa));
}

/**
 * Balance hídrico diario tipo "balde" (FAO-56 simplificado).
 * @param {number} aguaMm agua útil al inicio del día
 * @param {{ lluviaMm: number, et0Mm: number }} dia
 * @param {number} capacidadMm agua útil máxima del perfil
 * @returns {{ aguaMm: number, ks: number, etrMm: number, excesoMm: number }}
 */
export function pasoBalanceHidrico(aguaMm, dia, capacidadMm = AGUA_UTIL_DEFAULT_MM) {
  // Estrés cuando el agotamiento supera p·TAW, es decir agua relativa < 1 − p.
  const umbral = 1 - P_AGOTAMIENTO;
  const rel = capacidadMm > 0 ? aguaMm / capacidadMm : 0;
  const ks = rel >= umbral ? 1 : clamp01(rel / umbral);
  const etc = Math.max(0, Number(dia.et0Mm) || 0) * KC_PASTURA;
  const etr = Math.min(aguaMm, etc * ks);
  let agua = aguaMm - etr + Math.max(0, Number(dia.lluviaMm) || 0);
  let exceso = 0;
  if (agua > capacidadMm) {
    exceso = agua - capacidadMm;
    agua = capacidadMm;
  }
  return { aguaMm: agua, ks, etrMm: etr, excesoMm: exceso };
}

/**
 * Corre el balance sobre una serie y devuelve el estado final y el ks diario.
 * Arranca a mitad de capacidad: con ≥60 días de historia el arranque pesa poco.
 */
export function correrBalanceHidrico(serie, capacidadMm = AGUA_UTIL_DEFAULT_MM, aguaInicialMm = null) {
  let agua = aguaInicialMm ?? capacidadMm * 0.5;
  const porDia = [];
  for (const d of serie) {
    if (d.et0Mm == null) {
      porDia.push({ fecha: d.fecha, aguaMm: agua, ks: null });
      continue;
    }
    const r = pasoBalanceHidrico(agua, d, capacidadMm);
    agua = r.aguaMm;
    porDia.push({ fecha: d.fecha, aguaMm: agua, ks: r.ks });
  }
  return { aguaMm: agua, aguaRelativa: capacidadMm > 0 ? agua / capacidadMm : null, porDia };
}

/**
 * Tasa de crecimiento de un día.
 * @param {{
 *   fecha: string,
 *   recurso: object,
 *   clima?: { radiacionMJ?: number|null, tempMedia?: number|null } | null,
 *   ks?: number | null,           // factor hídrico 0–1
 *   biomasa?: number | null,      // kg MS/ha actuales (para fAPAR y senescencia)
 *   ndvi?: number | null,         // si se observó, prevalece sobre la reconstrucción
 *   factorSitio?: number,         // calibración por potrero/campo (1 = sin ajuste)
 * }} p
 * @returns {{ kgHaDia: number, metodo: "rue"|"tabla", factores: object }}
 */
export function crecimientoDiario(p) {
  const { recurso, clima, fecha } = p;
  const fSitio = Number.isFinite(p.factorSitio) ? p.factorSitio : 1;
  const fApar = fAparDesdeNdvi(p.ndvi) ?? fAparDesdeBiomasa(p.biomasa) ?? 0.6;
  const fT = factorTemperatura(clima?.tempMedia, recurso.temperatura);
  const fW = p.ks != null && Number.isFinite(p.ks) ? p.ks : 1;
  const fSen = factorSenescencia(p.biomasa, recurso);

  const rad = clima?.radiacionMJ;
  if (rad != null && Number.isFinite(rad) && fT != null) {
    const par = FRACCION_PAR * rad;
    const g = recurso.rue * par * fApar * fT * fW * fSen * fSitio;
    return {
      kgHaDia: Math.max(0, g * 10),
      metodo: "rue",
      factores: { par, fApar, fT, fW, fSen, fSitio },
    };
  }

  // La tabla mensual ya incorpora el efecto estacional de temperatura: no aplicar fT.
  const pot = TASA_POTENCIAL_MENSUAL[mesDe(fecha)] ?? 15;
  const g = pot * fW * fSen * fSitio;
  return {
    kgHaDia: Math.max(0, g),
    metodo: "tabla",
    factores: { fT, fW, fSen, fSitio },
  };
}
