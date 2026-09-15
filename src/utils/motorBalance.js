/**
 * Balance oferta/demanda, días de ocupación y proyección de plataforma.
 * Usa clima (Open-Meteo) cuando está; si no, tasa potencial estacional sola.
 */

import {
  BALANCE_ALERTA_UMBRAL_KG_MS_DIA,
  BALANCE_HORIZONTE_DIAS,
  BIOMASA_REMANENTE_OBJETIVO_KG_MS_HA,
  COEFICIENTE_UTILIZACION,
  CONSUMO_KG_MS_DIA_FALLBACK,
  CONSUMO_KG_MS_DIA_POR_CATEGORIA,
  LLUVIA_REFERENCIA_OPTIMA_14D_MM,
  TASA_POTENCIAL_KG_MS_HA_DIA_POR_MES,
  TEMP_BASE_CRECIMIENTO_C,
  TEMP_OPTIMA_CRECIMIENTO_C,
} from "../constants";
import { leafletRingAreaHectares } from "./geo";
import { estimarBiomasaKgMsHa } from "./motorBiomasa";
import { descansoFromUltimoMovimiento } from "./motorDescanso";

function clamp01(x) {
  if (!Number.isFinite(x)) return 0;
  return Math.min(1, Math.max(0, x));
}

/**
 * Tasa de crecimiento diaria (kg MS/ha/día).
 * tasa = potencial(mes) * factorTemp * factorLluvia
 * Si faltan clima, factores = 1 (fallback estacional puro).
 *
 * @param {{
 *   date?: Date,
 *   tempMedia?: number | null,
 *   lluvia14d?: number | null,
 * }} p
 */
export function tasaCrecimientoDiaria(p = {}) {
  const d = p.date ?? new Date();
  const mes = d.getMonth();
  const potencial =
    TASA_POTENCIAL_KG_MS_HA_DIA_POR_MES[mes] ??
    TASA_POTENCIAL_KG_MS_HA_DIA_POR_MES[0];

  let factorTemp = 1;
  if (p.tempMedia != null && Number.isFinite(p.tempMedia)) {
    const denom = TEMP_OPTIMA_CRECIMIENTO_C - TEMP_BASE_CRECIMIENTO_C;
    factorTemp =
      denom > 0
        ? clamp01((p.tempMedia - TEMP_BASE_CRECIMIENTO_C) / denom)
        : 1;
  }

  let factorLluvia = 1;
  if (p.lluvia14d != null && Number.isFinite(p.lluvia14d)) {
    const ref = LLUVIA_REFERENCIA_OPTIMA_14D_MM || 40;
    factorLluvia = clamp01(p.lluvia14d / ref);
  }

  return potencial * factorTemp * factorLluvia;
}

/**
 * Demanda diaria del rodeo (kg MS/día).
 * @param {Record<string, number>} cabezasPorCategoria — ids de eventos.categoria
 * @param {number} [fallbackKgPorCabeza]
 */
export function demandaDiariaKgMs(cabezasPorCategoria, fallbackKgPorCabeza) {
  let total = 0;
  let heads = 0;
  const map = cabezasPorCategoria && typeof cabezasPorCategoria === "object"
    ? cabezasPorCategoria
    : {};
  for (const [cat, nRaw] of Object.entries(map)) {
    const n = Number(nRaw);
    if (!Number.isFinite(n) || n <= 0) continue;
    heads += n;
    const cons =
      CONSUMO_KG_MS_DIA_POR_CATEGORIA[cat] ??
      fallbackKgPorCabeza ??
      CONSUMO_KG_MS_DIA_FALLBACK;
    total += n * cons;
  }
  return { demandaKgDia: total, cabezas: heads };
}

/**
 * Días de ocupación posibles en un potrero.
 * Numerador: (biomasa - remanente) * ha + crecimiento proyectado durante ocupación.
 *
 * @param {{
 *   ndvi: number | null,
 *   areaHa: number | null,
 *   demandaKgDia: number,
 *   remanenteKgHa?: number,
 *   coefUtil?: number,
 *   tasaCrecimientoKgHaDia?: number,
 *   maxIter?: number,
 * }} p
 */
export function diasOcupacionEstimados(p) {
  const demanda = Number(p.demandaKgDia);
  if (!(demanda > 0)) return null;

  const biomasaHa = estimarBiomasaKgMsHa(p.ndvi);
  const areaHa = p.areaHa;
  if (biomasaHa == null || areaHa == null || !(areaHa > 0)) return null;

  const rem = p.remanenteKgHa ?? BIOMASA_REMANENTE_OBJETIVO_KG_MS_HA;
  const coef = p.coefUtil ?? COEFICIENTE_UTILIZACION;
  const tasa = Math.max(0, Number(p.tasaCrecimientoKgHaDia) || 0);

  let disponible = Math.max(0, (biomasaHa - rem) * areaHa * coef);
  if (disponible <= 0) return 0;

  // Iteración corta: sumar crecimiento de los días de pastoreo.
  let dias = disponible / demanda;
  for (let i = 0; i < (p.maxIter ?? 4); i++) {
    const crecimiento = tasa * areaHa * coef * dias;
    dias = (disponible + crecimiento) / demanda;
  }
  return Math.max(0, dias);
}

/**
 * Snapshot de oferta/demanda por potrero + proyección de plataforma.
 *
 * @param {{
 *   potreros: Array<object>,
 *   ndviById: Record<string, { status?: string, meanNdvi?: number }>,
 *   cabezasPorCategoria: Record<string, number>,
 *   clima?: {
 *     lluvia14d?: number | null,
 *     tempMedia14d?: number | null,
 *     pronostico?: Array<{ fecha: string, mm: number, tempMedia?: number | null }> | null,
 *   } | null,
 *   potreroActualId?: string | null,
 * }} input
 */
