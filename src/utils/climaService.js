/**
 * Cliente Open-Meteo (sin API key) — lluvia + temperatura.
 * Fetch desde el cliente (no requiere secretos). Persistencia opcional en
 * `clima_historial` para no reconsultar y acumular histórico.
 */

import { BALANCE_HORIZONTE_DIAS } from "../constants";

const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora
const TZ_AR = "America/Argentina/Buenos_Aires";

/** @type {Map<string, { ts: number, value: unknown }>} */
const cache = new Map();

function cacheKey(funcName, lat, lng, paramStr) {
  return `${lat}_${lng}_${funcName}_${paramStr}`;
}

/**
 * @template T
 * @param {string} funcName
 * @param {number} lat
 * @param {number} lng
 * @param {string} paramStr
 * @param {() => Promise<T | null>} producer
 * @returns {Promise<T | null>}
 */
async function withCache(funcName, lat, lng, paramStr, producer) {
  const key = cacheKey(funcName, lat, lng, paramStr);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.ts < CACHE_TTL_MS) {
    return /** @type {T | null} */ (hit.value);
  }
  const value = await producer();
  if (value != null) {
    cache.set(key, { ts: now, value });
  }
  return value;
}

/** @param {Date} d */
function toIsoDateLocalAr(d) {
  return d.toLocaleDateString("en-CA", { timeZone: TZ_AR });
}

function ayerBuenosAires() {
  const now = new Date();
  const y = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return toIsoDateLocalAr(y);
}

function startDateMenosMeses(endIso, meses) {
  const [y, m, d] = endIso.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCMonth(base.getUTCMonth() - meses);
  const yy = base.getUTCFullYear();
  const mm = String(base.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(base.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function isoMenosDias(endIso, dias) {
  const [y, m, d] = endIso.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCDate(base.getUTCDate() - dias);
  const yy = base.getUTCFullYear();
  const mm = String(base.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(base.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * @param {number} lat
 * @param {number} lng
 * @param {string} startDate
 * @param {string} endDate
 * @returns {Promise<Array<{ fecha: string, mm: number, tempMedia: number | null }> | null>}
 */
async function fetchArchiveDaily(lat, lng, startDate, endDate) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    start_date: startDate,
    end_date: endDate,
    daily: "precipitation_sum,temperature_2m_mean",
    timezone: TZ_AR,
  });
  const res = await fetch(`${ARCHIVE_URL}?${params}`);
  if (!res.ok) {
    console.error("Open-Meteo archive HTTP", res.status, await res.text().catch(() => ""));
    return null;
  }
  const json = await res.json();
  const times = json.daily?.time;
  const prec = json.daily?.precipitation_sum;
  const temps = json.daily?.temperature_2m_mean;
  if (!Array.isArray(times) || !Array.isArray(prec)) {
    console.error("Open-Meteo archive: respuesta inesperada", json);
    return null;
  }
  return times.map((fecha, i) => {
    const v = prec[i];
    const mm = v != null && Number.isFinite(Number(v)) ? Number(v) : 0;
    const tRaw = Array.isArray(temps) ? temps[i] : null;
    const tempMedia =
      tRaw != null && Number.isFinite(Number(tRaw)) ? Number(tRaw) : null;
    return { fecha, mm, tempMedia };
  });
}

/**
 * Lluvias diarias históricas (archivo).
 * @param {number} lat
 * @param {number} lng
 * @param {number} [meses=12]
 * @returns {Promise<Array<{ fecha: string, mm: number, tempMedia?: number | null }> | null>}
 */
export async function getLluviasHistoricas(lat, lng, meses = 12) {
  const paramStr = String(meses);
  return withCache("getLluviasHistoricas", lat, lng, paramStr, async () => {
    try {
      const endDate = ayerBuenosAires();
      const startDate = startDateMenosMeses(endDate, meses);
      return await fetchArchiveDaily(lat, lng, startDate, endDate);
    } catch (e) {
      console.error("getLluviasHistoricas", e);
      return null;
    }
  });
}

/**
 * Pronóstico diario de precipitación y temperatura media.
 * @param {number} lat
 * @param {number} lng
 * @param {number} [dias=16]
 * @returns {Promise<Array<{ fecha: string, mm: number, tempMedia: number | null }> | null>}
 */
export async function getPronostico(lat, lng, dias = BALANCE_HORIZONTE_DIAS) {
  const paramStr = String(dias);
  return withCache("getPronostico", lat, lng, paramStr, async () => {
    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lng),
        daily: "precipitation_sum,temperature_2m_mean",
        forecast_days: String(Math.min(16, Math.max(1, dias))),
        timezone: TZ_AR,
      });
      const res = await fetch(`${FORECAST_URL}?${params}`);
      if (!res.ok) {
        console.error("Open-Meteo forecast HTTP", res.status, await res.text().catch(() => ""));
        return null;
      }
      const json = await res.json();
      const times = json.daily?.time;
      const prec = json.daily?.precipitation_sum;
      const temps = json.daily?.temperature_2m_mean;
      if (!Array.isArray(times) || !Array.isArray(prec)) {
        console.error("Open-Meteo forecast: respuesta inesperada", json);
        return null;
      }
      return times.map((fecha, i) => {
        const v = prec[i];
        const mm = v != null && Number.isFinite(Number(v)) ? Number(v) : 0;
        const tRaw = Array.isArray(temps) ? temps[i] : null;
        const tempMedia =
          tRaw != null && Number.isFinite(Number(tRaw)) ? Number(tRaw) : null;
        return { fecha, mm, tempMedia };
      });
    } catch (e) {
      console.error("getPronostico", e);
      return null;
    }
  });
}

