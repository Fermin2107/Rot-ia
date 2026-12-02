/**
 * Motores 1+2+3 combinados por potrero: estado actual de biomasa (con
 * incertidumbre), disponibilidad aprovechable y crecimiento esperado.
 *
 * Reconstruye la historia reciente día a día: parte de la observación más
 * antigua dentro de la ventana, simula crecimiento (clima real) y consumo
 * (hacienda que estuvo en el potrero según los movimientos), y corrige con
 * cada observación satelital o medición de campo.
 */

import { sumarDias, diasEntre, isoDia } from "./fechas";
import { aplicarCorreccion } from "./calibracion";
import { crecimientoDiario, AGUA_UTIL_DEFAULT_MM } from "./crecimiento";
import {
  observacionMedicion,
  observacionSatelital,
  predecir,
  corregir,
  intervalo,
  estadoInicial,
  BIOMASA_MIN,
} from "./biomasa";

export const VENTANA_RECONSTRUCCION_DIAS = 90;

/**
 * @param {{
 *   hoy: string,
 *   recurso: object,
 *   areaHa: number,
 *   observacionesNdvi?: Array<{ fecha: string, ndvi: number, nPixeles?: number, heredado?: boolean }>,
 *   mediciones?: Array<{ fecha: string, metodo: string, kgMsHa?: number, alturaCm?: number }>,
 *   climaPorDia?: Record<string, { radiacionMJ?: number, tempMedia?: number }>,
 *   ksPorDia?: Record<string, number|null>,
 *   desaparicionKgDia?: Record<string, number>,   // kg MS/día retirados del potrero (total)
 *   factorSitio?: number,
 *   correccionSatelite?: { a: number, b: number } | null,  // calibración local validada
 * }} p
 */
export function estimarEstadoPotrero(p) {
  const { hoy, recurso, areaHa } = p;
  const obs = [];
  for (const o of p.observacionesNdvi ?? []) {
    const r = observacionSatelital(o);
    if (!r) continue;
    if (p.correccionSatelite) r.kgMsHa = aplicarCorreccion(r.kgMsHa, p.correccionSatelite);
    obs.push(r);
  }
  for (const m of p.mediciones ?? []) {
    const r = observacionMedicion(m, recurso);
    if (r) obs.push(r);
  }
  const desde = sumarDias(hoy, -VENTANA_RECONSTRUCCION_DIAS);
  const enVentana = obs
    .filter((o) => isoDia(o.fecha) >= desde && isoDia(o.fecha) <= hoy)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));

  const razones = [];
  if (enVentana.length === 0) {
    return {
      kgMsHa: null,
      p10: null,
      p90: null,
      confianza: "sin_datos",
      fuenteUltima: null,
      edadUltimaObsDias: null,
      requiereVerificacion: true,
      razones: ["No hay imagen satelital ni medición en los últimos 90 días."],
      trayectoria: [],
    };
  }

  const primera = enVentana[0];
  let estado = estadoInicial(primera);
  let ultimaObs = primera;
  const porFecha = new Map();
  for (const o of enVentana.slice(1)) {
    const k = isoDia(o.fecha);
    if (!porFecha.has(k)) porFecha.set(k, []);
    porFecha.get(k).push(o);
  }

  const trayectoria = [{ fecha: isoDia(primera.fecha), x: estado.x }];
  const n = diasEntre(primera.fecha, hoy);
  let crecimientoUlt7 = 0;
  for (let i = 1; i <= n; i++) {
    const f = sumarDias(isoDia(primera.fecha), i);
    const g = crecimientoDiario({
      fecha: f,
      recurso,
      clima: p.climaPorDia?.[f] ?? null,
      ks: p.ksPorDia?.[f] ?? null,
      biomasa: estado.x,
      factorSitio: p.factorSitio,
    }).kgHaDia;
    const desapTotal = p.desaparicionKgDia?.[f] ?? 0;
    const desapHa = areaHa > 0 ? desapTotal / areaHa : 0;
    estado = predecir(estado, g, desapHa);
    if (i > n - 7) crecimientoUlt7 += g;
    for (const o of porFecha.get(f) ?? []) {
      estado = corregir(estado, o);
      ultimaObs = o;
    }
    trayectoria.push({ fecha: f, x: estado.x });
  }

  const iv = intervalo(estado);
  const edad = diasEntre(ultimaObs.fecha, hoy);
  const cvFinal = iv.sigma / Math.max(estado.x, 1);
  if (ultimaObs.fuente === "satelite") {
    razones.push(`Última lectura satelital hace ${edad} días.`);
  } else {
    razones.push(`Última medición a campo (${ultimaObs.fuente}) hace ${edad} días.`);
  }
  for (const m of ultimaObs.motivos ?? []) razones.push(`Ojo: ${m}.`);
  if (edad > 0) razones.push("Desde entonces se simuló crecimiento con clima real y el consumo registrado.");

  // "alta" exige una medición a campo reciente: el satélite solo tiene un error
  // típico de ~440 kg MS/ha (Azubuike 2025), no alcanza para un dato firme.
  const medida = ultimaObs.fuente !== "satelite" && ultimaObs.fuente !== "visual";
  let confianza = "baja";
  if (medida && edad <= 7 && cvFinal <= 0.15) confianza = "alta";
  else if (cvFinal <= 0.3 && edad <= 15) confianza = "media";

  return {
    kgMsHa: estado.x,
    p10: iv.p10,
    p90: iv.p90,
    sigma: iv.sigma,
    varianza: estado.P,
    confianza,
    fuenteUltima: ultimaObs.fuente,
    edadUltimaObsDias: edad,
    crecimientoRecienteKgHaDia: n > 0 ? crecimientoUlt7 / Math.min(7, n) : null,
    requiereVerificacion: confianza === "baja",
    razones,
    trayectoria,
  };
}

/** Motor 3 — forraje aprovechable por encima del remanente objetivo. */
export function disponibilidad(kgMsHa, areaHa, recurso, remanenteKgHa = null) {
  if (kgMsHa == null || !(areaHa > 0)) return null;
  const rem = remanenteKgHa ?? recurso.remanenteKgHa;
  const porHa = Math.max(0, kgMsHa - rem);
  return { kgMsHa: porHa, kgMsTotal: porHa * areaHa, remanenteKgHa: rem };
}

export { AGUA_UTIL_DEFAULT_MM, BIOMASA_MIN };
