import { useState, useEffect, useMemo, useRef } from "react";
import { CATEGORIA_HACIENDA_OPTIONS } from "../utils/formatters";
import { getClimaParaMotor } from "../utils/climaService";
import { getCoordenadasCampo } from "../utils/motorPlanRotacion";
import { calcularBalanceCampo } from "../utils/motorBalance";
import { formatDiasEstimados } from "../utils/motorRotacion";
import { calcularRodeoTotal, hayHaciendaDerivada } from "../utils/motorRodeo";
import { supabase } from "../supabaseClient";

const styles = {
  backdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 3100,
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
    marginBottom: "8px",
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
  lead: {
    margin: "0 0 14px",
    fontSize: "13px",
    fontWeight: 600,
    color: "#4a6652",
    lineHeight: 1.45,
  },
  label: {
    display: "block",
    fontSize: "13px",
    fontWeight: 700,
    color: "#355c3b",
    marginBottom: "6px",
  },
  input: {
    width: "90px",
    boxSizing: "border-box",
    height: "40px",
    borderRadius: "12px",
    border: "1px solid #cddcc8",
    backgroundColor: "#f7faf5",
    padding: "0 10px",
    fontSize: "15px",
    outline: "none",
    color: "#2a3f2f",
    flexShrink: 0,
  },
  card: {
    borderRadius: "14px",
    border: "1px solid #c8e0cc",
    backgroundColor: "#eef7ef",
    padding: "12px 14px",
    marginBottom: "12px",
  },
  cardTitle: {
    margin: "0 0 6px",
    fontSize: "12px",
    fontWeight: 800,
    color: "#2f6a3a",
    letterSpacing: "0.3px",
    textTransform: "uppercase",
  },
  cardMain: {
    margin: 0,
    fontSize: "17px",
    fontWeight: 800,
    color: "#1f3d28",
    lineHeight: 1.35,
  },
  cardSub: {
    margin: "6px 0 0",
    fontSize: "13px",
    fontWeight: 600,
    color: "#4a6652",
    lineHeight: 1.4,
  },
  alerta: {
    borderRadius: "14px",
    border: "1px solid #e8c4a0",
    backgroundColor: "#fff6ea",
    padding: "12px 14px",
    marginBottom: "12px",
  },
  alertaTitle: {
    margin: "0 0 4px",
    fontSize: "14px",
    fontWeight: 800,
    color: "#8a4b12",
  },
  alertaBody: {
    margin: 0,
    fontSize: "13px",
    fontWeight: 600,
    color: "#6b4518",
    lineHeight: 1.45,
  },
  accion: {
    margin: "8px 0 0",
    fontSize: "13px",
    fontWeight: 800,
    color: "#1f3d28",
  },
  list: { display: "flex", flexDirection: "column", gap: "8px" },
  row: {
    borderRadius: "12px",
    border: "1px solid #e8eee4",
    padding: "10px 12px",
    backgroundColor: "#fbfcfa",
  },
  rowMuted: { opacity: 0.72, backgroundColor: "#f5f5f5" },
  rowTop: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginBottom: "4px",
  },
  rank: {
    flexShrink: 0,
    fontSize: "13px",
    fontWeight: 800,
    color: "#3d7f49",
    minWidth: "28px",
  },
  nombre: {
    flex: "1 1 auto",
    fontSize: "15px",
    fontWeight: 800,
    color: "#1f3d28",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  duracion: {
    flexShrink: 0,
    fontSize: "14px",
    fontWeight: 800,
    color: "#2f6a3a",
  },
  meta: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px 12px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#5a7058",
  },
  warn: {
    flex: "1 0 100%",
    fontSize: "12px",
    fontWeight: 800,
    color: "#9a5c1a",
  },
  disclaimer: {
    margin: "14px 0 0",
    fontSize: "11px",
    fontWeight: 600,
    color: "#7a8a76",
    lineHeight: 1.45,
  },
  hint: {
    margin: "14px 0 0",
    fontSize: "14px",
    fontWeight: 600,
    color: "#5a7058",
  },
  climaLine: {
    margin: "0 0 12px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#5a7058",
  },
};

/**
 * Panel accionable de rotación (Bloque D).
 * Lenguaje de campo: sin jerga satelital ni coeficientes en el texto principal.
 */
