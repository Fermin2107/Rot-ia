// Cola local de eventos para registrar sin señal. Cada fila lleva `datos.clientId`;
// al sincronizar se verifica si ya existe antes de insertar, así un reintento
// después de un corte a mitad de camino no duplica registros.
const CLAVE = "rotia_cola_eventos_v1";

function leer() {
  try {
    const raw = localStorage.getItem(CLAVE);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function escribir(arr) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(arr));
  } catch {
    /* almacenamiento lleno o bloqueado: la cola queda en memoria de esta sesión */
  }
}

export function pendientes() {
  return leer().map((x) => x.fila);
}

export function encolar(filas) {
  const cola = leer();
  for (const fila of filas) cola.push({ fila, intentos: 0 });
  escribir(cola);
}

export function esErrorDeRed(error) {
  if (!error) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = String(error.message ?? error).toLowerCase();
  return msg.includes("failed to fetch") || msg.includes("network") || msg.includes("load failed") || msg.includes("timeout");
}

/**
 * Inserta filas o, si no hay red, las deja en la cola.
 * @returns {Promise<{ ok: boolean, encolado?: boolean, error?: string }>}
 */
export async function insertarOEncolar(supabase, filas) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    encolar(filas);
    return { ok: true, encolado: true };
  }
  try {
    const { error } = await supabase.from("eventos").insert(filas);
    if (!error) return { ok: true };
    if (esErrorDeRed(error)) {
      encolar(filas);
      return { ok: true, encolado: true };
    }
    if (error.code === "23514") {
      return {
        ok: false,
        error: "La base de datos todavía no acepta este tipo de registro: falta aplicar la migración del motor v2 (ver docs/informe-rotia.md).",
      };
    }
    return { ok: false, error: error.message ?? "No se pudo guardar" };
  } catch (e) {
    if (esErrorDeRed(e)) {
      encolar(filas);
      return { ok: true, encolado: true };
    }
    return { ok: false, error: e?.message ?? "No se pudo guardar" };
  }
}

/**
 * Envía la cola en orden. Se detiene ante un error de red; las filas con error
 * de datos (p. ej. permisos) quedan marcadas para revisión y no bloquean al resto.
 * @returns {Promise<{ enviados: number, quedan: number, conError: number }>}
 */
export async function sincronizar(supabase) {
  const cola = leer();
  if (cola.length === 0) return { enviados: 0, quedan: 0, conError: 0 };
  const quedan = [];
  let enviados = 0;
  let cortado = false;
  for (const item of cola) {
    if (cortado) {
      quedan.push(item);
      continue;
    }
    const clientId = item.fila?.datos?.clientId;
    try {
      if (clientId) {
        const { data: ya, error: errSel } = await supabase
          .from("eventos")
          .select("id")
          .contains("datos", { clientId })
          .limit(1);
        if (errSel) throw errSel;
        if (ya && ya.length > 0) {
          enviados += 1;
          continue;
        }
      }
      const { error } = await supabase.from("eventos").insert(item.fila);
      if (error) throw error;
      enviados += 1;
    } catch (e) {
      if (esErrorDeRed(e)) {
        cortado = true;
        quedan.push(item);
      } else {
        quedan.push({ ...item, intentos: item.intentos + 1, ultimoError: e?.message ?? String(e) });
      }
    }
  }
  escribir(quedan);
  return { enviados, quedan: quedan.length, conError: quedan.filter((x) => x.ultimoError).length };
}
