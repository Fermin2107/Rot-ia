/**
 * Conecta los datos que maneja la app (potreros, NDVI, movimientos, mediciones,
 * clima) con los motores, y traduce los resultados a mensajes de campo.
 * Puro: no hace fetch ni escribe nada.
 */

import { sumarDias, diasEntre, isoDia } from "./fechas";
import { parametrosRecurso, EFICIENCIA_COSECHA, STOCK_PLATAFORMA_OBJETIVO } from "./recursos";
import { correrBalanceHidrico, AGUA_UTIL_DEFAULT_MM } from "./crecimiento";
import { demandaGrupo } from "./demanda";
import { estimarEstadoPotrero, disponibilidad, VENTANA_RECONSTRUCCION_DIAS } from "./estadoPotrero";
import { planConIncertidumbre, compararEscenarios, ESCENARIOS_ESTANDAR } from "./planificador";
import { derivarRodeo, ocupacionDiaria } from "../utils/motorRodeo";
import { evaluarCalibracion, metricasError } from "./calibracion";
import { observacionMedicion } from "./biomasa";
import { leafletRingAreaHectares, ringCentroid } from "../utils/geo";
import { sugerirNParcelasOptimo } from "../utils/motorParcelas";

/** Por encima de ~3.000–3.200 kg MS/ha baja la calidad del pasto (Correa-Luna 2024 [V]). */
export const BIOMASA_SOBREMADURA = 3000;

const fmt = (n) => (n == null || !Number.isFinite(n) ? "—" : Math.round(n).toLocaleString("es-AR"));
const fechaCorta = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });

function observacionesNdvi(entry) {
  if (!entry || entry.status !== "ok") return [];
  const porFecha = new Map();
  const heredado = Boolean(entry.heredado);
  for (const h of entry.history ?? []) {
    if (h?.date && Number.isFinite(h.mean)) {
      porFecha.set(isoDia(h.date), { ndvi: h.mean, nPixeles: h.n ?? null, fraccionValida: h.fraccionValida ?? null });
    }
  }
  if (entry.intervalTo && Number.isFinite(entry.meanNdvi)) {
    porFecha.set(isoDia(entry.intervalTo), {
      ndvi: entry.meanNdvi, nPixeles: entry.nPixeles ?? null, fraccionValida: entry.fraccionValida ?? null,
    });
  }
  return [...porFecha.entries()].map(([fecha, o]) => ({ fecha, ...o, heredado }));
}

/**
 * @param {{
 *   hoy: string,
 *   campo?: { capacidad_agua_mm?: number|null } | null,
 *   potreros: Array<{ id: string, name: string, positions: number[][], tipoPasto?: string|null,
 *                     ultimoMovimiento?: { fecha: string, direccion?: string } | null,
 *                     parametros?: object|null }>,
 *   ndviById: Record<string, object>,
 *   movimientos: Array<object>,
 *   mediciones?: Array<{ potrero_id: string, fecha: string, metodo: string, kg_ms_ha?: number, altura_cm?: number }>,
 *   clima?: { historico: Array<object>, pronostico: Array<object> } | null,
 *   eficienciaCosecha?: number,
 * }} d
 */
