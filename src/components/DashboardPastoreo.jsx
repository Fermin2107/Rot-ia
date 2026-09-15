import { useState, useEffect, useMemo } from "react";
import { getClimaParaMotor } from "../utils/climaService";
import { getCoordenadasCampo } from "../utils/motorPlanRotacion";
import {
  calcularBalanceCampo,
  demandaDiariaKgMs,
  diasOcupacionEstimados,
  tasaCrecimientoDiaria,
} from "../utils/motorBalance";
import { estimarBiomasaKgMsHa } from "../utils/motorBiomasa";
import { sugerirNParcelasOptimo } from "../utils/motorParcelas";
import { labelHaciendaPlural } from "../utils/formatters";
import { leafletRingAreaHectares, ringCentroid } from "../utils/geo";
import { supabase } from "../supabaseClient";

const styles = {
  backdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 3050,
    backgroundColor: "rgba(18, 32, 24, 0.48)",
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "center",
    padding: "12px",
    paddingBottom: "max(12px, env(safe-area-inset-bottom))",
    boxSizing: "border-box",
  },
  dialog: {
    width: "100%",
    maxWidth: "520px",
    maxHeight: "90vh",
    overflowY: "auto",
    WebkitOverflowScrolling: "touch",
    backgroundColor: "#ffffff",
    borderRadius: "20px",
    padding: "16px 16px 14px",
    boxSizing: "border-box",
    boxShadow: "0 -8px 40px rgba(24, 48, 32, 0.22)",
    border: "1px solid #dce7d6",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    marginBottom: "12px",
  },
  title: { margin: 0, fontSize: "20px", fontWeight: 800, color: "#1f3d28" },
  close: {
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    border: "1px solid #eeeeee",
    backgroundColor: "#ffffff",
    color: "#355c3b",
    fontSize: "22px",
    lineHeight: 1,
    cursor: "pointer",
    flexShrink: 0,
  },
  list: { display: "flex", flexDirection: "column", gap: "10px" },
  fila: {
    borderRadius: "14px",
    border: "1px solid #c8e0cc",
    backgroundColor: "#eef7ef",
    padding: "12px 14px",
  },
  filaUrgente: {
    border: "1px solid #e8c4a0",
    backgroundColor: "#fff6ea",
  },
  filaTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    marginBottom: "4px",
  },
  filaNombre: {
    fontSize: "16px",
    fontWeight: 800,
    color: "#1f3d28",
    flex: "1 1 auto",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  filaDias: {
    fontSize: "14px",
    fontWeight: 800,
    color: "#2f6a3a",
    flexShrink: 0,
  },
  filaDiasUrgente: { color: "#8a4b12" },
  filaHacienda: {
    fontSize: "13px",
    fontWeight: 600,
    color: "#4a6652",
    marginBottom: "4px",
  },
  filaSiguiente: {
    fontSize: "13px",
    fontWeight: 700,
    color: "#244d2f",
  },
  filaAccion: {
    marginTop: "10px",
    display: "flex",
    justifyContent: "flex-end",
  },
  btnDetalle: {
    padding: "6px 14px",
    borderRadius: "10px",
    border: "1px solid #3d7f49",
    backgroundColor: "transparent",
    color: "#3d7f49",
    fontSize: "13px",
    fontWeight: 700,
    cursor: "pointer",
  },
  filaParcelar: {
    marginTop: "6px",
    padding: "6px 10px",
    borderRadius: "8px",
    backgroundColor: "#fff8e8",
    border: "1px solid #e8c84a",
    fontSize: "12px",
    fontWeight: 600,
    color: "#7a5a10",
    lineHeight: 1.45,
  },
  empty: {
    borderRadius: "14px",
    border: "1px solid #e4ede0",
    backgroundColor: "#f7faf5",
    padding: "20px 16px",
    textAlign: "center",
  },
  emptyText: {
    margin: 0,
    fontSize: "14px",
    fontWeight: 600,
    color: "#4a6652",
    lineHeight: 1.5,
  },
  climaLine: {
    margin: "0 0 12px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#5a7058",
  },
  disclaimer: {
    margin: "14px 0 0",
    fontSize: "11px",
    fontWeight: 600,
    color: "#7a8a76",
    lineHeight: 1.45,
  },
};

function haciendaResumen(cabezasPorCategoria) {
  const parts = [];
  for (const [cat, n] of Object.entries(cabezasPorCategoria)) {
    if (n > 0) parts.push(`${n} ${labelHaciendaPlural(cat, n)}`);
  }
  return parts.join(" · ") || "—";
}

function fechaMovimientoStr(dias) {
  if (dias == null || !Number.isFinite(dias)) return null;
  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, Math.round(dias)));
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short" });
}

