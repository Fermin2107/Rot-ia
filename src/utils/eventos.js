import { formatEvent, formatMovimientoHistorialLine } from "./formatters";

function nuevoId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Filas a insertar en `eventos` para una operación. Una transferencia entre
 * lotes genera dos filas (salida + entrada) con el mismo `transferenciaId`,
 * así el rodeo derivado conserva los animales.
 *
 * @param {{ tipo: string, fields: object, potreroId: string, userId?: string|null,
 *           fechaIso?: string, nombreDestino?: string|null, nombreOrigen?: string|null }} p
 */
export function construirFilasEvento(p) {
  const fecha = p.fechaIso ?? new Date().toISOString();
  const { tipo, fields } = p;
  const base = { user_id: p.userId ?? null, fecha };

  if (tipo === "movimiento" && fields.direccion === "salida" && fields.destino?.tipo === "lote" && fields.destino.potreroId) {
    const transferenciaId = nuevoId();
    const linea = formatMovimientoHistorialLine("salida", Number(fields.cantidad), fields.categoria);
    const comun = { cantidad: fields.cantidad, categoria: fields.categoria, transferenciaId };
    return [
      {
        ...base,
        potrero_id: p.potreroId,
        tipo: "movimiento",
        categoria: fields.categoria,
        parcela_id: fields.parcelaId ?? null,
        descripcion: `${linea} → ${p.nombreDestino ?? "otro lote"}`,
        datos: { ...fields, ...comun, direccion: "salida", clientId: nuevoId() },
      },
      {
        ...base,
        potrero_id: fields.destino.potreroId,
        tipo: "movimiento",
        categoria: fields.categoria,
        parcela_id: null,
        descripcion: `${formatMovimientoHistorialLine("entrada", Number(fields.cantidad), fields.categoria)} ← ${p.nombreOrigen ?? "otro lote"}`,
        datos: { ...comun, direccion: "entrada", origen: { tipo: "lote", potreroId: p.potreroId }, clientId: nuevoId() },
      },
    ];
  }

  return [
    {
      ...base,
      potrero_id: p.potreroId,
      tipo,
      datos: { ...fields, clientId: nuevoId() },
      descripcion: formatEvent(tipo, fields),
      parcela_id: tipo === "movimiento" && fields.parcelaId ? fields.parcelaId : null,
      categoria: tipo === "movimiento" && fields.categoria ? fields.categoria : null,
    },
  ];
}
