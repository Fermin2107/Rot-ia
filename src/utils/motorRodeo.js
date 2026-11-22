/**
 * Deriva el estado actual del rodeo (cabezas por potrero por categoría)
 * a partir del historial completo de eventos de movimiento.
 * No modifica ningún dato persistido — es pura computación sobre eventos.
 *
 * Transferencias entre lotes: una salida con `destino: { tipo: "lote", potreroId }`
 * implica una entrada en el destino. Las transferencias nuevas se guardan como
 * par salida+entrada con el mismo `transferenciaId`; las salidas viejas sin par
 * generan la entrada implícita para no "perder" animales.
 */

function ordenarPorFecha(movs) {
  return [...movs].sort((a, b) => {
    const ta = new Date(a?.fecha).getTime();
    const tb = new Date(b?.fecha).getTime();
    if (ta !== tb) return ta - tb;
    // Mismo instante: entradas antes que salidas no tiene sentido; salidas primero.
    const da = a?.datos?.direccion === "salida" ? 0 : 1;
    const db = b?.datos?.direccion === "salida" ? 0 : 1;
    return da - db;
  });
}

/**
 * @param {Array<{ potrero_id: string, fecha: string,
 *   datos: { direccion: string, cantidad: number|string, categoria: string,
 *            destino?: { tipo: string, potreroId?: string }, transferenciaId?: string } | null }>} movimientos
 * @returns {{
 *   estado: { [potreroId: string]: { [categoria: string]: number } },
 *   inconsistencias: Array<{ potreroId: string, categoria: string, fecha: string, faltan: number }>,
 *   desdePorPotrero: { [potreroId: string]: string },
 * }}
 */
export function derivarRodeo(movimientos) {
  const estado = {};
  const inconsistencias = [];
  const desdePorPotrero = {};
  if (!Array.isArray(movimientos)) return { estado, inconsistencias, desdePorPotrero };

  const entradasPareadas = new Set();
  for (const m of movimientos) {
    const t = m?.datos?.transferenciaId;
    if (t && m.datos.direccion === "entrada") entradasPareadas.add(t);
  }

  const sumar = (pid, cat, n, fecha) => {
    if (!estado[pid]) estado[pid] = {};
    const antes = estado[pid][cat] ?? 0;
    const despues = antes + n;
    if (despues < 0) {
      inconsistencias.push({ potreroId: pid, categoria: cat, fecha, faltan: -despues });
      estado[pid][cat] = 0;
    } else {
      estado[pid][cat] = despues;
    }
    const total = Object.values(estado[pid]).reduce((s, x) => s + x, 0);
    if (antes === 0 && n > 0 && total === n) desdePorPotrero[pid] = fecha;
    if (total === 0) delete desdePorPotrero[pid];
  };

  for (const mov of ordenarPorFecha(movimientos)) {
    const pid = mov?.potrero_id;
    const d = mov?.datos;
    if (!pid || !d) continue;
    const { direccion, categoria } = d;
    if (!categoria || (direccion !== "entrada" && direccion !== "salida")) continue;
    const n = Number(d.cantidad);
    if (!Number.isFinite(n) || n <= 0) continue;

    if (direccion === "entrada") {
      sumar(pid, categoria, n, mov.fecha);
      continue;
    }
    sumar(pid, categoria, -n, mov.fecha);
    const dest = d.destino;
    const pareada = d.transferenciaId && entradasPareadas.has(d.transferenciaId);
    if (dest?.tipo === "lote" && dest.potreroId && !pareada) {
      sumar(dest.potreroId, categoria, n, mov.fecha);
    }
  }

  return { estado, inconsistencias, desdePorPotrero };
}

/**
 * Hacienda presente en cada potrero al final de cada día del rango.
 * @param {Array<object>} movimientos mismos registros que derivarRodeo
 * @param {string} desde YYYY-MM-DD
 * @param {string} hasta YYYY-MM-DD (inclusive)
 * @returns {{ [potreroId: string]: { [fecha: string]: { [categoria: string]: number } } }}
 */
export function ocupacionDiaria(movimientos, desde, hasta) {
  const out = {};
  if (!Array.isArray(movimientos) || !desde || !hasta) return out;
  const diaDe = (f) => new Date(f).toLocaleDateString("en-CA");
  const porDia = new Map();
  for (const m of movimientos) {
    if (!m?.fecha) continue;
    const k = diaDe(m.fecha);
    if (!porDia.has(k)) porDia.set(k, []);
    porDia.get(k).push(m);
  }
  const previos = movimientos.filter((m) => m?.fecha && diaDe(m.fecha) < desde);
  let acumulados = previos;
  let estado = derivarRodeo(acumulados).estado;
  const fin = new Date(`${hasta}T12:00:00Z`).getTime();
  for (let t = new Date(`${desde}T12:00:00Z`).getTime(); t <= fin; t += 86400000) {
    const f = new Date(t).toISOString().slice(0, 10);
    const delDia = porDia.get(f);
    if (delDia) {
      acumulados = acumulados.concat(delDia);
      estado = derivarRodeo(acumulados).estado;
    }
    for (const [pid, cats] of Object.entries(estado)) {
      const activos = Object.fromEntries(Object.entries(cats).filter(([, n]) => n > 0));
      if (Object.keys(activos).length === 0) continue;
      if (!out[pid]) out[pid] = {};
      out[pid][f] = activos;
    }
  }
  return out;
}

/** Compatibilidad: sólo el estado por potrero. */
export function calcularEstadoRodeo(movimientos) {
  return derivarRodeo(movimientos).estado;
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