export function construirPlanCampo(d) {
  const { hoy } = d;
  const efic = d.eficienciaCosecha ?? EFICIENCIA_COSECHA.rotativo;
  const capacidad = Number(d.campo?.capacidad_agua_mm) > 0 ? Number(d.campo.capacidad_agua_mm) : AGUA_UTIL_DEFAULT_MM;
  const desde = sumarDias(hoy, -VENTANA_RECONSTRUCCION_DIAS);

  const historico = d.clima?.historico ?? [];
  const pronostico = d.clima?.pronostico ?? [];
  const climaPorDia = Object.fromEntries(historico.map((c) => [c.fecha, c]));
  const bh = correrBalanceHidrico(historico, capacidad);
  const ksPorDia = Object.fromEntries(bh.porDia.map((x) => [x.fecha, x.ks]));

  const rodeo = derivarRodeo(d.movimientos ?? []);
  const ocupacion = ocupacionDiaria(d.movimientos ?? [], desde, hoy);

  const medPorPotrero = {};
  for (const m of d.mediciones ?? []) {
    if (!medPorPotrero[m.potrero_id]) medPorPotrero[m.potrero_id] = [];
    medPorPotrero[m.potrero_id].push({
      fecha: isoDia(m.fecha), metodo: m.metodo, kgMsHa: m.kg_ms_ha ?? null, alturaCm: m.altura_cm ?? null,
    });
  }

  // ── Calibración: cada medición vs lo que el modelo predecía ese día sin conocerla.
  const ctxPotrero = {};
  for (const p of d.potreros) {
    const recurso = parametrosRecurso(p.tipoPasto, p.parametros);
    const areaHa = leafletRingAreaHectares(p.positions);
    if (!(areaHa > 0)) continue;
    const desap = {};
    for (const [f, grupo] of Object.entries(ocupacion[p.id] ?? {})) {
      desap[f] = demandaGrupo(grupo, recurso).kgMsDia / efic;
    }
    ctxPotrero[p.id] = { recurso, areaHa, desap, obsNdvi: observacionesNdvi(d.ndviById?.[p.id]) };
  }
  const pares = [];
  for (const [pid, meds] of Object.entries(medPorPotrero)) {
    const ctx = ctxPotrero[pid];
    if (!ctx) continue;
    for (const m of meds) {
      if (m.metodo === "visual") continue;
      const obs = observacionMedicion(m, ctx.recurso);
      if (!obs) continue;
      const pred = estimarEstadoPotrero({
        hoy: m.fecha, recurso: ctx.recurso, areaHa: ctx.areaHa,
        observacionesNdvi: ctx.obsNdvi, mediciones: [],
        climaPorDia, ksPorDia, desaparicionKgDia: ctx.desap,
      });
      if (pred.kgMsHa != null && pred.fuenteUltima === "satelite") {
        pares.push({ fecha: m.fecha, potreroId: pid, predicho: pred.kgMsHa, observado: obs.kgMsHa });
      }
    }
  }
  const evaluacion = evaluarCalibracion(pares);
  const correccionSatelite = evaluacion.aceptada ? evaluacion.correccion : null;
  const calibracion = { pares: pares.length, metricas: metricasError(pares), evaluacion, aplicada: Boolean(correccionSatelite) };

  const potrerosMotor = [];
  const estados = {};
  for (const p of d.potreros) {
    const ctx = ctxPotrero[p.id];
    if (!ctx) continue;
    const { recurso, areaHa, desap } = ctx;
    const est = estimarEstadoPotrero({
      hoy, recurso, areaHa,
      observacionesNdvi: ctx.obsNdvi,
      mediciones: medPorPotrero[p.id] ?? [],
      climaPorDia, ksPorDia, desaparicionKgDia: desap,
      correccionSatelite,
    });
    estados[p.id] = { ...est, areaHa, recurso, nombre: p.name, disponible: disponibilidad(est.kgMsHa, areaHa, recurso) };
    const um = p.ultimoMovimiento;
    potrerosMotor.push({
      id: p.id, nombre: p.name, areaHa, recurso, centroide: ringCentroid(p.positions),
      kgMsHa: est.kgMsHa, sigma: est.sigma ?? null,
      ultimaSalida: um?.direccion === "salida" ? isoDia(um.fecha) : null,
    });
  }

  const lotes = Object.entries(rodeo.estado)
    .map(([pid, cats]) => [pid, Object.fromEntries(Object.entries(cats).filter(([, n]) => n > 0))])
    .filter(([pid, g]) => Object.keys(g).length > 0 && estados[pid])
    .map(([pid, grupo]) => ({ id: `lote_${pid}`, nombre: estados[pid].nombre, potreroId: pid, grupo, desde: rodeo.desdePorPotrero[pid] ?? null }));

  const input = {
    hoy, potreros: potrerosMotor, lotes, climaFuturo: pronostico,
    aguaInicialMm: bh.aguaMm, capacidadAguaMm: capacidad,
    opciones: { horizonteDias: 45, eficienciaCosecha: efic },
  };
  const plan = lotes.length > 0 ? planConIncertidumbre(input) : null;
  const escenarios = lotes.length > 0 ? compararEscenarios(input, ESCENARIOS_ESTANDAR) : [];

  const ksHoy = bh.porDia.length ? bh.porDia[bh.porDia.length - 1].ks : null;
  const lotesVista = plan ? plan.lotes.map((l) => explicarLote(l, lotes, estados, plan, ksHoy)) : [];
  const alertas = generarAlertas({ plan, estados, rodeo, bh, pronostico, lotesVista, hoy });

  return {
    hoy,
    estados,
    plan,
    escenarios,
    lotes: lotesVista,
    alertas,
    agua: { relativa: bh.aguaRelativa, mm: bh.aguaMm, capacidadMm: capacidad, estimada: historico.length > 0 },
    lluviaProx7Mm: pronostico.slice(0, 7).reduce((s, x) => s + (x.lluviaMm ?? 0), 0),
    inconsistenciasRodeo: rodeo.inconsistencias,
    calibracion,
  };
}

