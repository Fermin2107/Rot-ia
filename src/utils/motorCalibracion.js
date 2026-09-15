import { calendarDaysBetween } from "./geo";
import { getLluviasPorMes } from "./climaService";

const EPOCAS = ["verano", "otonio", "invierno", "primavera"];

/** @param {number} month 1-12 */
function mesAEpoca(month) {
  if (month === 12 || month <= 2) return "verano";
  if (month <= 5) return "otonio";
  if (month <= 8) return "invierno";
  return "primavera";
}

/** @returns {'verano'|'otonio'|'invierno'|'primavera'} */
export function getEpocaActual() {
  const m = new Date().getMonth() + 1;
  return mesAEpoca(m);
}

/**
 * @param {string|Date} fechaIso
 * @returns {number} mes 1-12 (local)
 */
function mesDeFecha(fechaIso) {
  const d = typeof fechaIso === "string" ? new Date(fechaIso) : fechaIso;
  return d.getMonth() + 1;
}

/**
 * @param {Record<string, number>|null|undefined} porMes
 * @returns {{ lluviaPromedioMensual: number|null, lluviaPorEpoca: Record<string, number|null> }}
 */
function agregarLluviasDesdePorMes(porMes) {
  const vacio = {
    lluviaPromedioMensual: null,
    lluviaPorEpoca: { verano: null, otonio: null, invierno: null, primavera: null },
  };
  if (!porMes || typeof porMes !== "object") return vacio;

  const valores = Object.values(porMes).filter((v) => Number.isFinite(v));
  if (valores.length === 0) return vacio;

  const lluviaPromedioMensual =
    valores.reduce((a, b) => a + b, 0) / valores.length;

  /** @type {Record<string, number[]>} */
  const porEpocaVals = { verano: [], otonio: [], invierno: [], primavera: [] };
  for (const key of Object.keys(porMes)) {
    const mm = porMes[key];
    if (!Number.isFinite(mm)) continue;
    const parts = key.split("-");
    const monthNum = parseInt(parts[1], 10);
    if (!Number.isFinite(monthNum)) continue;
    const ep = mesAEpoca(monthNum);
    porEpocaVals[ep].push(mm);
  }

  /** @type {Record<string, number|null>} */
  const lluviaPorEpoca = {
    verano: null,
    otonio: null,
    invierno: null,
    primavera: null,
  };
  for (const ep of EPOCAS) {
    const arr = porEpocaVals[ep];
    lluviaPorEpoca[ep] = arr.length > 0
      ? arr.reduce((a, b) => a + b, 0) / arr.length
      : null;
  }

  return { lluviaPromedioMensual, lluviaPorEpoca };
}

/**
 * Centro aproximado de un polígono GeoJSON (anillo exterior).
 * Coordenadas en orden GeoJSON [lng, lat].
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
function getLatLngCampo(campo) {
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

/**
 * @param {'entrada'|'salida'|'lluvia'|'fertilizacion'} a
 * @param {'entrada'|'salida'|'lluvia'|'fertilizacion'} b
 */
function cmpFecha(a, b) {
  const ta = new Date(a.fecha).getTime();
  const tb = new Date(b.fecha).getTime();
  return ta - tb;
}

/** Normaliza tipo app (`movimiento` + dirección) o legado (`entrada`/`salida`). */
function direccionEvento(ev) {
  const t = String(ev?.tipo ?? "").toLowerCase();
  if (t === "entrada" || t === "salida") return t;
  if (t === "movimiento") {
    const d = String(ev?.datos?.direccion ?? ev?.direccion ?? "").toLowerCase();
    if (d === "entrada" || d === "salida") return d;
  }
  return null;
}

/**
 * @param {object} calibracion
 * @param {'verano'|'otonio'|'invierno'|'primavera'} epocaActual
 * @param {number|null|undefined} lluviaReciente mm últimos ~30 días
 * @returns {number}
 */
export function ajustarDiasDescanso(calibracion, epocaActual, lluviaReciente) {
  const fallback = Number(calibracion?.diasDescansoPromedio) || 30;
  let base = calibracion?.diasDescansoAjustado?.[epocaActual];
  if (!Number.isFinite(base)) base = fallback;

  const ref = calibracion?.lluviaPorEpoca?.[epocaActual];
  const refNum = Number(ref);

  if (
    lluviaReciente != null &&
    Number.isFinite(lluviaReciente) &&
    Number.isFinite(refNum) &&
    refNum > 0
  ) {
    if (lluviaReciente > refNum * 1.3) base *= 0.85;
    else if (lluviaReciente < refNum * 0.7) base *= 1.2;
  }

  const out = Math.round(base);
  return Math.min(90, Math.max(10, out));
}

/**
 * Calibración de descanso y lluvia por historial de eventos + Open-Meteo.
 *
 * @param {object} campo Registro campo Supabase (lat/lng o polígono GeoJSON)
 * @param {Array<{ id: string }>} potreros Potreros del campo
 * @param {Record<string, Array<{ potrero_id?: string, tipo: string, fecha: string }>>} eventosPorPotrero
 * @returns {Promise<object>}
 */
