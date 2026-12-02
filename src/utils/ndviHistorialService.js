/**
 * Persistencia de NDVI por potrero/parcela (Supabase `ndvi_historial`).
 */

/**
 * @param {string|null|undefined} intervalTo ISO u otro parseable por Date
 * @returns {string} YYYY-MM-DD
 */
export function fechaNdviDesdeRespuesta(intervalTo) {
  if (intervalTo) {
    const d = new Date(intervalTo);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {{
 *   user_id: string,
 *   potrero_id: string,
 *   parcela_id?: string | null,
 *   fecha: string,
 *   ndvi_valor: number,
 *   fuente?: string,
 * }} params
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function guardarNdvi(supabase, params) {
  try {
    const {
      user_id,
      potrero_id,
      parcela_id = null,
      fecha,
      ndvi_valor,
      fuente = "sentinel2",
    } = params;

    if (!user_id || !potrero_id || !fecha) {
      return { ok: false, error: "missing_fields" };
    }

    const v = Number(ndvi_valor);
    if (!Number.isFinite(v)) {
      return { ok: false, error: "bad_ndvi" };
    }
    const clamped = Math.min(1, Math.max(-1, v));

    let q = supabase
      .from("ndvi_historial")
      .select("id")
      .eq("potrero_id", potrero_id)
      .eq("fecha", fecha)
      .limit(1);

    if (parcela_id) {
      q = q.eq("parcela_id", parcela_id);
    } else {
      q = q.is("parcela_id", null);
    }

    const { data: existing, error: selErr } = await q.maybeSingle();
    if (selErr) {
      console.error("guardarNdvi select", selErr);
      return { ok: false, error: selErr.message ?? "select_failed" };
    }

    if (existing?.id) {
      const { error: upErr } = await supabase
        .from("ndvi_historial")
        .update({ ndvi_valor: clamped, fuente })
        .eq("id", existing.id);
      if (upErr) {
        console.error("guardarNdvi update", upErr);
        return { ok: false, error: upErr.message ?? "update_failed" };
      }
    } else {
      const { error: insErr } = await supabase.from("ndvi_historial").insert({
        user_id,
        potrero_id,
        parcela_id: parcela_id ?? null,
        fecha,
        ndvi_valor: clamped,
        fuente,
      });
      if (insErr) {
        console.error("guardarNdvi insert", insErr);
        return { ok: false, error: insErr.message ?? "insert_failed" };
      }
    }

    return { ok: true };
  } catch (e) {
    console.error("guardarNdvi", e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {string} potrero_id
 * @param {number} [dias=90]
 */
export async function getNdviHistorial(supabase, potrero_id, dias = 90) {
  try {
    if (!potrero_id) return [];
    const from = new Date();
    from.setDate(from.getDate() - dias);
    const desde = from.toLocaleDateString("en-CA");

    const { data, error } = await supabase
      .from("ndvi_historial")
      .select("fecha, ndvi_valor, parcela_id")
      .eq("potrero_id", potrero_id)
      .gte("fecha", desde)
      .is("parcela_id", null)
      .order("fecha", { ascending: true });

    if (error) {
      console.error("getNdviHistorial", error);
      return [];
    }
    return data ?? [];
  } catch (e) {
    console.error("getNdviHistorial", e);
    return [];
  }
}

/**
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {string} parcela_id
 * @param {number} [dias=90]
 */
export async function getNdviHistorialParcela(supabase, parcela_id, dias = 90) {
  try {
    if (!parcela_id) return [];
    const from = new Date();
    from.setDate(from.getDate() - dias);
    const desde = from.toLocaleDateString("en-CA");

    const { data, error } = await supabase
      .from("ndvi_historial")
      .select("fecha, ndvi_valor")
      .eq("parcela_id", parcela_id)
      .gte("fecha", desde)
      .order("fecha", { ascending: true });

    if (error) {
      console.error("getNdviHistorialParcela", error);
      return [];
    }
    return data ?? [];
  } catch (e) {
    console.error("getNdviHistorialParcela", e);
    return [];
  }
}

/**
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {string} potrero_id
 */
export async function getUltimoNdvi(supabase, potrero_id) {
  try {
    if (!potrero_id) return null;

    const { data, error } = await supabase
      .from("ndvi_historial")
      .select("fecha, ndvi_valor")
      .eq("potrero_id", potrero_id)
      .is("parcela_id", null)
      .order("fecha", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("getUltimoNdvi", error);
      return null;
    }
    if (!data) return null;
    return {
      fecha: data.fecha,
      ndvi_valor: data.ndvi_valor != null ? Number(data.ndvi_valor) : null,
    };
  } catch (e) {
    console.error("getUltimoNdvi", e);
    return null;
  }
}

/**
 * Persiste NDVI sin bloquear la UI (errores solo en consola).
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {{
 *   potrero_id: string,
 *   parcela_id?: string | null,
 *   meanNdvi: number,
 *   intervalTo?: string | null,
 * }} p
 */
export function persistirNdviSatelliteFireAndForget(supabase, p) {
  void (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) return;
    const fecha = fechaNdviDesdeRespuesta(p.intervalTo);
    const r = await guardarNdvi(supabase, {
      user_id: user.id,
      potrero_id: p.potrero_id,
      parcela_id: p.parcela_id ?? null,
      fecha,
      ndvi_valor: p.meanNdvi,
      fuente: "sentinel2",
    });
    if (!r.ok) {
      console.warn("ndvi_historial:", r.error);
    }
  })();
}

/** Sentinel-2 revisita cada ~5 días: una lectura más nueva no puede existir todavía. */
export const NDVI_MAX_EDAD_CACHE_DIAS = 5;

/**
 * Arma la entrada de `ndviById` desde filas guardadas si la última es reciente.
 * @param {Array<{ fecha: string, ndvi_valor: number|string }>} filas ordenadas por fecha asc
 * @param {Date} [ahora]
 */
export function entradaNdviDesdeHistorial(filas, ahora = new Date(), maxEdadDias = NDVI_MAX_EDAD_CACHE_DIAS) {
  if (!Array.isArray(filas) || filas.length === 0) return null;
  const ultima = filas[filas.length - 1];
  const edad = (ahora.getTime() - new Date(`${ultima.fecha}T12:00:00`).getTime()) / 86400000;
  if (!(edad <= maxEdadDias)) return null;
  const mean = Math.min(1, Math.max(0, Number(ultima.ndvi_valor)));
  if (!Number.isFinite(mean)) return null;
  return {
    status: "ok",
    meanNdvi: mean,
    intervalTo: ultima.fecha,
    desdeCache: true,
    history: filas.map((f) => ({ date: f.fecha, mean: Number(f.ndvi_valor) })).filter((h) => Number.isFinite(h.mean)),
  };
}

/** Lee el NDVI guardado (potrero completo) de varios potreros en una consulta. */
export async function leerNdviRecientes(supabase, potreroIds, dias = 120) {
  const out = {};
  if (!potreroIds?.length) return out;
  try {
    const desde = new Date();
    desde.setDate(desde.getDate() - dias);
    const { data, error } = await supabase
      .from("ndvi_historial")
      .select("potrero_id, fecha, ndvi_valor")
      .in("potrero_id", potreroIds)
      .is("parcela_id", null)
      .gte("fecha", desde.toLocaleDateString("en-CA"))
      .order("fecha", { ascending: true })
      .limit(5000);
    if (error) return out;
    for (const r of data ?? []) {
      if (!out[r.potrero_id]) out[r.potrero_id] = [];
      out[r.potrero_id].push(r);
    }
  } catch {
    /* sin red: se cae al pedido directo */
  }
  return out;
}

/** Guarda la serie devuelta por el satélite (solo fechas que faltan), en una inserción. */
export function persistirSerieNdviFireAndForget(supabase, { potrero_id, puntos }) {
  void (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      if (!userId || !puntos?.length) return;
      const validos = puntos
        .map((p) => ({ fecha: String(p.fecha).slice(0, 10), v: Number(p.valor) }))
        .filter((p) => Number.isFinite(p.v));
      if (!validos.length) return;
      const fechas = validos.map((p) => p.fecha).sort();
      const { data: ya } = await supabase
        .from("ndvi_historial")
        .select("fecha")
        .eq("potrero_id", potrero_id)
        .is("parcela_id", null)
        .gte("fecha", fechas[0])
        .lte("fecha", fechas[fechas.length - 1]);
      const existentes = new Set((ya ?? []).map((r) => r.fecha));
      const vistos = new Set();
      const filas = [];
      for (const p of validos) {
        if (existentes.has(p.fecha) || vistos.has(p.fecha)) continue;
        vistos.add(p.fecha);
        filas.push({
          user_id: userId, potrero_id, parcela_id: null, fecha: p.fecha,
          ndvi_valor: Math.min(1, Math.max(-1, p.v)), fuente: "sentinel2",
        });
      }
      if (filas.length) {
        const { error } = await supabase.from("ndvi_historial").insert(filas);
        if (error) console.warn("ndvi_historial (serie):", error.message);
      }
    } catch (e) {
      console.warn("persistirSerieNdvi", e);
    }
  })();
}
