/**
 * Motores 5–8 — Balance forrajero, planificación coordinada de rotaciones,
 * escenarios e incertidumbre.
 *
 * Simula día a día todo el campo: cada potrero crece según clima y agua del
 * suelo; cada lote de hacienda consume en su potrero y, cuando el pasto llega
 * al remanente objetivo, se lo asigna al mejor potrero libre (nunca dos lotes
 * al mismo). El lote que se queda sin pasto primero elige primero.
 *
 * Más allá del pronóstico (16 días) no hay clima diario: se usa la tasa
 * estacional de referencia y el último estado hídrico conocido.
 */

import { sumarDias, diasEntre } from "./fechas";
import { crecimientoDiario, pasoBalanceHidrico, AGUA_UTIL_DEFAULT_MM } from "./crecimiento";
import { demandaGrupo } from "./demanda";
import { EFICIENCIA_COSECHA } from "./recursos";
import { BIOMASA_MIN } from "./biomasa";

export const HORIZONTE_DEFAULT = 45;
/** Penalización por distancia en el ranking (kg MS/ha equivalentes por km). */
export const PENALIZACION_KM = 150;
/** Tolerancia: se acepta entrar con 90% de la biomasa objetivo de entrada. */
export const TOLERANCIA_ENTRADA = 0.9;

