import {
  COEFICIENTE_UTILIZACION,
  ROTACION_UI_DIAS_ESTIMADOS_MAX,
} from "../constants";
import { leafletRingAreaHectares } from "./geo";
import { estimarBiomasaKgMsHa } from "./motorBiomasa";
import { descansoFromUltimoMovimiento } from "./motorDescanso";
import { diasOcupacionEstimados, tasaCrecimientoDiaria } from "./motorBalance";

export function rotationRankTier(row) {
  if (row.enUso) return 4;
  if (row.ndviCargando) return 2;
  if (row.ndvi == null) return 3;
  return 1;
}

/**
 * @param {number} heads — EV o cabezas (según UI)
 * @param {number} kgMsPorCabezaDia
 * @param {{ lluvia14d?: number | null, tempMedia14d?: number | null }} [clima]
 */
export function buildRotationRanking(
  potreros,
  ndviById,
  heads,
  kgMsPorCabezaDia,
  clima = null,
) {
  const demandaKgDia =
    heads > 0 && kgMsPorCabezaDia > 0 ? heads * kgMsPorCabezaDia : 0;
  const tasa = tasaCrecimientoDiaria({
    tempMedia: clima?.tempMedia14d,
    lluvia14d: clima?.lluvia14d,
  });

  const rows = [];
  for (const pot of potreros) {
    const desc = descansoFromUltimoMovimiento(pot.ultimoMovimiento);
    const ndviE = ndviById[pot.id];
    const ndvi = ndviE?.status === "ok" ? ndviE.meanNdvi : null;
    const ndviCargando = ndviE?.status === "loading";
    const areaHa = leafletRingAreaHectares(pot.positions);
    const msPorHa = estimarBiomasaKgMsHa(ndvi);
    const enUso = desc.kind === "en_uso";
    let diasEstimados = null;
    if (!enUso && demandaKgDia > 0) {
      diasEstimados = diasOcupacionEstimados({
        ndvi,
        areaHa,
        demandaKgDia,
        coefUtil: COEFICIENTE_UTILIZACION,
        tasaCrecimientoKgHaDia: tasa,
      });
    }
    rows.push({
      potreroId: pot.id,
      nombre: pot.name,
      areaHa,
      ndvi,
      msPorHa,
      diasEstimados,
      descansoDias: desc.kind === "descanso" ? desc.days : null,
      enUso,
      ndviCargando,
      sinAguada: !pot.aguadaId,
    });
  }
  rows.sort((a, b) => {
    const ta = rotationRankTier(a);
    const tb = rotationRankTier(b);
    if (ta !== tb) return ta - tb;
    const da = a.descansoDias ?? -1;
    const db = b.descansoDias ?? -1;
    if (da !== db) return db - da;
    const na = a.ndvi ?? -1;
    const nb = b.ndvi ?? -1;
    return nb - na;
  });
  return rows;
}

export function formatDiasEstimados(d) {
  if (d == null || !Number.isFinite(d) || d < 0) return "—";
  if (d > ROTACION_UI_DIAS_ESTIMADOS_MAX) return "—";
  if (d >= 100) return `${Math.round(d)} días`;
  if (d >= 10) return `${d.toFixed(1)} días`;
  return `${d.toFixed(2)} días`;
}
