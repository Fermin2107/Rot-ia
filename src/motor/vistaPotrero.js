/**
 * Estado visible de un potrero (badge del mapa, ficha y aviso de "listos")
 * derivado del motor v2: decide por pasto estimado y descanso mínimo, no solo
 * por días transcurridos.
 */

import { diasEntre, isoDia } from "./fechas";

const fmt = (n) => Math.round(n).toLocaleString("es-AR");

/**
 * @param {{ estado?: object|null, ocupado: boolean, ultimaSalida?: string|null, hoy: string }} p
 * @returns {{ kind: "sin_datos"|"en_uso"|"descanso", listo: boolean, tier: "listo"|"casi"|"recup",
 *             mapShort: string, label: string, primaryLine: string, hint?: string,
 *             diasParaListo?: number|null }}
 */
export function estadoVisualPotrero({ estado, ocupado, ultimaSalida = null, hoy }) {
  if (ocupado) {
    return { kind: "en_uso", listo: false, tier: "recup", mapShort: "Hac.", label: "Con hacienda", primaryLine: "Con hacienda" };
  }
  if (!estado || estado.kgMsHa == null) {
    return {
      kind: "sin_datos", listo: false, tier: "casi", mapShort: "—", label: "Sin datos",
      primaryLine: "Sin dato de pasto",
      hint: "Falta imagen satelital reciente o una medición.",
    };
  }
  const r = estado.recurso;
  const objetivo = r.entradaKgHa;
  const descanso = ultimaSalida ? diasEntre(isoDia(ultimaSalida), hoy) : null;
  const faltaDescanso = descanso != null ? Math.max(0, r.descansoMinDias - descanso) : 0;
  const faltaPasto = Math.max(0, objetivo * 0.9 - estado.kgMsHa);
  const g = estado.crecimientoRecienteKgHaDia;
  const diasPorPasto = faltaPasto === 0 ? 0 : g > 1 ? Math.ceil(faltaPasto / g) : null;
  const diasParaListo = diasPorPasto == null ? null : Math.max(diasPorPasto, faltaDescanso);
  const pasto = `~${fmt(estado.kgMsHa)} kg MS/ha`;

  if (diasParaListo === 0) {
    return {
      kind: "descanso", listo: true, tier: "listo", mapShort: "Listo", label: "Listo para entrar",
      primaryLine: `Listo para entrar · ${pasto}`, diasParaListo: 0, diasTranscurridos: descanso,
    };
  }
  const casi = diasParaListo != null && diasParaListo <= 5;
  let primaryLine;
  if (diasParaListo == null) primaryLine = `${pasto} · crecimiento casi nulo`;
  else primaryLine = `${pasto} · listo en ~${diasParaListo} ${diasParaListo === 1 ? "día" : "días"}`;
  const motivo = faltaDescanso > 0 && faltaDescanso >= (diasPorPasto ?? 0)
    ? `Le faltan ${faltaDescanso} días de descanso mínimo.`
    : `Le faltan ~${fmt(faltaPasto)} kg MS/ha para el pasto de entrada (${fmt(objetivo)}).`;
  return {
    kind: "descanso",
    listo: false,
    tier: casi ? "casi" : "recup",
    mapShort: casi ? "Casi" : "Recup.",
    label: casi ? "Casi listo" : "En recuperación",
    primaryLine,
    hint: motivo,
    diasParaListo,
    diasTranscurridos: descanso,
  };
}