/**
 * Totales mensuales de mm (estacionalidad).
 * @param {number} lat
 * @param {number} lng
 * @param {number} [anios=2]
 * @returns {Promise<Record<string, number> | null>}
 */
export async function getLluviasPorMes(lat, lng, anios = 2) {
  const paramStr = String(anios);
  return withCache("getLluviasPorMes", lat, lng, paramStr, async () => {
    try {
      const diario = await getLluviasHistoricas(lat, lng, anios * 12);
      if (!diario) return null;
      /** @type {Record<string, number>} */
      const porMes = {};
      for (const { fecha, mm } of diario) {
        const key = fecha.slice(0, 7);
        porMes[key] = (porMes[key] ?? 0) + mm;
      }
      return porMes;
    } catch (e) {
      console.error("getLluviasPorMes", e);
      return null;
    }
  });
}

/**
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<number | null>}
 */
export async function getLluviaUltimos30Dias(lat, lng) {
  const paramStr = "1";
  return withCache("getLluviaUltimos30Dias", lat, lng, paramStr, async () => {
    try {
      const daily = await getLluviasHistoricas(lat, lng, 1);
      if (!daily) return null;
      return daily.reduce((acc, d) => acc + (Number(d.mm) || 0), 0);
    } catch (e) {
      console.error("getLluviaUltimos30Dias", e);
      return null;
    }
  });
}

/**
 * Lluvia acumulada en los últimos `dias` (hasta ayer).
 * @param {number} lat
 * @param {number} lng
 * @param {number} [dias=14]
 * @returns {Promise<number | null>}
 */
export async function getLluviaAcumuladaDias(lat, lng, dias = 14) {
  const paramStr = String(dias);
  return withCache("getLluviaAcumuladaDias", lat, lng, paramStr, async () => {
    try {
      const endDate = ayerBuenosAires();
      const startDate = isoMenosDias(endDate, Math.max(0, dias - 1));
      const daily = await fetchArchiveDaily(lat, lng, startDate, endDate);
      if (!daily) return null;
      return daily.reduce((acc, d) => acc + (Number(d.mm) || 0), 0);
    } catch (e) {
      console.error("getLluviaAcumuladaDias", e);
      return null;
    }
  });
}

/**
 * Persistencia best-effort en `clima_historial` (no bloquea ni lanza).
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {{ user_id: string, campo_id: string, rows: Array<{ fecha: string, mm?: number, tempMedia?: number | null }> }} p
 */
