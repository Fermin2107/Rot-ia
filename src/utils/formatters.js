import { EVENTO_TIPOS, TIPOS_PASTO_OPTIONS } from "../constants";

export function formatNdviWindowDate(iso) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString("es-AR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

export function formatUltimaLluviaLine(ultimoLluvia) {
  if (!ultimoLluvia?.fecha) return "Sin registro de lluvia en este potrero.";
  const mm =
    ultimoLluvia.mm != null && Number.isFinite(Number(ultimoLluvia.mm))
      ? `${ultimoLluvia.mm} mm · `
      : "";
  const fechaStr = formatNdviWindowDate(ultimoLluvia.fecha);
  return `${mm}${fechaStr ?? ""}`.trim() || "Lluvia registrada.";
}

export function formatEventoHistorialFecha(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("es-AR", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function eventoTipoHistorialIcon(tipo) {
  return EVENTO_TIPOS.find((t) => t.id === tipo)?.icon ?? "📌";
}

export function labelTipoPasto(tipoPasto) {
  if (!tipoPasto) return null;
  const o = TIPOS_PASTO_OPTIONS.find((x) => x.id === tipoPasto);
  return o ? o.label : tipoPasto;
}

export function isKnownTipoPastoId(id) {
  return Boolean(id && TIPOS_PASTO_OPTIONS.some((o) => o.id === id));
}

/** Opciones de categoría de hacienda (entrada/salida). */
export const CATEGORIA_HACIENDA_OPTIONS = [
  { id: "vaca_cria", label: "Vaca de cría" },
  { id: "vaca_invernada", label: "Vaca de invernada" },
  { id: "novillo", label: "Novillo" },
  { id: "vaquillona", label: "Vaquillona" },
  { id: "ternero", label: "Ternero/a" },
  { id: "toro", label: "Toro" },
];

/**
 * @param {string} categoria
 * @param {number} n
 */
export function labelHaciendaPlural(categoria, n) {
  const one = n === 1;
  switch (categoria) {
    case "vaca_cria":
      return one ? "vaca de cría" : "vacas de cría";
    case "vaca_invernada":
      return one ? "vaca de invernada" : "vacas de invernada";
    case "novillo":
      return one ? "novillo" : "novillos";
    case "vaquillona":
      return one ? "vaquillona" : "vaquillonas";
    case "ternero":
      return one ? "ternero/a" : "terneros";
    case "toro":
      return one ? "toro" : "toros";
    default:
      return one ? "cabeza" : "cabezas";
  }
}

/**
 * Línea de texto para historial / descripción de movimiento.
 * @param {'entrada'|'salida'} direccion
 * @param {number} cantidad
 * @param {string | null | undefined} categoria
 */
export function formatMovimientoHistorialLine(direccion, cantidad, categoria) {
  const dir = direccion === "entrada" ? "Entrada" : "Salida";
  const n = Number(cantidad);
  if (!Number.isFinite(n)) return "";
  if (categoria && CATEGORIA_HACIENDA_OPTIONS.some((o) => o.id === categoria)) {
    return `${dir} ${n} ${labelHaciendaPlural(categoria, n)}`;
  }
  return `${dir} ${n} cab.`;
}

export function formatEvent(tipo, fields) {
  const hoy = new Date().toLocaleDateString("es-AR", { day: "numeric", month: "short" });
  if (tipo === "lluvia") return `Lluvia ${fields.mm} mm · ${hoy}`;
  if (tipo === "fertilizacion") return `Fertilización: ${fields.producto}, ${fields.dosis} kg/ha · ${hoy}`;
  if (tipo === "movimiento") {
    const line = formatMovimientoHistorialLine(
      fields.direccion,
      Number(fields.cantidad),
      fields.categoria,
    );
    return line ? `${line} · ${hoy}` : `Movimiento · ${hoy}`;
  }
  if (tipo === "foto") return fields.nota ? `Foto: ${fields.nota} · ${hoy}` : `Foto registrada · ${hoy}`;
  return "";
}
