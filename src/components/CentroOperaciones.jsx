import { useRef, useState } from "react";
import { interpretarOperacion } from "../motor/parserOperaciones";
import { getCoordenadasCampo } from "../utils/motorPlanRotacion";
import { labelHaciendaPlural, METODO_MEDICION_LABEL } from "../utils/formatters";

const C = {
  verde: "#2f6a3a",
  verdeOsc: "#1f3d28",
  texto: "#22352a",
  suave: "#5a7058",
  borde: "#d6e4d1",
  fondo: "#f4f8f2",
  urgente: "#b4441b",
  urgenteFondo: "#fff1e8",
  atencion: "#8a5a00",
  atencionFondo: "#fff8e1",
  datos: "#2c5a86",
  datosFondo: "#eef5fc",
};

const s = {
  backdrop: { position: "fixed", inset: 0, zIndex: 3050, background: "rgba(18,32,24,.5)", display: "flex", justifyContent: "center", alignItems: "flex-end" },
  sheet: {
    width: "100%", maxWidth: 560, height: "94vh", background: "#fff", borderTopLeftRadius: 22, borderTopRightRadius: 22,
    display: "flex", flexDirection: "column", boxShadow: "0 -8px 40px rgba(24,48,32,.25)", overflow: "hidden",
  },
  head: { padding: "14px 16px 10px", borderBottom: `1px solid ${C.borde}`, display: "flex", alignItems: "center", gap: 10 },
  title: { margin: 0, fontSize: 22, fontWeight: 800, color: C.verdeOsc, flex: 1 },
  close: { width: 44, height: 44, borderRadius: 12, border: `1px solid ${C.borde}`, background: "#fff", fontSize: 24, color: C.verde, cursor: "pointer" },
  body: { flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "12px 16px calc(24px + env(safe-area-inset-bottom))" },
  clima: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 },
  chip: { padding: "6px 10px", borderRadius: 999, background: C.fondo, border: `1px solid ${C.borde}`, fontSize: 13, fontWeight: 700, color: C.texto },
  seccion: { margin: "18px 0 8px", fontSize: 13, fontWeight: 800, letterSpacing: ".4px", textTransform: "uppercase", color: C.suave },
  card: { borderRadius: 16, border: `1px solid ${C.borde}`, padding: 14, marginBottom: 10, background: "#fff" },
  cardUrg: { borderColor: "#f0b896", background: C.urgenteFondo },
  loteTop: { display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" },
  loteNombre: { fontSize: 18, fontWeight: 800, color: C.verdeOsc },
  loteHac: { fontSize: 14, fontWeight: 600, color: C.suave },
  accionGrande: { margin: "8px 0 2px", fontSize: 20, fontWeight: 800, color: C.verde },
  rango: { margin: 0, fontSize: 13, fontWeight: 600, color: C.suave },
  prox: { margin: "10px 0 0", padding: "10px 12px", borderRadius: 12, background: C.fondo, fontSize: 15, fontWeight: 700, color: C.texto },
  proxDet: { display: "block", marginTop: 4, fontSize: 13, fontWeight: 600, color: C.suave },
  fila: { display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" },
  btn: { minHeight: 48, padding: "0 16px", borderRadius: 12, border: "none", background: C.verde, color: "#fff", fontSize: 15, fontWeight: 800, cursor: "pointer" },
  btn2: { minHeight: 48, padding: "0 14px", borderRadius: 12, border: `1px solid ${C.verde}`, background: "#fff", color: C.verde, fontSize: 15, fontWeight: 700, cursor: "pointer" },
  btnLink: { minHeight: 40, padding: "0 4px", border: "none", background: "none", color: C.verde, fontSize: 14, fontWeight: 700, cursor: "pointer", textDecoration: "underline" },
  razones: { margin: "8px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.5, color: C.texto },
  conf: (c) => ({
    fontSize: 12, fontWeight: 800, padding: "3px 8px", borderRadius: 999,
    background: c === "alta" ? "#e3f3e5" : c === "media" ? C.atencionFondo : C.urgenteFondo,
    color: c === "alta" ? C.verde : c === "media" ? C.atencion : C.urgente,
  }),
  alerta: (n) => ({
    borderRadius: 14, padding: "12px 14px", marginBottom: 8, border: "1px solid",
    background: n === "urgente" ? C.urgenteFondo : n === "atencion" ? C.atencionFondo : n === "datos" ? C.datosFondo : C.fondo,
    borderColor: n === "urgente" ? "#f0b896" : n === "atencion" ? "#ecd28a" : n === "datos" ? "#bcd5ee" : C.borde,
  }),
  alertaT: { margin: 0, fontSize: 15, fontWeight: 800, color: C.texto },
  alertaD: { margin: "4px 0 0", fontSize: 14, lineHeight: 1.45, color: C.texto },
  input: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: 12, border: `1px solid ${C.borde}`, padding: "0 12px", fontSize: 16, background: C.fondo, color: C.texto },
  select: { minHeight: 48, borderRadius: 12, border: `1px solid ${C.borde}`, padding: "0 10px", fontSize: 16, background: C.fondo, color: C.texto, width: "100%" },
  tabla: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  td: { padding: "8px 4px", borderBottom: `1px solid ${C.borde}`, color: C.texto },
  nota: { margin: "16px 0 0", fontSize: 12, lineHeight: 1.5, color: C.suave },
  ok: { margin: "8px 0 0", fontSize: 14, fontWeight: 700, color: C.verde },
  err: { margin: "8px 0 0", fontSize: 14, fontWeight: 700, color: C.urgente },
};

const fmt = (n) => (n == null || !Number.isFinite(n) ? "—" : Math.round(n).toLocaleString("es-AR"));

function resumenHacienda(grupo) {
  return Object.entries(grupo ?? {})
    .filter(([, n]) => n > 0)
    .map(([cat, n]) => `${n} ${labelHaciendaPlural(cat, n)}`)
    .join(" · ");
}

function useReconocimientoVoz(onTexto) {
  const ref = useRef(null);
  const [escuchando, setEscuchando] = useState(false);
  const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const iniciar = () => {
    if (!SR || escuchando) return;
    const r = new SR();
    r.lang = "es-AR";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => onTexto(e.results?.[0]?.[0]?.transcript ?? "");
    r.onend = () => setEscuchando(false);
    r.onerror = () => setEscuchando(false);
    ref.current = r;
    setEscuchando(true);
    r.start();
  };
  return { disponible: Boolean(SR), escuchando, iniciar };
}

function textoPropuesta(op, nombre) {
  if (op.tipo === "lluvia") return `Registrar lluvia de ${op.mm} mm${op.potreroId ? ` en ${nombre(op.potreroId)}` : ""}`;
  if (op.tipo === "medicion") return `Registrar ${op.alturaCm} cm de altura en ${nombre(op.potreroId)}`;
  if (op.tipo !== "movimiento") return null;
  const hac = op.cantidad && op.categoria ? `${op.cantidad} ${labelHaciendaPlural(op.categoria, op.cantidad)}` : "animales";
  if (op.subtipo === "transferencia") return `Mover ${hac} de ${nombre(op.origenId)} a ${nombre(op.destinoId)}`;
  if (op.subtipo === "entrada") return `Entrada de ${hac} en ${nombre(op.destinoId)}`;
  return `Salida de ${hac} de ${nombre(op.origenId)} (${op.motivo ?? "sin motivo"})`;
}

export default function CentroOperaciones({
  open,
  onClose,
  campo,
  potreros = [],
  resultado = null,
  clima = null,
  onGuardarEvento,
  onAbrirPotrero,
}) {
  const [abiertos, setAbiertos] = useState({});
  const [texto, setTexto] = useState("");
  const [propuesta, setPropuesta] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [medicion, setMedicion] = useState(null);

  const climaEstado = clima ? "ok" : getCoordenadasCampo(campo) ? "error" : "sin_ubicacion";

  const nombre = (id) => potreros.find((p) => p.id === id)?.name ?? "¿?";
  const voz = useReconocimientoVoz((t) => { setTexto(t); interpretar(t); });

  function interpretar(t = texto) {
    setMensaje(null);
    if (!t.trim()) return;
    const op = interpretarOperacion(t, potreros.map((p) => ({ id: p.id, nombre: p.name })));
    setPropuesta(op);
  }

  async function guardar(lista) {
    if (!onGuardarEvento) return;
    setGuardando(true);
    let error = null;
    let encolado = false;
    for (const [tipo, fields, potreroId] of lista) {
      const r = await onGuardarEvento(tipo, fields, potreroId);
      if (!r?.ok) { error = r?.error ?? "No se pudo guardar"; break; }
      if (r.encolado) encolado = true;
    }
    setGuardando(false);
    setMensaje(
      error
        ? { tipo: "err", texto: error }
        : { tipo: "ok", texto: encolado ? "Guardado en el teléfono (sin señal). Se envía solo cuando vuelva la conexión." : "Guardado. El plan se actualizó." },
    );
    if (!error) { setPropuesta(null); setTexto(""); setMedicion(null); }
  }

  function operacionesDesdePropuesta(op) {
    if (op.tipo === "lluvia") return [["lluvia", { mm: op.mm }, op.potreroId ?? potreros[0]?.id]];
    if (op.tipo === "medicion") return [["medicion", { metodo: op.metodo, alturaCm: op.alturaCm }, op.potreroId]];
    const base = { cantidad: op.cantidad, categoria: op.categoria };
    if (op.subtipo === "transferencia") {
      return [["movimiento", { ...base, direccion: "salida", destino: { tipo: "lote", potreroId: op.destinoId } }, op.origenId]];
    }
    if (op.subtipo === "entrada") return [["movimiento", { ...base, direccion: "entrada" }, op.destinoId]];
    const motivo = op.motivo === "muerte" ? "muerte" : op.motivo === "venta" ? "venta" : "traslado";
    return [["movimiento", { ...base, direccion: "salida", destino: { tipo: "salida_campo", motivo } }, op.origenId]];
  }

  function moverSegunPlan(lote) {
    const ops = Object.entries(lote.grupo)
      .filter(([, n]) => n > 0)
      .map(([categoria, n]) => [
        "movimiento",
        { cantidad: n, categoria, direccion: "salida", destino: { tipo: "lote", potreroId: lote.proximo.potreroId } },
        lote.potreroId,
      ]);
    guardar(ops);
  }

  if (!open) return null;
  const r = resultado;
  const hoyTxt = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  const faltan = propuesta?.faltantes ?? [];
  const propTexto = propuesta ? textoPropuesta(propuesta, nombre) : null;

  return (
    <div role="presentation" style={s.backdrop} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="hoy-title" style={s.sheet}>
        <div style={s.head}>
          <h2 id="hoy-title" style={s.title}>Hoy <span style={{ fontSize: 14, fontWeight: 600, color: C.suave }}>· {hoyTxt}</span></h2>
          <button type="button" style={s.close} onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <div style={s.body}>
          <div style={s.clima}>
            {climaEstado === "cargando" && <span style={s.chip}>Consultando clima…</span>}
            {climaEstado === "error" && <span style={s.chip}>Sin clima: se usan tasas de la época</span>}
            {climaEstado === "sin_ubicacion" && <span style={s.chip}>Cargá la ubicación del campo para usar clima</span>}
            {r?.agua?.estimada && <span style={s.chip}>💧 Agua en el suelo ~{Math.round((r.agua.relativa ?? 0) * 100)}%</span>}
            {clima && <span style={s.chip}>🌧️ Próx. 7 días: {Math.round(r?.lluviaProx7Mm ?? 0)} mm</span>}
            {clima?.pronostico?.[0]?.tempMedia != null && <span style={s.chip}>🌡️ {Math.round(clima.pronostico[0].tempMedia)} °C</span>}
          </div>

          {/* Registro rápido */}
          <div style={{ ...s.card, background: C.fondo }}>
            <label htmlFor="op-texto" style={{ fontSize: 15, fontWeight: 800, color: C.verdeOsc }}>¿Qué hiciste hoy?</label>
            <div style={s.fila}>
              <input
                id="op-texto"
                style={s.input}
                placeholder="Ej.: pasé las 40 vaquillonas del lote 2 al 6"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") interpretar(); }}
              />
              {voz.disponible && (
                <button type="button" style={s.btn2} onClick={voz.iniciar} aria-label="Dictar">
                  {voz.escuchando ? "🎙️…" : "🎙️"}
                </button>
              )}
              <button type="button" style={s.btn} onClick={() => interpretar()}>Listo</button>
            </div>
            {propuesta && propuesta.tipo === "desconocido" && (
              <p style={s.err}>No entendí. Probá con: “entraron 30 novillos al potrero 5”, “llovieron 20 mm”, “medí 12 cm en el 3”.</p>
            )}
            {propTexto && (
              <div style={{ marginTop: 10 }}>
                <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.texto }}>{propTexto}</p>
                {faltan.length > 0 ? (
                  <p style={s.err}>Falta: {faltan.join(", ")}. Corregí el texto o usá el formulario del potrero.</p>
                ) : (
                  <div style={s.fila}>
                    <button type="button" style={s.btn} disabled={guardando} onClick={() => guardar(operacionesDesdePropuesta(propuesta))}>
                      {guardando ? "Guardando…" : "Confirmar"}
                    </button>
                    <button type="button" style={s.btn2} onClick={() => setPropuesta(null)}>Cancelar</button>
                  </div>
                )}
              </div>
            )}
            {mensaje && <p style={mensaje.tipo === "ok" ? s.ok : s.err}>{mensaje.texto}</p>}
          </div>

          {r?.error && <p style={s.err}>No se pudo calcular el plan. Revisá los datos de los potreros.</p>}

          {r?.alertas?.length > 0 && (
            <>
              <h3 style={s.seccion}>Atención</h3>
              {r.alertas.map((a, i) => (
                <div key={i} style={s.alerta(a.nivel)}>
                  <p style={s.alertaT}>{a.titulo}</p>
                  <p style={s.alertaD}>{a.detalle}</p>
                  {a.accion === "Medir pasto" ? (
                    <button type="button" style={{ ...s.btn2, marginTop: 8 }} onClick={() => setMedicion({ potreroId: a.potreroId ?? "", metodo: "regla", valor: "" })}>
                      📏 Medir pasto
                    </button>
                  ) : a.accion ? <p style={{ ...s.alertaD, fontWeight: 700 }}>{a.accion}</p> : null}
                </div>
              ))}
            </>
          )}

          {medicion && (
            <div style={s.card}>
              <p style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 800, color: C.verdeOsc }}>Medir pasto</p>
              <select style={s.select} value={medicion.potreroId} onChange={(e) => setMedicion({ ...medicion, potreroId: e.target.value })}>
                <option value="">Elegí el potrero</option>
                {potreros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <div style={s.fila}>
                {Object.entries(METODO_MEDICION_LABEL).map(([id, label]) => (
                  <button key={id} type="button"
                    style={medicion.metodo === id ? s.btn : s.btn2}
                    onClick={() => setMedicion({ ...medicion, metodo: id })}>{label}</button>
                ))}
              </div>
              <div style={s.fila}>
                <input style={s.input} inputMode="decimal" type="number" min="0"
                  placeholder={medicion.metodo === "regla" ? "Altura promedio (cm)" : "kg MS/ha"}
                  value={medicion.valor} onChange={(e) => setMedicion({ ...medicion, valor: e.target.value })} />
                <button type="button" style={s.btn}
                  disabled={!medicion.potreroId || !(Number(medicion.valor) > 0) || guardando}
                  onClick={() => guardar([["medicion", {
                    metodo: medicion.metodo,
                    ...(medicion.metodo === "regla" ? { alturaCm: Number(medicion.valor) } : { kgMsHa: Number(medicion.valor) }),
                  }, medicion.potreroId]])}>
                  Guardar
                </button>
              </div>
              <p style={s.nota}>
                Regla: promedio de 20–30 lecturas recorriendo el potrero en zigzag, a la altura de la hoja sin estirar.
                Una medición corrige la estimación satelital y mejora el plan de ese potrero.
              </p>
            </div>
          )}

          <h3 style={s.seccion}>Hacienda</h3>
          {r && r.lotes?.length === 0 && (
            <div style={s.card}>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: C.texto }}>
                No hay hacienda registrada en los potreros. Escribí arriba “entraron 40 vacas al potrero 3” o registrá una entrada desde el mapa.
              </p>
            </div>
          )}
          {r?.lotes?.map((l) => (
            <div key={l.id} style={{ ...s.card, ...(l.urgente ? s.cardUrg : {}) }}>
              <div style={s.loteTop}>
                <span style={s.loteNombre}>{l.nombre}</span>
                <span style={s.loteHac}>{resumenHacienda(l.grupo)}</span>
                <span style={{ marginLeft: "auto", ...s.conf(l.confianza) }}>
                  {l.confianza === "alta" ? "Dato firme" : l.confianza === "media" ? "Dato aproximado" : "Verificar"}
                </span>
              </div>
              <p style={{ ...s.accionGrande, color: l.sinDato ? C.datos : l.urgente ? C.urgente : C.verde }}>{l.titulo}</p>
              {l.rango && <p style={s.rango}>{l.rango}</p>}
              {l.consejo && (
                <p style={{ ...s.prox, background: C.atencionFondo }}>💡 {l.consejo.texto}</p>
              )}
              {l.proximo ? (
                <p style={s.prox}>
                  → Próximo: {l.proximo.nombre}{l.proximo.forzado ? " (no está del todo listo)" : ""}
                  <span style={s.proxDet}>{l.proximo.detalle}</span>
                </p>
              ) : l.diasHastaSalida != null ? (
                <p style={s.prox}>No hay potrero libre con pasto para recibir este lote.</p>
              ) : null}
              <div style={s.fila}>
                {l.sinDato && (
                  <button type="button" style={s.btn} onClick={() => setMedicion({ potreroId: l.potreroId, metodo: "regla", valor: "" })}>
                    📏 Medir pasto en {l.nombre}
                  </button>
                )}
                {l.proximo && l.diasHastaSalida != null && l.diasHastaSalida <= 3 && (
                  <button type="button" style={s.btn} disabled={guardando} onClick={() => moverSegunPlan(l)}>
                    Ya los moví a {l.proximo.nombre}
                  </button>
                )}
                <button type="button" style={s.btnLink} onClick={() => setAbiertos((a) => ({ ...a, [l.id]: !a[l.id] }))}>
                  {abiertos[l.id] ? "Ocultar" : "¿Por qué?"}
                </button>
                {onAbrirPotrero && (
                  <button type="button" style={s.btnLink} onClick={() => onAbrirPotrero(l.potreroId)}>Ver en el mapa</button>
                )}
              </div>
              {abiertos[l.id] && (
                <ul style={s.razones}>
                  {l.razones.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              )}
            </div>
          ))}

          {r?.calibracion && (
            <>
              <h3 style={s.seccion}>Precisión en tu campo</h3>
              <div style={s.card}>
                {r.calibracion.pares === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: C.texto, lineHeight: 1.5 }}>
                    Todavía no hay mediciones para comparar con la estimación satelital. Cada vez que midas un potrero,
                    Rotia compara lo que estimaba con lo que mediste y, con suficientes datos, se ajusta a tu campo.
                  </p>
                ) : (
                  <>
                    <p style={{ margin: 0, fontSize: 14, color: C.texto, lineHeight: 1.5 }}>
                      Comparando {r.calibracion.pares} {r.calibracion.pares === 1 ? "medición" : "mediciones"}, la estimación
                      se equivoca en promedio <strong>±{fmt(r.calibracion.metricas.mae)} kg MS/ha</strong>
                      {Math.abs(r.calibracion.metricas.sesgo) > 100
                        ? ` y tiende a ${r.calibracion.metricas.sesgo > 0 ? "sobreestimar" : "subestimar"} (~${fmt(Math.abs(r.calibracion.metricas.sesgo))} kg)`
                        : ""}.
                    </p>
                    <p style={{ ...s.nota, marginTop: 8 }}>
                      {r.calibracion.aplicada
                        ? `Ajuste a tu campo activo. ${r.calibracion.evaluacion.motivo}`
                        : r.calibracion.evaluacion.motivo}
                    </p>
                  </>
                )}
              </div>
            </>
          )}

          {r?.escenarios?.length > 0 && (
            <>
              <h3 style={s.seccion}>¿Y si…?</h3>
              <div style={s.card}>
                <table style={s.tabla}>
                  <tbody>
                    {r.escenarios.map((e) => (
                      <tr key={e.id}>
                        <td style={s.td}>{e.label}</td>
                        <td style={{ ...s.td, textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>
                          {e.deficitTotalKg > 0
                            ? `Falta pasto en ${e.diasHastaDeficit} d`
                            : e.deltaCoberturaKgHa != null
                              ? `${e.deltaCoberturaKgHa >= 0 ? "+" : ""}${fmt(e.deltaCoberturaKgHa)} kg/ha`
                              : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p style={s.nota}>Diferencia de pasto promedio del campo al final de los 45 días respecto del plan actual.</p>
              </div>
            </>
          )}

          {r?.estados && Object.keys(r.estados).length > 0 && (
            <>
              <h3 style={s.seccion}>Pasto por potrero</h3>
              <div style={s.card}>
                <table style={s.tabla}>
                  <tbody>
                    {Object.entries(r.estados)
                      .sort((a, b) => (b[1].kgMsHa ?? -1) - (a[1].kgMsHa ?? -1))
                      .map(([id, e]) => (
                        <tr key={id} onClick={() => onAbrirPotrero?.(id)} style={{ cursor: onAbrirPotrero ? "pointer" : "default" }}>
                          <td style={s.td}>{e.nombre}<br /><span style={{ fontSize: 12, color: C.suave }}>{e.recurso.label} · {e.areaHa.toFixed(1)} ha</span></td>
                          <td style={{ ...s.td, textAlign: "right" }}>
                            {e.kgMsHa != null ? (
                              <>
                                <strong>{fmt(e.kgMsHa)}</strong><span style={{ fontSize: 12, color: C.suave }}> kg/ha</span><br />
                                <span style={{ fontSize: 12, color: C.suave }}>{fmt(e.p10)}–{fmt(e.p90)}</span>
                              </>
                            ) : <span style={{ color: C.suave }}>sin dato</span>}
                          </td>
                          <td style={{ ...s.td, textAlign: "right", width: 80 }}>
                            {e.kgMsHa != null && <span style={s.conf(e.confianza)}>{e.confianza}</span>}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <p style={s.nota}>
            Las cantidades de pasto se estiman con imágenes satelitales, clima y los movimientos registrados; el rango indica
            la incertidumbre. Los parámetros agronómicos todavía no están calibrados con mediciones de este campo: cada medición
            que cargues mejora la estimación.
          </p>
        </div>
      </div>
    </div>
  );
}