export async function calibrarCampo(campo, potreros, eventosPorPotrero) {
  const ultimaActualizacion = new Date().toISOString();

  /** @type {Array<{ diasDescanso: number, epocaSalida: string }>} */
  const ciclos = [];

  const listaPotreros = Array.isArray(potreros) ? potreros : [];
  for (const p of listaPotreros) {
    const pid = p?.id;
    if (!pid) continue;
    const raw = eventosPorPotrero?.[pid];
    if (!Array.isArray(raw) || raw.length === 0) continue;

    const ordenados = [...raw].sort(cmpFecha);
    for (let i = 0; i < ordenados.length; i++) {
      const ev = ordenados[i];
      if (direccionEvento(ev) !== "salida") continue;
      let entrada = null;
      for (let j = i + 1; j < ordenados.length; j++) {
        if (direccionEvento(ordenados[j]) === "entrada") {
          entrada = ordenados[j];
          break;
        }
      }
      if (!entrada) continue;

      const diasDescanso = calendarDaysBetween(
        new Date(ev.fecha),
        new Date(entrada.fecha),
      );
      if (diasDescanso < 5 || diasDescanso > 180) continue;

      const epocaSalida = mesAEpoca(mesDeFecha(ev.fecha));
      ciclos.push({ diasDescanso, epocaSalida });
    }
  }

  const ciclosAnalizados = ciclos.length;

  const defaultsAjuste = () => ({
    verano: 30,
    otonio: 30,
    invierno: 30,
    primavera: 30,
  });

  if (ciclosAnalizados < 1) {
    let lluviaPromedioMensual = null;
    /** @type {Record<string, number|null>} */
    let lluviaPorEpoca = { verano: null, otonio: null, invierno: null, primavera: null };

    const ll = getLatLngCampo(campo);
    if (ll) {
      try {
        const porMes = await getLluviasPorMes(ll.lat, ll.lng, 2);
        const agg = agregarLluviasDesdePorMes(porMes);
        lluviaPromedioMensual = agg.lluviaPromedioMensual;
        lluviaPorEpoca = agg.lluviaPorEpoca;
        for (const ep of EPOCAS) {
          if (lluviaPorEpoca[ep] == null && lluviaPromedioMensual != null) {
            lluviaPorEpoca[ep] = lluviaPromedioMensual;
          }
        }
      } catch (e) {
        console.error("calibrarCampo: Open-Meteo", e);
      }
    }

    return {
      diasDescansoPromedio: 30,
      diasDescansoAjustado: defaultsAjuste(),
      lluviaPromedioMensual,
      lluviaPorEpoca,
      confianza: "baja",
      ciclosAnalizados: 0,
      ultimaActualizacion,
    };
  }

  const sumD = ciclos.reduce((a, c) => a + c.diasDescanso, 0);
  const diasDescansoPromedio = sumD / ciclosAnalizados;

  /** @type {Record<string, number[]>} */
  const porEpoca = { verano: [], otonio: [], invierno: [], primavera: [] };
  for (const c of ciclos) {
    porEpoca[c.epocaSalida].push(c.diasDescanso);
  }

  /** @type {Record<string, number>} */
  const diasDescansoAjustado = {
    verano: diasDescansoPromedio,
    otonio: diasDescansoPromedio,
    invierno: diasDescansoPromedio,
    primavera: diasDescansoPromedio,
  };
  for (const ep of EPOCAS) {
    const arr = porEpoca[ep];
    if (arr.length > 0) {
      diasDescansoAjustado[ep] = arr.reduce((a, b) => a + b, 0) / arr.length;
    }
  }

  let lluviaPromedioMensual = null;
  let lluviaPorEpoca = { verano: null, otonio: null, invierno: null, primavera: null };

  const coords = getLatLngCampo(campo);
  if (coords) {
    try {
      const porMes = await getLluviasPorMes(coords.lat, coords.lng, 2);
      const agg = agregarLluviasDesdePorMes(porMes);
      lluviaPromedioMensual = agg.lluviaPromedioMensual;
      lluviaPorEpoca = agg.lluviaPorEpoca;
    } catch (e) {
      console.error("calibrarCampo: Open-Meteo", e);
    }
  }

  for (const ep of EPOCAS) {
    if (lluviaPorEpoca[ep] == null && lluviaPromedioMensual != null) {
      lluviaPorEpoca[ep] = lluviaPromedioMensual;
    }
  }

  /** @type {'alta'|'media'|'baja'} */
  let confianza = "baja";
  if (ciclosAnalizados >= 8) confianza = "alta";
  else if (ciclosAnalizados >= 3) confianza = "media";

  return {
    diasDescansoPromedio,
    diasDescansoAjustado,
    lluviaPromedioMensual,
    lluviaPorEpoca,
    confianza,
    ciclosAnalizados,
    ultimaActualizacion,
  };
}
