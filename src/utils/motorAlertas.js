import { calendarDaysBetween } from "./geo";
import { ajustarDiasDescanso, getEpocaActual } from "./motorCalibracion";

/**
 * @typedef {{
 *   id: string,
 *   tipo: 'urgente' | 'advertencia' | 'info',
 *   icono: string,
 *   titulo: string,
 *   descripcion: string,
 *   potrero_id: string | null,
 *   potreroNombre: string | null,
 *   accion: string | null,
 *   fechaGeneracion: string,
 * }} Alerta
 */

function nowIso() {
  return new Date().toISOString();
}

function nombrePotrero(p) {
  return p?.nombre ?? p?.name ?? "";
}

function evDe(p) {
  const v = Number(p?.ev_acumulado ?? p?.evAcumulado);
  return Number.isFinite(v) ? v : null;
}

function ultimaSalidaDe(p) {
  return p?.ultima_salida ?? p?.ultimaSalida ?? null;
}

function superficieHa(p) {
  const v = Number(p?.superficie_ha);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/**
 * @param {string} slug
 * @param {string | null} potreroId
 */
function alertId(slug, potreroId) {
  const suffix = potreroId ?? "campo";
  return `alerta_${slug}_${suffix}`;
}

/**
 * @param {object | null} plan
 * @param {Array<object>} potreros
 * @param {{ cabezas: number, potreroActual: string | null }} opciones
 * @returns {{ urgentes: Alerta[], advertencias: Alerta[], infos: Alerta[] }}
 */
export function generarAlertas(plan, potreros, opciones) {
  const vacio = { urgentes: [], advertencias: [], infos: [] };

  try {
    const lista = Array.isArray(potreros) ? potreros : [];
    if (lista.length === 0) {
      return vacio;
    }

    const cabezas = Number(opciones?.cabezas) || 0;
    const potreroActual = opciones?.potreroActual ?? null;

    /** @type {Alerta[]} */
    const urgentes = [];
    /** @type {Alerta[]} */
    const advertencias = [];
    /** @type {Alerta[]} */
    const infos = [];

    if (plan == null) {
      urgentes.push({
        id: alertId("PLAN_FALLIDO", null),
        tipo: "urgente",
        icono: "⚠️",
        titulo: "No se pudo generar el plan",
        descripcion: "Verificar conexión o datos del campo",
        potrero_id: null,
        potreroNombre: null,
        accion: null,
        fechaGeneracion: nowIso(),
      });
      return { urgentes, advertencias, infos };
    }

    const cal = plan.calibracion ?? {};
    const epoca = getEpocaActual();
    const lluviaReciente = plan.clima?.lluviaReciente ?? null;
    const diasNecEpoca = Number(
      cal.diasDescansoAjustado?.[epoca] ?? cal.diasDescansoPromedio ?? 30,
    );
    const diasNecListo = ajustarDiasDescanso(cal, epoca, lluviaReciente);
    const hoy = new Date();

    const potrerosListos = [];
    for (const p of lista) {
      if (!p?.id || p.id === potreroActual) continue;
      const us = ultimaSalidaDe(p);
      const diasDesc = us
        ? calendarDaysBetween(new Date(us), hoy)
        : 99999;
      if (diasDesc >= diasNecListo) {
        potrerosListos.push(p);
      }
    }

    for (const p of potrerosListos.slice(0, 3)) {
      const ev = evDe(p);
      const evStr = ev != null ? String(Math.round(ev)) : "—";
      const nom = nombrePotrero(p) || p.id;
      urgentes.push({
        id: alertId("POTRERO_LISTO", p.id),
        tipo: "urgente",
        icono: "✅",
        titulo: `${nom} está listo para entrar`,
        descripcion: `Completó su descanso. NDVI: ${evStr}.`,
        potrero_id: p.id,
        potreroNombre: nom,
        accion: `Mover animales a ${nom}`,
        fechaGeneracion: nowIso(),
      });
    }

    const primerTurno = plan.turnos?.[0];
    if (primerTurno?.estadoAlEntrar === "forzado") {
      urgentes.push({
        id: alertId("SOBREUSO_INMINENTE", null),
        tipo: "urgente",
        icono: "🔴",
        titulo: "Sin potreros listos",
        descripcion:
          "Todos los potreros necesitan más descanso. Riesgo de degradación del pasto.",
        potrero_id: null,
        potreroNombre: null,
        accion: "Considerar reducir carga animal o ampliar superficie",
        fechaGeneracion: nowIso(),
      });
    }

    if (potreroActual) {
      const cur = lista.find((p) => p.id === potreroActual);
      if (cur) {
        const ev = evDe(cur);
        if (ev != null && ev < 20) {
          const nom = nombrePotrero(cur) || cur.id;
          urgentes.push({
            id: alertId("NDVI_CRITICO", cur.id),
            tipo: "urgente",
            icono: "🌾",
            titulo: `Pasto crítico en ${nom}`,
            descripcion: `NDVI muy bajo (${ev}). El pasto está agotado o en estrés severo.`,
            potrero_id: cur.id,
            potreroNombre: nom,
            accion: "Retirar animales lo antes posible",
            fechaGeneracion: nowIso(),
          });
        }
      }
    }

    /** @type {Set<string>} */
    const vistoDescansoCorto = new Set();
    const turnos = Array.isArray(plan.turnos) ? plan.turnos : [];
    for (const t of turnos) {
      if (vistoDescansoCorto.size >= 3) break;
      if (
        t.estadoAlEntrar === "listo" ||
        (t.diasDescansoAntes ?? 0) >= 20
      ) {
        continue;
      }
      const pid = t.potrero_id;
      if (!pid || vistoDescansoCorto.has(pid)) continue;
      vistoDescansoCorto.add(pid);
      const nom = t.potreroNombre || pid;
      advertencias.push({
        id: alertId("DESCANSO_CORTO", pid),
        tipo: "advertencia",
        icono: "⏱️",
        titulo: `${nom} con descanso insuficiente`,
        descripcion: `Descansó solo ${t.diasDescansoAntes} días. Lo óptimo para esta época es ${diasNecEpoca} días.`,
        potrero_id: pid,
        potreroNombre: nom,
        accion: "Postergar entrada si hay alternativa",
        fechaGeneracion: nowIso(),
      });
    }

    if (
      lluviaReciente != null &&
      Number.isFinite(lluviaReciente) &&
      lluviaReciente < 20
    ) {
      advertencias.push({
        id: alertId("SEQUIA", null),
        tipo: "advertencia",
        icono: "☀️",
        titulo: "Sequía en los últimos 30 días",
        descripcion: `Solo ${lluviaReciente} mm en el último mes. El pasto puede tardar más en recuperarse.`,
        potrero_id: null,
        potreroNombre: null,
        accion: "Aumentar días de descanso entre potreros",
        fechaGeneracion: nowIso(),
      });
    }

    const lluv7 = plan.clima?.lluviaPronosticada7dias;
    if (lluv7 != null && Number.isFinite(lluv7) && lluv7 < 5) {
      advertencias.push({
        id: alertId("SIN_LLUVIA_PRONOSTICO", null),
        tipo: "advertencia",
        icono: "🌤️",
        titulo: "Sin lluvias previstas esta semana",
        descripcion: `Pronóstico de ${lluv7} mm para los próximos 7 días.`,
        potrero_id: null,
        potreroNombre: null,
        accion: "Monitorear recuperación del pasto más de cerca",
        fechaGeneracion: nowIso(),
      });
    }

    const supTotal = lista.reduce((s, p) => s + superficieHa(p), 0);
    if (supTotal > 0 && cabezas / supTotal > 2.5) {
      const carga = cabezas / supTotal;
      advertencias.push({
        id: alertId("CARGA_ALTA", null),
        tipo: "advertencia",
        icono: "🐄",
        titulo: "Carga animal alta",
        descripcion: `${carga.toFixed(1)} cab/ha en total. Puede comprometer la recuperación del pasto.`,
        potrero_id: null,
        potreroNombre: null,
        accion: "Evaluar reducir stock o ampliar superficie",
        fechaGeneracion: nowIso(),
      });
    }

    if (cal.confianza === "baja") {
      const ciclos = Number(cal.ciclosAnalizados ?? 0);
      infos.push({
        id: alertId("CALIBRACION_BAJA", null),
        tipo: "info",
        icono: "📊",
        titulo: "Plan con pocos datos históricos",
        descripcion: `El motor tiene ${ciclos} ciclos reales. Las estimaciones mejoran con el tiempo.`,
        potrero_id: null,
        potreroNombre: null,
        accion: null,
        fechaGeneracion: nowIso(),
      });
    }

    const dh = plan.diasHorizonte ?? "—";
    const totalTurnos = plan.resumen?.totalTurnos ?? plan.turnos?.length ?? 0;
    const epRes = plan.resumen?.epocaActual ?? epoca;
    infos.push({
      id: alertId("PLAN_GENERADO", null),
      tipo: "info",
      icono: "📅",
      titulo: `Plan generado para ${dh} días`,
      descripcion: `${totalTurnos} turnos planificados. Época: ${epRes}.`,
      potrero_id: null,
      potreroNombre: null,
      accion: null,
      fechaGeneracion: nowIso(),
    });

    return { urgentes, advertencias, infos };
  } catch (e) {
    console.error("generarAlertas", e);
    return vacio;
  }
}

/**
 * @param {{ urgentes?: Alerta[], advertencias?: Alerta[], infos?: Alerta[] }} alertas
 */
export function contarAlertasPorTipo(alertas) {
  if (!alertas) {
    return { urgentes: 0, advertencias: 0, infos: 0, total: 0 };
  }
  const u = alertas.urgentes?.length ?? 0;
  const a = alertas.advertencias?.length ?? 0;
  const i = alertas.infos?.length ?? 0;
  return {
    urgentes: u,
    advertencias: a,
    infos: i,
    total: u + a + i,
  };
}
