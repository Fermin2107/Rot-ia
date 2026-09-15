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