/** Distancia euclideana en grados entre dos centroides [lat, lng]. */
function distGrados(c1, c2) {
  if (!c1 || !c2) return 9999;
  return Math.sqrt((c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2);
}

/**
 * Asignación coordinada: cada lote recibe un destino único.
 * Orden de prioridad: el lote que se queda sin pasto antes elige primero.
 * Dentro de los top-3 candidatos por balance, se prefiere el más cercano.
 * H.2: si el potrero destino es >3x la parcela óptima, se avisa al usuario.
 */
function computeFilas(potreros, ndviById, estadoRodeo, clima) {
  // 1. Recopilar lotes activos con datos base
  const lotes = [];
  for (const [pid, porCategoria] of Object.entries(estadoRodeo)) {
    const cabezasActivas = {};
    for (const [cat, n] of Object.entries(porCategoria)) {
      if (n > 0) cabezasActivas[cat] = n;
    }
    if (Object.keys(cabezasActivas).length === 0) continue;
    const pot = potreros.find((p) => p.id === pid);
    if (!pot) continue;

    const { demandaKgDia } = demandaDiariaKgMs(cabezasActivas);
    const ndviE = ndviById[pid];
    const ndvi = ndviE?.status === "ok" ? ndviE.meanNdvi : null;
    const areaHa = leafletRingAreaHectares(pot.positions);
    const tasaHoy = tasaCrecimientoDiaria({
      tempMedia: clima?.tempMedia14d,
      lluvia14d: clima?.lluvia14d,
    });
    const dias = diasOcupacionEstimados({
      ndvi, areaHa, demandaKgDia, tasaCrecimientoKgHaDia: tasaHoy,
    });

    lotes.push({
      potreroId: pid,
      potreroActual: pot,
      potreroNombre: pot.name,
      cabezasPorCategoria: cabezasActivas,
      demandaKgDia,
      diasOcupacion: dias,
      ndviCargando: ndviE?.status === "loading",
      siguienteId: null,
      siguienteNombre: null,
      sugerirParcelar: false,
      nParcelasSugeridas: null,
      haDestino: null,
      haParcelaSugerida: null,
    });
  }

  // 2. Ordenar por urgencia (menos días disponibles primero; null al final)
  lotes.sort((a, b) => (a.diasOcupacion ?? 9999) - (b.diasOcupacion ?? 9999));

  // 3. Asignación greedy: el más urgente elige primero, sin repetir destinos
  const poolAsignado = new Set();

  for (const lote of lotes) {
    const balance = calcularBalanceCampo({
      potreros,
      ndviById,
      cabezasPorCategoria: lote.cabezasPorCategoria,
      clima,
      potreroActualId: lote.potreroId,
    });

    // Candidatos: no en uso, no ya asignados a otro lote
    const candidatos = balance.filas.filter(
      (f) => !f.enUso && !poolAsignado.has(f.potreroId),
    );
    if (candidatos.length === 0) continue;

    // Distancia-ajustada: entre el top-3 por balance, preferir el más cercano
    const top3 = candidatos.slice(0, 3);
    if (top3.length > 1) {
      const centroActual = ringCentroid(lote.potreroActual.positions);
      top3.sort((a, b) => {
        const pA = potreros.find((p) => p.id === a.potreroId);
        const pB = potreros.find((p) => p.id === b.potreroId);
        return distGrados(centroActual, pA ? ringCentroid(pA.positions) : null)
          - distGrados(centroActual, pB ? ringCentroid(pB.positions) : null);
      });
    }

    const elegido = top3[0];
    lote.siguienteId = elegido.potreroId;
    lote.siguienteNombre = elegido.nombre;
    poolAsignado.add(elegido.potreroId);

    // H.2: ¿el potrero destino es demasiado grande para la carga?
    const potDest = potreros.find((p) => p.id === elegido.potreroId);
    if (potDest && lote.demandaKgDia > 0) {
      const areaDest = leafletRingAreaHectares(potDest.positions);
      const ndviDest = ndviById[elegido.potreroId]?.status === "ok"
        ? ndviById[elegido.potreroId]?.meanNdvi : null;
      const biomasaDest = ndviDest != null ? estimarBiomasaKgMsHa(ndviDest) : null;
      const nSug = sugerirNParcelasOptimo({
        areaHa: areaDest,
        biomasaKgHa: biomasaDest,
        demandaDiariaKgMs: lote.demandaKgDia,
        diasOcupacionObjetivo: 2,
      });
      // Si el potrero necesita >3 parcelas, el área completa es >3x la óptima
      if (nSug != null && nSug > 3 && areaDest) {
        lote.sugerirParcelar = true;
        lote.nParcelasSugeridas = nSug;
        lote.haDestino = areaDest.toFixed(1);
        lote.haParcelaSugerida = (areaDest / nSug).toFixed(1);
      }
    }
  }

  return lotes;
}

export default function DashboardPastoreo({
  open,
  onClose,
  campo,
  potreros = [],
  ndviById = {},
  estadoRodeo = {},
  onVerDetalle,
}) {
  const [clima, setClima] = useState(null);
  const [climaLoading, setClimaLoading] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const coords = getCoordenadasCampo(campo);
    if (!coords) { setClima(null); return undefined; }

    let cancelled = false;
    setClimaLoading(true);
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const pack = await getClimaParaMotor(coords.lat, coords.lng, {
        supabase,
        user_id: user?.id ?? null,
        campo_id: campo?.id ?? null,
      });
      if (!cancelled) { setClima(pack); setClimaLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [open, campo]);

  const filas = useMemo(
    () => computeFilas(potreros, ndviById, estadoRodeo, clima),
    [potreros, ndviById, estadoRodeo, clima],
  );

  if (!open) return null;

  return (
    <div
      role="presentation"
      style={styles.backdrop}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dashboard-title"
        style={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.header}>
          <h2 id="dashboard-title" style={styles.title}>Plan de pastoreo</h2>
          <button type="button" style={styles.close} onClick={onClose} aria-label="Cerrar">×</button>
        </div>

        {climaLoading && (
          <p style={styles.climaLine}>Consultando clima…</p>
        )}
        {!climaLoading && clima?.lluvia14d != null && (
          <p style={styles.climaLine}>
            Lluvia 14 d: {Math.round(clima.lluvia14d)} mm
            {clima.tempMedia14d != null ? ` · ~${clima.tempMedia14d.toFixed(0)} °C` : ""}
          </p>
        )}

        {filas.length === 0 ? (
          <div style={styles.empty}>
            <p style={styles.emptyText}>
              Todavía no hay hacienda registrada en ningún lote.
            </p>
            <p style={{ ...styles.emptyText, marginTop: "8px", color: "#7a8a76" }}>
              Abrí un potrero en el mapa, tocá el botón + y registrá una entrada de hacienda para empezar a ver el plan.
            </p>
          </div>
        ) : (
          <div style={styles.list}>
            {filas.map((fila) => {
              const urgente =
                fila.diasOcupacion != null && fila.diasOcupacion <= 3;
              const diasLabel = fila.ndviCargando
                ? "Calculando…"
                : fila.diasOcupacion == null
                  ? "Sin datos de pasto"
                  : fila.diasOcupacion <= 0
                    ? "Mover ahora"
                    : `~${fila.diasOcupacion.toFixed(1)} días`;
              const fecha = fechaMovimientoStr(fila.diasOcupacion);

              return (
                <div
                  key={fila.potreroId}
                  style={{ ...styles.fila, ...(urgente ? styles.filaUrgente : {}) }}
                >
                  <div style={styles.filaTop}>
                    <span style={styles.filaNombre}>{fila.potreroNombre}</span>
                    <span
                      style={{
                        ...styles.filaDias,
                        ...(urgente ? styles.filaDiasUrgente : {}),
                      }}
                    >
                      {diasLabel}
                      {fecha && fila.diasOcupacion > 0 ? ` · ${fecha}` : ""}
                    </span>
                  </div>
                  <p style={styles.filaHacienda}>
                    {haciendaResumen(fila.cabezasPorCategoria)}
                  </p>
                  <p style={styles.filaSiguiente}>
                    {fila.siguienteNombre
                      ? `→ Próximo: ${fila.siguienteNombre}`
                      : "→ No hay próximo potrero listo"}
                  </p>
                  {fila.sugerirParcelar && fila.nParcelasSugeridas && (
                    <p style={styles.filaParcelar}>
                      {`${fila.siguienteNombre} tiene ${fila.haDestino} ha — con tu carga conviene dividirlo en ~${fila.nParcelasSugeridas} franjas (~${fila.haParcelaSugerida} ha c/u) antes de entrar.`}
                    </p>
                  )}
                  {onVerDetalle && (
                    <div style={styles.filaAccion}>
                      <button
                        type="button"
                        style={styles.btnDetalle}
                        onClick={() => onVerDetalle(fila.cabezasPorCategoria)}
                      >
                        Ver detalle →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <p style={styles.disclaimer}>
          Estimaciones basadas en pasto satelital y clima. Calculado en tiempo real al abrir.
          Días de ocupación sujetos a las condiciones reales del potrero.
        </p>
      </div>
    </div>
  );
}