function explicarLote(l, lotes, estados, plan, ksHoy) {
  const lote = lotes.find((x) => x.id === l.id);
  const est = estados[lote.potreroId];
  const mov = l.movimientos[0] ?? null;
  const destino = mov ? estados[mov.hacia] : null;
  const dias = l.diasHastaSalida;
  const [dPes, dOpt] = l.diasHastaSalidaRango ?? [null, null];
  const H = plan.horizonteDias;

  const sinDato = est.kgMsHa == null;
  let titulo;
  if (sinDato) titulo = "Sin dato de pasto: medí antes de decidir";
  else if (dias == null) titulo = `Puede seguir más de ${H} días`;
  else if (dias === 0) titulo = "Mover hoy";
  else titulo = `Salir en ~${dias} ${dias === 1 ? "día" : "días"} (${fechaCorta(mov.fecha)})`;

  let rango = null;
  if (!sinDato && dias != null && dias > 0) {
    const a = dPes ?? 0;
    const b = dOpt ?? `más de ${H}`;
    if (a !== dias || b !== dias) rango = `Entre ${a} y ${b} días según cómo venga el pasto.`;
  }

  const porCabeza = l.cabezas > 0 ? l.demandaKgMsDia / l.cabezas : null;
  const razones = [];
  if (est.kgMsHa != null) {
    razones.push(`Hoy hay ~${fmt(est.kgMsHa)} kg MS/ha (entre ${fmt(est.p10)} y ${fmt(est.p90)}). ${est.razones[0] ?? ""}`.trim());
    razones.push(
      `Para ${est.recurso.label.toLowerCase()} se busca dejar ~${fmt(est.recurso.remanenteKgHa)} kg MS/ha (≈${est.recurso.remanenteCm} cm): quedan ~${fmt(est.disponible?.kgMsTotal)} kg MS aprovechables en ${est.areaHa.toFixed(1)} ha.`,
    );
  } else {
    razones.push(`No hay dato de pasto reciente en ${est.nombre}: el plan no puede estimar cuánto queda.`);
  }
  razones.push(
    `${l.cabezas} animales comen ~${fmt(l.demandaKgMsDia)} kg MS/día${porCabeza ? ` (~${porCabeza.toFixed(1)} por cabeza)` : ""}.`,
  );
  if (est.crecimientoRecienteKgHaDia != null) {
    const agua = ksHoy != null && ksHoy < 1 ? " — limitado por falta de agua en el suelo" : "";
    razones.push(`El pasto viene creciendo ~${fmt(est.crecimientoRecienteKgHaDia)} kg MS/ha/día${agua}.`);
  }

  let proximo = null;
  if (mov && destino) {
    const partes = [`~${fmt(mov.biomasaEntrada)} kg MS/ha estimados al entrar`];
    if (mov.descansoDias != null) partes.push(`${mov.descansoDias} días de descanso`);
    if (mov.distanciaKm > 0.05) partes.push(`a ${mov.distanciaKm.toFixed(1)} km`);
    proximo = {
      potreroId: mov.hacia,
      nombre: destino.nombre,
      detalle: `${partes.join(" · ")}. Elegido entre ${mov.candidatosEvaluados} potreros libres.`,
      forzado: mov.forzado,
    };
  }

  // Subcarga: el lote dura mucho más que la ocupación recomendada → franjas.
  let consejo = null;
  const ocup = est.recurso.ocupacionMaxDias;
  if (!sinDato && (dias == null || dias > ocup * 3) && l.demandaKgMsDia > 0) {
    const n = sugerirNParcelasOptimo({
      areaHa: est.areaHa,
      biomasaKgHa: est.kgMsHa,
      demandaDiariaKgMs: l.demandaKgMsDia,
      diasOcupacionObjetivo: ocup,
      remanenteKgHa: est.recurso.remanenteKgHa,
      eficiencia: EFICIENCIA_COSECHA.franja_diaria,
    });
    if (n != null && n >= 3) {
      consejo = {
        tipo: "parcelar",
        texto: `Con esta carga el potrero sobra: los animales eligen y el pasto se pasa. Conviene dividirlo en ~${n} franjas de ~${(est.areaHa / n).toFixed(1)} ha y cambiar cada ${ocup} días.`,
        nParcelas: n,
      };
    }
  }

  const verificar = [];
  const verificarIds = [];
  if (est.requiereVerificacion && !sinDato) { verificar.push(est.nombre); verificarIds.push(lote.potreroId); }
  if (destino?.requiereVerificacion) { verificar.push(destino.nombre); verificarIds.push(mov.hacia); }

  return {
    id: l.id,
    potreroId: lote.potreroId,
    nombre: est.nombre,
    grupo: lote.grupo,
    cabezas: l.cabezas,
    desde: lote.desde,
    diasHastaSalida: dias,
    urgente: dias != null && dias <= 2,
    sinDato,
    consejo,
    titulo,
    rango,
    razones,
    proximo,
    deficitKg: l.deficitKg,
    confianza: est.confianza,
    verificar,
    verificarIds,
  };
}