export async function persistirClimaHistorial(supabase, p) {
  try {
    if (!p?.user_id || !p?.campo_id || !Array.isArray(p.rows) || p.rows.length === 0) {
      return { ok: false };
    }
    const payload = p.rows.map((r) => ({
      user_id: p.user_id,
      campo_id: p.campo_id,
      fecha: r.fecha,
      lluvia_mm: r.mm != null ? Number(r.mm) : null,
      temp_media: r.tempMedia != null ? Number(r.tempMedia) : null,
      fuente: "open-meteo",
    }));
    const { error } = await supabase
      .from("clima_historial")
      .upsert(payload, { onConflict: "campo_id,fecha,fuente" });
    if (error) {
      console.warn("persistirClimaHistorial", error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (e) {
    console.warn("persistirClimaHistorial", e);
    return { ok: false };
  }
}

const DAILY_MOTOR = [
  "precipitation_sum",
  "temperature_2m_mean",
  "shortwave_radiation_sum",
  "et0_fao_evapotranspiration",
].join(",");

/**
 * Serie diaria para el motor v2 en una sola llamada: últimos 92 días + 16 de
 * pronóstico (endpoint forecast con past_days, sin el atraso del archivo).
 * @returns {Promise<{ historico: Array<object>, pronostico: Array<object>, fuente: string } | null>}
 */
export async function getClimaDiarioMotor(lat, lng) {
  return withCache("getClimaDiarioMotor", lat, lng, "92_16", async () => {
    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lng),
        daily: DAILY_MOTOR,
        past_days: "92",
        forecast_days: "16",
        timezone: TZ_AR,
      });
      const res = await fetch(`${FORECAST_URL}?${params}`);
      if (!res.ok) {
        console.error("Open-Meteo motor HTTP", res.status);
        return null;
      }
      const json = await res.json();
      const d = json.daily;
      if (!Array.isArray(d?.time)) return null;
      const num = (arr, i) => {
        const v = Array.isArray(arr) ? arr[i] : null;
        return v != null && Number.isFinite(Number(v)) ? Number(v) : null;
      };
      const hoy = toIsoDateLocalAr(new Date());
      const filas = d.time.map((fecha, i) => ({
        fecha,
        lluviaMm: num(d.precipitation_sum, i) ?? 0,
        tempMedia: num(d.temperature_2m_mean, i),
        radiacionMJ: num(d.shortwave_radiation_sum, i),
        et0Mm: num(d.et0_fao_evapotranspiration, i),
      }));
      return {
        historico: filas.filter((f) => f.fecha < hoy),
        pronostico: filas.filter((f) => f.fecha >= hoy),
        fuente: "open-meteo",
      };
    } catch (e) {
      console.error("getClimaDiarioMotor", e);
      return null;
    }
  });
}

/**
 * Paquete climático para el motor: histórico reciente + pronóstico.
 * Si falla Open-Meteo, retorna nulls (el motor usa fallback estacional).
 *
 * @param {number} lat
 * @param {number} lng
 * @param {{
 *   supabase?: import("@supabase/supabase-js").SupabaseClient | null,
 *   user_id?: string | null,
 *   campo_id?: string | null,
 * }} [opts]
 */
export async function getClimaParaMotor(lat, lng, opts = {}) {
  try {
    const [hist60, lluvia14d, lluvia30d, pronostico] = await Promise.all([
      getLluviasHistoricas(lat, lng, 2),
      getLluviaAcumuladaDias(lat, lng, 14),
      getLluviaUltimos30Dias(lat, lng),
      getPronostico(lat, lng, BALANCE_HORIZONTE_DIAS),
    ]);

    let tempMedia14d = null;
    if (Array.isArray(hist60) && hist60.length > 0) {
      const end = ayerBuenosAires();
      const start = isoMenosDias(end, 13);
      const slice = hist60.filter((d) => d.fecha >= start && d.fecha <= end);
      const temps = slice
        .map((d) => d.tempMedia)
        .filter((t) => t != null && Number.isFinite(t));
      if (temps.length > 0) {
        tempMedia14d = temps.reduce((a, b) => a + b, 0) / temps.length;
      }
    }

    if (opts.supabase && opts.user_id && opts.campo_id && Array.isArray(hist60)) {
      const recientes = hist60.slice(-60);
      void persistirClimaHistorial(opts.supabase, {
        user_id: opts.user_id,
        campo_id: opts.campo_id,
        rows: recientes,
      });
    }

    return {
      lluvia14d: lluvia14d,
      lluvia30d: lluvia30d,
      tempMedia14d,
      historico: hist60,
      pronostico,
      fuente: "open-meteo",
    };
  } catch (e) {
    console.error("getClimaParaMotor", e);
    return {
      lluvia14d: null,
      lluvia30d: null,
      tempMedia14d: null,
      historico: null,
      pronostico: null,
      fuente: null,
    };
  }
}
