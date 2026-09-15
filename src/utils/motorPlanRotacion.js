import { calendarDaysBetween } from "./geo";
import {
  calibrarCampo,
  ajustarDiasDescanso,
  getEpocaActual,
} from "./motorCalibracion";
import { getPronostico, getLluviaUltimos30Dias } from "./climaService";

/** @param {number} month 1-12 */
function mesAEpoca(month) {
  if (month === 12 || month <= 2) return "verano";
  if (month <= 5) return "otonio";
  if (month <= 8) return "invierno";
  return "primavera";
}

/** @param {string} isoYmd */
function epocaDesdeFechaIso(isoYmd) {
  const d = new Date(`${isoYmd}T12:00:00`);
  return mesAEpoca(d.getMonth() + 1);
}

function hoyISO() {
  return new Date().toLocaleDateString("en-CA");
}

/**
 * @param {string} isoYmd YYYY-MM-DD
 * @param {number} n
 */
function addCalendarDays(isoYmd, n) {
  const d = new Date(`${isoYmd}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}

/**
 * Centro aproximado de un polígono GeoJSON (anillo exterior).
 * @param {object} poligono
 */
function centroidePoligonoCampo(poligono) {
  if (!poligono) return null;
  const geom = poligono.type === "Feature" ? poligono.geometry : poligono;
  if (!geom?.coordinates) return null;

  /** @type {number[][]} */
  let ring;
  if (geom.type === "Polygon") {
    ring = geom.coordinates[0];
  } else if (geom.type === "MultiPolygon") {
    ring = geom.coordinates[0]?.[0];
  } else {
    return null;
  }
  if (!ring?.length) return null;

  let sumLng = 0;
  let sumLat = 0;
  let n = 0;
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    sumLng += lng;
    sumLat += lat;
    n += 1;
  }
  if (!n) return null;
  return { lat: sumLat / n, lng: sumLng / n };
}

/**
 * @param {object} campo
 * @returns {{ lat: number, lng: number } | null}
 */
export function getCoordenadasCampo(campo) {
  if (!campo) return null;
  const latRaw = campo.lat;
  const lngRaw = campo.lng ?? campo.lon;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  const poly = campo.poligono ?? campo.polígono ?? campo.poligon;
  const c = centroidePoligonoCampo(poly);
  return c && Number.isFinite(c.lat) && Number.isFinite(c.lng) ? c : null;
}

const MULT_CATEGORIA = {
  vaca: 1.0,
  novillo: 0.9,
  ternero: 0.7,
  toro: 1.1,
};

/**
 * @param {object} potrero
 * @param {number} cabezas
 * @param {string} categoriaGanado
 */
function diasOcupacionPotrero(potrero, cabezas, categoriaGanado) {
  const ha = Number(potrero.superficie_ha);
  const sup = Number.isFinite(ha) && ha > 0 ? ha : 1;
  const cab = Math.max(0, Number(cabezas) || 0);
  const carga = cab / sup;

  let base;
  if (carga <= 1) base = 7;
  else if (carga <= 2) base = 5;
  else if (carga <= 3) base = 4;
  else base = 3;

  const mult = MULT_CATEGORIA[String(categoriaGanado).toLowerCase()] ?? 1.0;
  return Math.max(2, Math.round(base * mult));
}

/**
 * @param {number} diasDescanso
 * @param {number} diasNecesarios
 * @returns {'listo'|'justo'|'forzado'}
 */
function clasificarEstadoEntrada(diasDescanso, diasNecesarios) {
  if (diasDescanso >= diasNecesarios) return "listo";
  if (diasDescanso >= diasNecesarios * 0.85) return "justo";
  return "forzado";
}

function estadoOrden(estado) {
  if (estado === "listo") return 0;
  if (estado === "justo") return 1;
  return 2;
}

function nombrePotrero(p) {
  return p.nombre ?? p.name ?? p.id ?? "";
}

function ultimaSalidaDe(p) {
  return p.ultima_salida ?? p.ultimaSalida ?? null;
}

function evDe(p) {
  const v = Number(p.ev_acumulado ?? p.evAcumulado);
  return Number.isFinite(v) ? v : 0;
}

function calibracionFallback() {
  return {
    diasDescansoPromedio: 30,
    diasDescansoAjustado: {
      verano: 30,
      otonio: 30,
      invierno: 30,
      primavera: 30,
    },
    lluviaPorEpoca: {
      verano: null,
      otonio: null,
      invierno: null,
      primavera: null,
    },
    lluviaPromedioMensual: null,
    confianza: "baja",
    ciclosAnalizados: 0,
    ultimaActualizacion: new Date().toISOString(),
  };
}

/**
 * @param {object} campo
 * @param {Array<object>} potreros
 * @param {Record<string, Array<object>>} eventosPorPotrero
 * @param {object} [opciones]
 */
export async function generarPlan(campo, potreros, eventosPorPotrero, opciones) {
  const {
    cabezas = 0,
    diasHorizonte = 60,
    categoriaGanado = "vaca",
    potreroActual = null,
  } = opciones ?? {};

  const coords = getCoordenadasCampo(campo);

  const pCal = calibrarCampo(campo, potreros ?? [], eventosPorPotrero ?? {})
    .catch((e) => {
      console.error("generarPlan: calibrarCampo", e);
      return null;
    });

  const pLluv = coords
    ? getLluviaUltimos30Dias(coords.lat, coords.lng).catch((e) => {
      console.error("generarPlan: getLluviaUltimos30Dias", e);
      return null;
    })
    : Promise.resolve(null);

  const pPron = coords
    ? getPronostico(coords.lat, coords.lng, 14).catch((e) => {
      console.error("generarPlan: getPronostico", e);
      return null;
    })
    : Promise.resolve(null);

  const [calibracionRaw, lluviaReciente, pronostico] = await Promise.all([
    pCal,
    pLluv,
    pPron,
  ]);

  const calibracion = calibracionRaw ?? calibracionFallback();

  let lluviaPronosticada7dias = null;
  if (Array.isArray(pronostico) && pronostico.length > 0) {
    lluviaPronosticada7dias = pronostico
      .slice(0, 7)
      .reduce((s, x) => s + (Number(x.mm) || 0), 0);
  }

  const hoy = hoyISO();
  const horizonEnd = addCalendarDays(hoy, diasHorizonte);
  const epocaHoy = getEpocaActual();
  const diasNecInicial = ajustarDiasDescanso(
    calibracion,
    epocaHoy,
    lluviaReciente,
  );

  const lista = Array.isArray(potreros) ? [...potreros] : [];

  /** @type {Array<object & { _simUltimaSalida: string | null }>} */
  const working = lista.map((p) => ({
    ...p,
    _simUltimaSalida: ultimaSalidaDe(p),
  }));

  /** @type {Array<{ id: string, nombre: string, estado: string, ev: number }>} */
  const sortables = working.map((p) => {
    const us = p._simUltimaSalida;
    const diasDescanso = us
      ? calendarDaysBetween(new Date(us), new Date(hoy))
      : 99999;

    const estado = clasificarEstadoEntrada(diasDescanso, diasNecInicial);

    return {
      ref: p,
      id: p.id,
      nombre: nombrePotrero(p),
      estado,
      ev: evDe(p),
    };
  });

  sortables.sort((a, b) => {
    const de = estadoOrden(a.estado) - estadoOrden(b.estado);
    if (de !== 0) return de;
    return b.ev - a.ev;
  });

  if (potreroActual) {
    const idx = sortables.findIndex((s) => s.id === potreroActual);
    if (idx >= 0) {
      const [x] = sortables.splice(idx, 1);
      sortables.push(x);
    }
  }

  /** @type {Array<object>} */
  const queue = sortables.map((s) => s.ref);

  /** @type {Array<object>} */
  const turnos = [];
  let currentEntrada = hoy;
  let orden = 1;
  const maxTurnos = 500;

  while (queue.length > 0 && orden <= maxTurnos) {
    if (currentEntrada >= horizonEnd) break;

    const p = queue.shift();
    if (!p?.id) break;

    const fechaEntradaEstimada = currentEntrada;
    const diasOc = diasOcupacionPotrero(p, cabezas, categoriaGanado);
    const fechaSalidaEstimada = addCalendarDays(fechaEntradaEstimada, diasOc);

    const us = p._simUltimaSalida;
    const diasDescansoAntes = us
      ? calendarDaysBetween(new Date(us), new Date(fechaEntradaEstimada))
      : 99999;

    const epEntrada = epocaDesdeFechaIso(fechaEntradaEstimada);
    const diasNec = ajustarDiasDescanso(
      calibracion,
      epEntrada,
      lluviaReciente,
    );
    const estadoAlEntrar = clasificarEstadoEntrada(
      diasDescansoAntes,
      diasNec,
    );

    /** @type {string[]} */
    const alertas = [];
    if (estadoAlEntrar === "forzado") {
      alertas.push("Potrero sin descanso suficiente");
    }
    if (us && diasDescansoAntes < 15) {
      alertas.push("Descanso muy corto, riesgo de degradación");
    }
    if (evDe(p) < 30) {
      alertas.push("NDVI bajo, pasto escaso al entrar");
    }
    if (
      orden === 1 &&
      lluviaPronosticada7dias != null &&
      lluviaPronosticada7dias < 5
    ) {
      alertas.push("Sin lluvias previstas esta semana");
    }

    turnos.push({
      orden,
      potrero_id: p.id,
      potreroNombre: nombrePotrero(p),
      fechaEntradaEstimada,
      fechaSalidaEstimada,
      diasOcupacion: diasOc,
      diasDescansoAntes: us ? diasDescansoAntes : diasHorizonte,
      estadoAlEntrar,
      alertas,
    });

    p._simUltimaSalida = fechaSalidaEstimada;
    queue.push(p);

    currentEntrada = fechaSalidaEstimada;
    orden += 1;
  }

  const usoCount = {};
  for (const t of turnos) {
    usoCount[t.potrero_id] = (usoCount[t.potrero_id] ?? 0) + 1;
  }
  const potrerosMasUsados = Object.entries(usoCount)
    .filter(([, n]) => n > 1)
    .map(([id]) => nombrePotrero(lista.find((x) => x.id === id) ?? { id }))
    .filter(Boolean);

  /** @type {string[]} */
  const alertasGlobales = [];
  if (calibracion.confianza === "baja") {
    alertasGlobales.push(
      "Plan estimado con pocos datos históricos, mejora con el tiempo",
    );
  }
  if (
    turnos.length > 0 &&
    turnos.every((t) => t.estadoAlEntrar === "forzado")
  ) {
    alertasGlobales.push(
      "Carga animal muy alta para la cantidad de potreros disponibles",
    );
  }
  if (
    lluviaReciente != null &&
    Number.isFinite(lluviaReciente) &&
    lluviaReciente < 20
  ) {
    alertasGlobales.push(
      "Sequía reciente, monitorear recuperación del pasto",
    );
  }

  return {
    fechaGeneracion: new Date().toISOString(),
    diasHorizonte,
    calibracion,
    clima: {
      lluviaReciente,
      pronostico,
      lluviaPronosticada7dias,
    },
    turnos,
    resumen: {
      totalTurnos: turnos.length,
      potrerosMasUsados,
      epocaActual: epocaHoy,
      confianzaCalibracion: calibracion.confianza ?? "baja",
      alertasGlobales,
    },
  };
}