function generarAlertas({ plan, estados, rodeo, bh, pronostico, lotesVista, hoy }) {
  const a = [];
  const def = plan?.alertas.find((x) => x.tipo === "deficit");
  if (def) {
    const porDia = def.kgMs / Math.max(1, plan.horizonteDias - def.enDias);
    a.push({
      nivel: "urgente",
      titulo: def.enDias === 0 ? "Falta pasto ya" : `Falta pasto en ${def.enDias} días`,
      detalle: `Con la hacienda y el crecimiento esperado, en los próximos ${plan.horizonteDias} días faltan ~${fmt(def.kgMs)} kg MS (≈${fmt(porDia)} kg MS/día).`,
      accion: "Opciones: suplementar, bajar carga o habilitar otro recurso. Mirá los escenarios para comparar.",
    });
  }
  const cob = plan?.cobertura?.filter((c) => c.kgMsHa != null) ?? [];
  if (cob.length > 0) {
    const max = cob.reduce((m, c) => (c.kgMsHa > m.kgMsHa ? c : m), cob[0]);
    if (max.kgMsHa > BIOMASA_SOBREMADURA) {
      const sobra = Object.values(estados).filter((e) => e.kgMsHa != null && e.kgMsHa > BIOMASA_SOBREMADURA).map((e) => e.nombre);
      a.push({
        nivel: "atencion",
        titulo: "Sobra pasto: se va a pasar",
        detalle: `El promedio del campo llega a ~${fmt(max.kgMsHa)} kg MS/ha. Por encima de ~3.000 el pasto pierde calidad${sobra.length ? ` (ya pasan: ${sobra.slice(0, 4).join(", ")})` : ""}.`,
        accion: "Cerrá potreros para reserva (rollo/silo), sumá hacienda o acortá la rotación en los más avanzados.",
      });
    }
    const min = cob.reduce((m, c) => (c.kgMsHa < m.kgMsHa ? c : m), cob[0]);
    if (min.kgMsHa < STOCK_PLATAFORMA_OBJETIVO.minKgHa) {
      const enDias = diasEntre(hoy, min.fecha);
      a.push({
        nivel: cob[0].kgMsHa < STOCK_PLATAFORMA_OBJETIVO.minKgHa ? "urgente" : "atencion",
        titulo: enDias === 0 ? "El campo está corto de pasto" : `El stock de pasto del campo baja en ${enDias} días`,
        detalle: `Pasto promedio del campo: ~${fmt(cob[0].kgMsHa)} kg MS/ha hoy, ~${fmt(min.kgMsHa)} hacia el ${fechaCorta(min.fecha)}. INTA Balcarce recomienda sostener 1.500–2.000 kg MS/ha de promedio.`,
        accion: "Consumir menos de lo que crece: bajar carga, suplementar o alargar la rotación.",
      });
    }
  }
  for (const l of lotesVista) {
    if (l.proximo?.forzado) {
      a.push({
        nivel: "atencion",
        titulo: `${l.nombre}: el próximo potrero no está listo`,
        detalle: `${l.proximo.nombre} todavía no llega al pasto o al descanso objetivo, pero es la mejor opción disponible.`,
        accion: "Evaluá suplementar unos días o pastorear en franjas.",
        potreroId: l.proximo.potreroId,
      });
    }
    if (l.verificar.length > 0) {
      a.push({
        nivel: "datos",
        titulo: `Conviene medir el pasto en ${l.verificar.join(" y ")}`,
        detalle: "La estimación tiene mucha incertidumbre (imagen vieja, nubes o poco historial). Una medición con regla o plato la corrige.",
        accion: "Medir pasto",
        potreroId: l.verificarIds[0] ?? null,
      });
    }
  }
  const sinDatos = Object.values(estados).filter((e) => e.kgMsHa == null).map((e) => e.nombre);
  if (sinDatos.length > 0) {
    a.push({
      nivel: "datos",
      titulo: `${sinDatos.length} ${sinDatos.length === 1 ? "potrero" : "potreros"} sin dato de pasto`,
      detalle: `${sinDatos.slice(0, 4).join(", ")}${sinDatos.length > 4 ? "…" : ""}: no entran en el plan hasta tener imagen satelital o una medición.`,
      accion: "Medir pasto",
    });
  }
  if (rodeo.inconsistencias.length > 0) {
    const i = rodeo.inconsistencias[rodeo.inconsistencias.length - 1];
    a.push({
      nivel: "datos",
      titulo: "El registro de hacienda no cierra",
      detalle: `Se registraron salidas de más animales de los que había (ej.: faltan ${i.faltan} el ${isoDia(i.fecha)}). Los conteos pueden estar mal.`,
      accion: "Revisá los movimientos y cargá un recuento.",
      potreroId: i.potreroId,
    });
  }
  if (bh.aguaRelativa != null && bh.aguaRelativa < 0.3) {
    a.push({
      nivel: "atencion",
      titulo: "Suelo seco",
      detalle: `El agua útil estimada está en ${Math.round(bh.aguaRelativa * 100)}%: el pasto crece menos de lo normal para la época.`,
      accion: "Alargá descansos y no bajes del remanente.",
    });
  }
  const lluvia7 = pronostico.slice(0, 7).reduce((s, x) => s + (x.lluviaMm ?? 0), 0);
  if (lluvia7 >= 25) {
    a.push({
      nivel: "info",
      titulo: `Se pronostican ~${Math.round(lluvia7)} mm esta semana`,
      detalle: "El plan ya lo tiene en cuenta. Si no llueve, mirá el escenario seco.",
    });
  }
  return a;
}

/** Fecha local de hoy en formato del motor. */
export function hoyIso() {
  return isoDia(new Date());
}

export { diasEntre };