export function calcularBalanceCampo(input) {
  const {
    potreros = [],
    ndviById = {},
    cabezasPorCategoria = {},
    clima = null,
    potreroActualId = null,
  } = input;

  const { demandaKgDia, cabezas } = demandaDiariaKgMs(cabezasPorCategoria);
  const tasaHoy = tasaCrecimientoDiaria({
    tempMedia: clima?.tempMedia14d,
    lluvia14d: clima?.lluvia14d,
  });

  const filas = [];
  for (const pot of potreros) {
    const desc = descansoFromUltimoMovimiento(pot.ultimoMovimiento);
    const ndviE = ndviById[pot.id];
    const ndvi = ndviE?.status === "ok" ? ndviE.meanNdvi : null;
    const areaHa = leafletRingAreaHectares(pot.positions);
    const biomasaKgHa = estimarBiomasaKgMsHa(ndvi);
    const enUso = desc.kind === "en_uso" || pot.id === potreroActualId;
    const diasOcup = !enUso
      ? diasOcupacionEstimados({
        ndvi,
        areaHa,
        demandaKgDia,
        tasaCrecimientoKgHaDia: tasaHoy,
      })
      : null;

    const ofertaKg =
      biomasaKgHa != null && areaHa != null
        ? Math.max(
          0,
          (biomasaKgHa - BIOMASA_REMANENTE_OBJETIVO_KG_MS_HA) *
            areaHa *
            COEFICIENTE_UTILIZACION,
        )
        : null;

    filas.push({
      potreroId: pot.id,
      nombre: pot.name ?? pot.nombre ?? pot.id,
      areaHa,
      ndvi,
      biomasaKgHa,
      ofertaKg,
      diasOcupacion: diasOcup,
      enUso,
      descansoDias: desc.kind === "descanso" ? desc.days : null,
      sinAguada: !pot.aguadaId,
      ndviCargando: ndviE?.status === "loading",
    });
  }

  filas.sort((a, b) => {
    if (a.enUso !== b.enUso) return a.enUso ? 1 : -1;
    const da = a.descansoDias ?? -1;
    const db = b.descansoDias ?? -1;
    if (da !== db) return db - da;
    return (b.ndvi ?? -1) - (a.ndvi ?? -1);
  });

  const horizonte = BALANCE_HORIZONTE_DIAS;
  const proyeccion = [];
  let diaNegativo = null;
  let potreroEnRiesgo = null;

  // Oferta en descanso: crecimiento diario de potreros no en uso.
  const enDescanso = filas.filter((f) => !f.enUso);
  const haDescanso = enDescanso.reduce(
    (s, f) => s + (f.areaHa > 0 ? f.areaHa : 0),
    0,
  );

  const pron = Array.isArray(clima?.pronostico) ? clima.pronostico : [];

  for (let d = 0; d < horizonte; d++) {
    const dayForecast = pron[d];
    const date = dayForecast?.fecha
      ? new Date(`${dayForecast.fecha}T12:00:00`)
      : (() => {
        const x = new Date();
        x.setDate(x.getDate() + d);
        return x;
      })();

    // Lluvia rodante aproximada: lluvia14d actual + suma pronóstico hasta d
    let lluviaRodante = clima?.lluvia14d ?? null;
    if (lluviaRodante != null && pron.length > 0) {
      const extra = pron
        .slice(0, d + 1)
        .reduce((s, x) => s + (Number(x.mm) || 0), 0);
      lluviaRodante = lluviaRodante + extra * 0.5; // blend suave
    }
    const temp =
      dayForecast?.tempMedia != null
        ? dayForecast.tempMedia
        : clima?.tempMedia14d;

    const tasa = tasaCrecimientoDiaria({
      date,
      tempMedia: temp,
      lluvia14d: lluviaRodante,
    });
    const crecimientoKgDia = tasa * haDescanso * COEFICIENTE_UTILIZACION;
    const balance = crecimientoKgDia - demandaKgDia;

    proyeccion.push({
      dia: d,
      fecha: dayForecast?.fecha ?? null,
      crecimientoKgDia,
      demandaKgDia,
      balanceKgDia: balance,
    });

    if (
      diaNegativo == null &&
      demandaKgDia > 0 &&
      balance < BALANCE_ALERTA_UMBRAL_KG_MS_DIA
    ) {
      diaNegativo = d;
      // El próximo a pastorear (primero del ranking no en uso) es el en riesgo
      potreroEnRiesgo = enDescanso[0]?.nombre ?? null;
    }
  }

  const ahora = filas.find((f) => f.enUso) ?? null;
  const siguiente = filas.find((f) => !f.enUso) ?? null;

  return {
    demandaKgDia,
    cabezas,
    tasaCrecimientoHoy: tasaHoy,
    filas,
    ahora,
    siguiente,
    proyeccion,
    alertaBalance: diaNegativo != null
      ? {
        enDias: diaNegativo,
        potreroNombre: potreroEnRiesgo,
        mensaje:
          diaNegativo === 0
            ? `Con la carga actual, el pasto no alcanza a recuperarse. Revisá carga o suplementá.`
            : `En ${diaNegativo} días, cuando le toque${
              potreroEnRiesgo ? ` a ${potreroEnRiesgo}` : ""
            }, puede no haber pasto suficiente. Considerá reducir carga, suplementar o adelantar un movimiento.`,
      }
      : null,
    climaDisponible: Boolean(
      clima && (clima.lluvia14d != null || clima.pronostico != null),
    ),
  };
}