function distanciaKm(a, b) {
  if (!a || !b) return 0;
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la = (a[0] * Math.PI) / 180;
  const lb = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function escalarGrupo(grupo, factor) {
  if (factor === 1) return grupo;
  const out = {};
  for (const [k, v] of Object.entries(grupo)) {
    if (typeof v === "number") out[k] = Math.round(v * factor);
    else out[k] = { ...v, n: Math.round((v.n ?? 0) * factor) };
  }
  return out;
}

/**
 * @param {{
 *   hoy: string,
 *   potreros: Array<{ id: string, nombre: string, areaHa: number, recurso: object,
 *                     centroide?: [number, number], kgMsHa: number|null,
 *                     ultimaSalida?: string|null, factorSitio?: number }>,
 *   lotes: Array<{ id: string, nombre?: string, potreroId: string, grupo: object, desde?: string|null }>,
 *   climaFuturo?: Array<{ fecha: string, radiacionMJ?: number, tempMedia?: number, lluviaMm?: number, et0Mm?: number }>,
 *   aguaInicialMm?: number|null,
 *   capacidadAguaMm?: number,
 *   opciones?: { horizonteDias?: number, eficienciaCosecha?: number, factorLluvia?: number,
 *                factorCarga?: number, factorCrecimiento?: number, sesgoBiomasa?: number },
 * }} input
 */
export function simularCampo(input) {
  const o = input.opciones ?? {};
  const H = o.horizonteDias ?? HORIZONTE_DEFAULT;
  const efic = o.eficienciaCosecha ?? EFICIENCIA_COSECHA.rotativo;
  const fLluvia = o.factorLluvia ?? 1;
  const fCarga = o.factorCarga ?? 1;
  const fCrec = o.factorCrecimiento ?? 1;
  const sesgo = o.sesgoBiomasa ?? 0;
  const capacidad = input.capacidadAguaMm ?? AGUA_UTIL_DEFAULT_MM;
  let agua = input.aguaInicialMm ?? capacidad * 0.5;
  let ksActual = 1;
  const climaPorFecha = new Map((input.climaFuturo ?? []).map((c) => [c.fecha, c]));

  const pots = input.potreros.map((p) => ({
    ...p,
    b: p.kgMsHa != null ? Math.max(BIOMASA_MIN, p.kgMsHa + sesgo * (p.sigma ?? 0)) : null,
    ultimaSalida: p.ultimaSalida ?? null,
    ocupadoPor: null,
    reservadoPor: null,
    trayectoria: [],
  }));
  const potById = new Map(pots.map((p) => [p.id, p]));

  const lotes = input.lotes
    .filter((l) => potById.has(l.potreroId))
    .map((l) => {
      const pot = potById.get(l.potreroId);
      const grupo = escalarGrupo(l.grupo, fCarga);
      const dem = demandaGrupo(grupo, pot.recurso);
      pot.ocupadoPor = l.id;
      return {
        ...l,
        grupo,
        demanda: dem,
        potreroActual: l.potreroId,
        movimientos: [],
        deficitKg: 0,
        diasForzados: 0,
      };
    });

  const alertas = [];
  const cobertura = [];
  const deficitPorDia = [];

  for (let d = 0; d < H; d++) {
    const fecha = sumarDias(input.hoy, d);
    const clima = climaPorFecha.get(fecha) ?? null;
    if (clima?.et0Mm != null) {
      const r = pasoBalanceHidrico(agua, { lluviaMm: (clima.lluviaMm ?? 0) * fLluvia, et0Mm: clima.et0Mm }, capacidad);
      agua = r.aguaMm;
      ksActual = r.ks;
    }

    for (const p of pots) {
      if (p.b == null) continue;
      const g = crecimientoDiario({
        fecha,
        recurso: p.recurso,
        clima,
        ks: ksActual,
        biomasa: p.b,
        factorSitio: p.factorSitio,
      }).kgHaDia * fCrec;
      p.b += g;
      p.gHoy = g;
    }

    let deficitDia = 0;
    const urgencia = [];
    for (const l of lotes) {
      const p = potById.get(l.potreroActual);
      if (!p || p.b == null) continue;
      const desap = l.demanda.kgMsDia / efic / p.areaHa;
      const piso = p.recurso.remanenteKgHa;
      const disponibleHa = Math.max(0, p.b - piso);
      const consumidoHa = Math.min(desap, disponibleHa);
      if (consumidoHa < desap) {
        const faltante = (desap - consumidoHa) * p.areaHa * efic;
        l.deficitKg += faltante;
        deficitDia += faltante;
      }
      p.b -= consumidoHa;
      const diasQueQuedan = desap > 0 ? (p.b - piso) / desap : Infinity;
      if (diasQueQuedan < 1) urgencia.push({ lote: l, diasQueQuedan });
    }
    deficitPorDia.push({ fecha, kg: deficitDia });

    urgencia.sort((a, b) => a.diasQueQuedan - b.diasQueQuedan);
    for (const { lote } of urgencia) {
      const actual = potById.get(lote.potreroActual);
      const elegido = elegirDestino(pots, actual, lote, fecha);
      if (!elegido) {
        lote.diasForzados += 1;
        continue;
      }
      actual.ocupadoPor = null;
      actual.ultimaSalida = fecha;
      elegido.pot.ocupadoPor = lote.id;
      lote.movimientos.push({
        fecha,
        desde: actual.id,
        hacia: elegido.pot.id,
        biomasaEntrada: elegido.pot.b,
        biomasaSalida: actual.b,
        descansoDias: elegido.descanso,
        distanciaKm: elegido.km,
        forzado: elegido.forzado,
        candidatosEvaluados: elegido.evaluados,
      });
      lote.potreroActual = elegido.pot.id;
    }

    let sumB = 0;
    let sumA = 0;
    for (const p of pots) {
      if (p.b == null) continue;
      p.trayectoria.push(p.b);
      sumB += p.b * p.areaHa;
      sumA += p.areaHa;
    }
    cobertura.push({ fecha, kgMsHa: sumA > 0 ? sumB / sumA : null, aguaRelativa: agua / capacidad });
  }

  const deficitTotal = deficitPorDia.reduce((s, x) => s + x.kg, 0);
  const primerDeficit = deficitPorDia.find((x) => x.kg > 0);
  if (primerDeficit) {
    alertas.push({
      tipo: "deficit",
      fecha: primerDeficit.fecha,
      enDias: diasEntre(input.hoy, primerDeficit.fecha),
      kgMs: deficitTotal,
    });
  }
  for (const l of lotes) {
    const forzados = l.movimientos.filter((m) => m.forzado);
    if (forzados.length > 0) {
      alertas.push({ tipo: "entrada_forzada", loteId: l.id, fecha: forzados[0].fecha, potreroId: forzados[0].hacia });
    }
  }

  return {
    hoy: input.hoy,
    horizonteDias: H,
    lotes: lotes.map((l) => ({
      id: l.id,
      nombre: l.nombre,
      potreroInicial: l.potreroId,
      demandaKgMsDia: l.demanda.kgMsDia,
      cabezas: l.demanda.cabezas,
      movimientos: l.movimientos,
      proximaSalida: l.movimientos[0]?.fecha ?? null,
      diasHastaSalida: l.movimientos[0] ? diasEntre(input.hoy, l.movimientos[0].fecha) : null,
      deficitKg: l.deficitKg,
      diasSinDestino: l.diasForzados,
    })),
    potreros: pots.map((p) => ({ id: p.id, nombre: p.nombre, trayectoria: p.trayectoria })),
    cobertura,
    deficitTotalKg: deficitTotal,
    alertas,
  };
}

function elegirDestino(pots, actual, lote, fecha) {
  const libres = pots.filter((p) => p.id !== actual.id && p.ocupadoPor == null && p.b != null);
  if (libres.length === 0) return null;
  const evaluados = libres.map((p) => {
    const descanso = p.ultimaSalida ? diasEntre(p.ultimaSalida, fecha) : null;
    const listoPasto = p.b >= p.recurso.entradaKgHa * TOLERANCIA_ENTRADA;
    const listoDescanso = descanso == null || descanso >= p.recurso.descansoMinDias;
    const km = distanciaKm(actual.centroide, p.centroide);
    const puntaje = p.b - p.recurso.entradaKgHa - PENALIZACION_KM * km;
    return { pot: p, descanso, km, puntaje, listo: listoPasto && listoDescanso };
  });
  const listos = evaluados.filter((e) => e.listo).sort((a, b) => b.puntaje - a.puntaje);
  const resumen = evaluados.length;
  if (listos.length > 0) return { ...listos[0], forzado: false, evaluados: resumen };
  // Ninguno listo: el que más pasto tiene, marcado como entrada forzada.
  const mejor = [...evaluados].sort((a, b) => b.pot.b - a.pot.b)[0];
  if (mejor.pot.b <= mejor.pot.recurso.remanenteKgHa) return null;
  return { ...mejor, forzado: true, evaluados: resumen };
}

/**
 * Corre tres escenarios para expresar la incertidumbre: pesimista, central y
 * optimista. Combinar dos extremos p10 (biomasa y crecimiento) daría un caso
 * mucho menos probable que p10; con ~0.9σ en biomasa y ±15% de crecimiento el
 * conjunto se aproxima a un intervalo 10–90% si ambos errores son independientes.
 */
export const SESGO_ESCENARIO = 0.9;
export const VARIACION_CRECIMIENTO_ESCENARIO = 0.15;

export function planConIncertidumbre(input) {
  const base = input.opciones ?? {};
  const fc = base.factorCrecimiento ?? 1;
  const central = simularCampo(input);
  const pes = simularCampo({ ...input, opciones: { ...base, sesgoBiomasa: -SESGO_ESCENARIO, factorCrecimiento: fc * (1 - VARIACION_CRECIMIENTO_ESCENARIO) } });
  const opt = simularCampo({ ...input, opciones: { ...base, sesgoBiomasa: SESGO_ESCENARIO, factorCrecimiento: fc * (1 + VARIACION_CRECIMIENTO_ESCENARIO) } });
  const lotes = central.lotes.map((l) => {
    const lp = pes.lotes.find((x) => x.id === l.id);
    const lo = opt.lotes.find((x) => x.id === l.id);
    return {
      ...l,
      diasHastaSalidaRango: [lp?.diasHastaSalida ?? null, lo?.diasHastaSalida ?? null],
    };
  });
  return { ...central, lotes, pesimista: pes, optimista: opt };
}

/** Motor 7 — compara escenarios "¿qué pasa si…?" contra el central. */
export function compararEscenarios(input, escenarios) {
  const base = simularCampo(input);
  return escenarios.map((e) => {
    const r = simularCampo({ ...input, opciones: { ...(input.opciones ?? {}), ...e.opciones } });
    const primerDef = r.alertas.find((a) => a.tipo === "deficit");
    const forzadas = r.alertas.filter((a) => a.tipo === "entrada_forzada").length;
    const coberturaFinal = r.cobertura[r.cobertura.length - 1]?.kgMsHa ?? null;
    const coberturaFinalBase = base.cobertura[base.cobertura.length - 1]?.kgMsHa ?? null;
    return {
      id: e.id,
      label: e.label,
      deficitTotalKg: r.deficitTotalKg,
      diasHastaDeficit: primerDef?.enDias ?? null,
      entradasForzadas: forzadas,
      coberturaFinalKgHa: coberturaFinal,
      deltaCoberturaKgHa:
        coberturaFinal != null && coberturaFinalBase != null ? coberturaFinal - coberturaFinalBase : null,
    };
  });
}

export const ESCENARIOS_ESTANDAR = [
  { id: "seco", label: "Llueve la mitad de lo pronosticado", opciones: { factorLluvia: 0.5 } },
  { id: "sin_lluvia", label: "No llueve", opciones: { factorLluvia: 0 } },
  { id: "carga_mas20", label: "20% más de hacienda", opciones: { factorCarga: 1.2 } },
  { id: "carga_menos20", label: "20% menos de hacienda", opciones: { factorCarga: 0.8 } },
];