export default function PanelRecomendaciones({
  open,
  onClose,
  campo,
  potreros = [],
  ndviById = {},
  estadoRodeo = {},
  categoriasPrefill = null,
}) {
  const [categorias, setCategorias] = useState(() =>
    Object.fromEntries(CATEGORIA_HACIENDA_OPTIONS.map((c) => [c.id, ""])),
  );
  const [clima, setClima] = useState(null);
  const [climaLoading, setClimaLoading] = useState(false);

  const hayDatosDerivados = hayHaciendaDerivada(estadoRodeo);

  // Refs para capturar valores al momento de abrir sin hacerlos dep del efecto de clima
  const estadoRodeoRef = useRef(estadoRodeo);
  estadoRodeoRef.current = estadoRodeo;
  const categoriasPrefillRef = useRef(categoriasPrefill);
  categoriasPrefillRef.current = categoriasPrefill;

  useEffect(() => {
    if (!open) return undefined;
    const prefill = categoriasPrefillRef.current;
    const hasPrefill = prefill && Object.values(prefill).some((n) => n > 0);
    const source = hasPrefill ? prefill : calcularRodeoTotal(estadoRodeoRef.current);
    const haySource = Object.values(source).some((n) => n > 0);
    setCategorias(
      Object.fromEntries(
        CATEGORIA_HACIENDA_OPTIONS.map((c) => [c.id, haySource ? (source[c.id] ?? "") : ""]),
      ),
    );

    const coords = getCoordenadasCampo(campo);
    if (!coords) {
      setClima(null);
      return undefined;
    }

    let cancelled = false;
    setClimaLoading(true);
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const pack = await getClimaParaMotor(coords.lat, coords.lng, {
        supabase,
        user_id: user?.id ?? null,
        campo_id: campo?.id ?? null,
      });
      if (!cancelled) {
        setClima(pack);
        setClimaLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, campo]);

  const cabezasPorCategoria = useMemo(() => {
    /** @type {Record<string, number>} */
    const out = {};
    for (const c of CATEGORIA_HACIENDA_OPTIONS) {
      const n = parseInt(categorias[c.id], 10);
      if (Number.isFinite(n) && n > 0) out[c.id] = n;
    }
    return out;
  }, [categorias]);

  const totalCabezas = Object.values(cabezasPorCategoria).reduce(
    (a, b) => a + b,
    0,
  );
  const cargaValida = totalCabezas > 0;

  const balance = useMemo(() => {
    if (!cargaValida) return null;
    return calcularBalanceCampo({
      potreros,
      ndviById,
      cabezasPorCategoria,
      clima,
    });
  }, [potreros, ndviById, cabezasPorCategoria, clima, cargaValida]);

  if (!open) return null;

  const siguiente = balance?.siguiente;
  const alerta = balance?.alertaBalance;

  return (
    <div
      role="presentation"
      style={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-reco-title"
        style={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.header}>
          <h2 id="panel-reco-title" style={styles.title}>
            Qué hacer ahora
          </h2>
          <button
            type="button"
            style={styles.close}
            onClick={onClose}
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <p style={styles.lead}>
          {hayDatosDerivados
            ? "Hacienda pre-llenada desde el historial de movimientos. Modificá si hace falta."
            : "Cargá la hacienda que está pastoreando. Te decimos qué potrero conviene usar, cuántos días puede aguantar y si el resto del campo va a llegar a tiempo."}
        </p>

        <p style={styles.label}>Hacienda por categoría</p>
        {CATEGORIA_HACIENDA_OPTIONS.map((cat) => (
          <div
            key={cat.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "8px",
            }}
          >
            <label
              style={{
                flex: "1 1 auto",
                fontSize: "13px",
                fontWeight: 600,
                color: "#355c3b",
              }}
            >
              {cat.label}
            </label>
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              placeholder="0"
              style={styles.input}
              value={categorias[cat.id]}
              onChange={(e) =>
                setCategorias((prev) => ({
                  ...prev,
                  [cat.id]: e.target.value,
                }))
              }
            />
          </div>
        ))}

        {climaLoading && (
          <p style={styles.climaLine}>Consultando lluvia y temperatura…</p>
        )}
        {!climaLoading && clima?.lluvia14d != null && (
          <p style={styles.climaLine}>
            Lluvia últimos 14 días: {Math.round(clima.lluvia14d)} mm
            {clima.tempMedia14d != null
              ? ` · Temp. media ~${clima.tempMedia14d.toFixed(0)} °C`
              : ""}
            {!clima.fuente ? " · (sin clima: usamos época del año)" : ""}
          </p>
        )}
        {!climaLoading && !clima?.fuente && (
          <p style={styles.climaLine}>
            Sin datos de clima: las estimaciones usan solo la época del año.
          </p>
        )}

        {!cargaValida ? (
          <p style={styles.hint}>
            {hayDatosDerivados
              ? "Ingresá al menos una categoría para ver la recomendación."
              : "No encontramos hacienda registrada en el historial de movimientos. Ingresala acá o registrá una entrada en cada potrero para que el plan se complete solo la próxima vez."}
          </p>
        ) : potreros.length === 0 ? (
          <p style={styles.hint}>Todavía no hay potreros dibujados.</p>
        ) : (
          <>
            {alerta && (
              <div style={styles.alerta} role="alert">
                <p style={styles.alertaTitle}>Atención al plan</p>
                <p style={styles.alertaBody}>{alerta.mensaje}</p>
                <p style={styles.accion}>
                  Acción: reducir carga, suplementar o adelantar un cambio de
                  potrero.
                </p>
              </div>
            )}

            <div style={styles.card}>
              <p style={styles.cardTitle}>Recomendación</p>
              {siguiente ? (
                <>
                  <p style={styles.cardMain}>
                    Entrá a <strong>{siguiente.nombre}</strong>
                    {siguiente.diasOcupacion != null
                      ? ` · ~${formatDiasEstimados(siguiente.diasOcupacion)}`
                      : ""}
                  </p>
                  <p style={styles.cardSub}>
                    {siguiente.descansoDias != null
                      ? `Lleva ${siguiente.descansoDias} días de descanso.`
                      : "Sin registro de salida reciente — tratá como disponible."}
                    {siguiente.biomasaKgHa != null
                      ? ` Pasto estimado ~${Math.round(siguiente.biomasaKgHa)} kg MS/ha (aproximado).`
                      : " Todavía no hay lectura de pasto por satélite."}
                  </p>
                  <p style={styles.accion}>
                    Acción: planificá el movimiento a {siguiente.nombre}
                    {siguiente.sinAguada ? " (asigná aguada antes si hace falta)" : ""}.
                  </p>
                </>
              ) : (
                <p style={styles.cardMain}>
                  No hay potreros disponibles ahora. Revisá los que están en uso.
                </p>
              )}
            </div>

            {balance?.ahora && (
              <div style={{ ...styles.card, backgroundColor: "#f7faf5", borderColor: "#dce7d6" }}>
                <p style={styles.cardTitle}>Ahora</p>
                <p style={styles.cardMain}>
                  Hacienda en <strong>{balance.ahora.nombre}</strong>
                </p>
                <p style={styles.cardSub}>
                  Cuando saques, el próximo listo es el de arriba.
                </p>
              </div>
            )}

            <h3
              style={{
                margin: "8px 0 10px",
                fontSize: "15px",
                fontWeight: 800,
                color: "#244d2f",
              }}
            >
              Orden sugerido
            </h3>
            <div style={styles.list}>
              {(balance?.filas ?? []).map((row, idx) => (
                <div
                  key={row.potreroId}
                  style={{
                    ...styles.row,
                    ...(row.enUso ? styles.rowMuted : {}),
                  }}
                >
                  <div style={styles.rowTop}>
                    <span style={styles.rank}>#{idx + 1}</span>
                    <span style={styles.nombre}>{row.nombre}</span>
                    <span style={styles.duracion}>
                      {row.enUso
                        ? "En uso"
                        : formatDiasEstimados(row.diasOcupacion)}
                    </span>
                  </div>
                  <div style={styles.meta}>
                    <span>
                      {row.areaHa != null
                        ? `${row.areaHa.toFixed(1)} ha`
                        : "— ha"}
                    </span>
                    <span>
                      Pasto est.{" "}
                      {row.biomasaKgHa != null
                        ? `~${Math.round(row.biomasaKgHa)} kg/ha`
                        : row.ndviCargando
                          ? "…"
                          : "—"}
                    </span>
                    <span>
                      Descanso:{" "}
                      {row.enUso
                        ? "con hacienda"
                        : row.descansoDias != null
                          ? `${row.descansoDias} d`
                          : "sin datos"}
                    </span>
                    {row.sinAguada && !row.enUso && (
                      <span style={styles.warn}>Sin aguada asignada</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <p style={styles.disclaimer}>
          El pasto estimado sale de satélite y clima: es una aproximación, no una
          medición de campo. Ajustá con lo que ves en el potrero. Si falta clima,
          usamos solo la época del año.
        </p>
      </div>
    </div>
  );
}
