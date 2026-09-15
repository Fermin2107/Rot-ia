/**
 * Deriva el estado actual del rodeo (cabezas por potrero por categoría)
 * a partir del historial completo de eventos de movimiento.
 * No modifica ningún dato persistido — es pura computación sobre eventos.
 */

/**
 * @param {Array<{
 *   potrero_id: string,
 *   datos: { direccion: string, cantidad: number|string, categoria: string } | null,
 *   fecha: string,
 * }>} movimientos
 * @returns {{ [potreroId: string]: { [categoria: string]: number } }}
 */
export function calcularEstadoRodeo(movimientos) {
  if (!Array.isArray(movimientos)) return {};
  const estado = {};
  for (const mov of movimientos) {
    const pid = mov?.potrero_id;
    const d = mov?.datos;
    if (!pid || !d) continue;
    const { direccion, cantidad, categoria } = d;
    if (!categoria || (direccion !== "entrada" && direccion !== "salida")) continue;
    const n = Number(cantidad);
    if (!Number.isFinite(n) || n <= 0) continue;

    if (!estado[pid]) estado[pid] = {};
    if (!estado[pid][categoria]) estado[pid][categoria] = 0;

    if (direccion === "entrada") {
      estado[pid][categoria] += n;
    } else {
      estado[pid][categoria] -= n;
    }
  }

  // Clamp negatives: historial incompleto no genera conteos negativos
  for (const pid of Object.keys(estado)) {
    for (const cat of Object.keys(estado[pid])) {
      estado[pid][cat] = Math.max(0, estado[pid][cat]);
    }
  }

  return estado;
}

/**
 * Agrega el rodeo de todos los potreros → total por categoría del campo.
 * @param {{ [potreroId: string]: { [categoria: string]: number } }} estadoRodeo
 * @returns {{ [categoria: string]: number }}
 */
export function calcularRodeoTotal(estadoRodeo) {
  const total = {};
  for (const porCategoria of Object.values(estadoRodeo)) {
    for (const [cat, n] of Object.entries(porCategoria)) {
      if (n > 0) total[cat] = (total[cat] ?? 0) + n;
    }
  }
  return total;
}

/**
 * True si hay al menos un animal registrado en el campo.
 * @param {{ [potreroId: string]: { [categoria: string]: number } }} estadoRodeo
 */
export function hayHaciendaDerivada(estadoRodeo) {
  for (const porCategoria of Object.values(estadoRodeo)) {
    for (const n of Object.values(porCategoria)) {
      if (n > 0) return true;
    }
  }
  return false;
}
