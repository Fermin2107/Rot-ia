// Datos SINTÉTICOS para probar la integración; no representan ningún campo real.
import { construirPlanCampo } from "../adaptador";
import { ocupacionDiaria } from "../../utils/motorRodeo";
import { sumarDias } from "../fechas";

const hoy = "2026-10-30";

function cuadrado(lat, lng, ladoGrados = 0.003) {
  return [[lat, lng], [lat + ladoGrados, lng], [lat + ladoGrados, lng + ladoGrados], [lat, lng + ladoGrados]];
}

function climaSintetico() {
  const fila = (fecha) => ({ fecha, lluviaMm: 2, tempMedia: 16, radiacionMJ: 22, et0Mm: 3.5 });
  return {
    historico: Array.from({ length: 92 }, (_, i) => fila(sumarDias(hoy, -92 + i))),
    pronostico: Array.from({ length: 16 }, (_, i) => fila(sumarDias(hoy, i))),
  };
}

const potreros = [
  { id: "A", name: "Lote 1", positions: cuadrado(-37, -59), tipoPasto: "festuca", ultimoMovimiento: { fecha: "2026-10-20T10:00:00Z", direccion: "entrada" } },
  { id: "B", name: "Lote 2", positions: cuadrado(-37, -58.99), tipoPasto: "festuca", ultimoMovimiento: { fecha: "2026-09-10T10:00:00Z", direccion: "salida" } },
  { id: "C", name: "Lote 3", positions: cuadrado(-37, -58.98), tipoPasto: "raigras", ultimoMovimiento: null },
  { id: "D", name: "Lote 4", positions: cuadrado(-37, -58.97), tipoPasto: "festuca", ultimoMovimiento: null },
];

const ndviById = {
  A: { status: "ok", meanNdvi: 0.62, intervalTo: "2026-10-18", history: [{ date: "2026-10-08", mean: 0.6 }] },
  B: { status: "ok", meanNdvi: 0.7, intervalTo: "2026-10-25", history: [] },
  C: { status: "ok", meanNdvi: 0.66, intervalTo: "2026-10-25", history: [] },
  D: { status: "error" },
};

const movimientos = [
  { potrero_id: "B", fecha: "2026-09-01T10:00:00Z", datos: { direccion: "entrada", cantidad: 60, categoria: "vaca_cria" } },
  { potrero_id: "B", fecha: "2026-09-10T10:00:00Z", datos: { direccion: "salida", cantidad: 60, categoria: "vaca_cria", destino: { tipo: "salida_campo" } } },
  { potrero_id: "A", fecha: "2026-10-20T10:00:00Z", datos: { direccion: "entrada", cantidad: 60, categoria: "vaca_cria" } },
];

describe("ocupación diaria", () => {
  test("refleja entradas y salidas por día", () => {
    const o = ocupacionDiaria(movimientos, "2026-09-05", "2026-10-25");
    expect(o.B["2026-09-05"]).toEqual({ vaca_cria: 60 });
    expect(o.B["2026-09-12"]).toBeUndefined();
    expect(o.A["2026-10-21"]).toEqual({ vaca_cria: 60 });
    expect(o.A["2026-10-19"]).toBeUndefined();
  });
});

describe("construirPlanCampo (integración, datos sintéticos)", () => {
  const r = construirPlanCampo({ hoy, potreros, ndviById, movimientos, clima: climaSintetico() });

  test("estima estado de cada potrero y marca el que no tiene datos", () => {
    expect(r.estados.A.kgMsHa).toBeGreaterThan(0);
    expect(r.estados.D.kgMsHa).toBeNull();
    expect(r.alertas.some((a) => /sin dato de pasto/.test(a.titulo))).toBe(true);
  });

  test("el consumo desde la entrada baja la biomasa del potrero ocupado", () => {
    const tray = r.estados.A.trayectoria;
    const enEntrada = tray.find((t) => t.fecha === "2026-10-20").x;
    expect(r.estados.A.kgMsHa).toBeLessThan(enEntrada);
  });

  test("arma un lote con explicación accionable y próximo potrero", () => {
    expect(r.lotes).toHaveLength(1);
    const l = r.lotes[0];
    expect(l.cabezas).toBe(60);
    expect(l.titulo).toMatch(/Salir|Mover|Puede seguir/);
    expect(l.razones.join(" ")).toMatch(/kg MS\/ha/);
    expect(l.razones.join(" ")).toMatch(/60 animales/);
    if (l.diasHastaSalida != null) {
      expect(["B", "C"]).toContain(l.proximo.potreroId);
      expect(l.proximo.detalle).toMatch(/Elegido entre/);
    }
  });

  test("escenarios comparables y estado hídrico", () => {
    expect(r.escenarios.map((e) => e.id)).toEqual(["seco", "sin_lluvia", "carga_mas20", "carga_menos20"]);
    expect(r.agua.relativa).toBeGreaterThan(0);
    expect(r.agua.relativa).toBeLessThanOrEqual(1);
  });

  test("sin hacienda no hay plan pero sí estados", () => {
    const r2 = construirPlanCampo({ hoy, potreros, ndviById, movimientos: [], clima: climaSintetico() });
    expect(r2.plan).toBeNull();
    expect(r2.lotes).toEqual([]);
    expect(r2.estados.B.kgMsHa).toBeGreaterThan(0);
  });
});

describe("calibración con mediciones (datos sintéticos)", () => {
  const base = { hoy, potreros, ndviById, movimientos, clima: climaSintetico() };

  test("sin mediciones informa cero pares y no corrige", () => {
    const r = construirPlanCampo(base);
    expect(r.calibracion.pares).toBe(0);
    expect(r.calibracion.aplicada).toBe(false);
  });

  test("mediciones sistemáticamente más altas activan el ajuste y suben la estimación", () => {
    const hist = Array.from({ length: 9 }, (_, k) => ({ date: sumarDias(hoy, -85 + k * 10), mean: 0.55 + (k % 3) * 0.04 }));
    const ndviCal = {
      ...ndviById,
      B: { status: "ok", meanNdvi: 0.62, intervalTo: sumarDias(hoy, -3), history: hist },
      C: { status: "ok", meanNdvi: 0.6, intervalTo: sumarDias(hoy, -3), history: hist },
    };
    const b2 = { ...base, ndviById: ndviCal };
    const sinCal = construirPlanCampo(b2);
    const mediciones = [];
    for (let k = 0; k < 14; k++) {
      const fecha = sumarDias(hoy, -78 + k * 5);
      const pid = k % 2 === 0 ? "B" : "C";
      const pred = construirPlanCampo({ ...b2, hoy: fecha }).estados[pid].kgMsHa;
      mediciones.push({ potrero_id: pid, fecha, metodo: "corte", kg_ms_ha: pred * 1.35 });
    }
    const conCal = construirPlanCampo({ ...b2, mediciones });
    expect(conCal.calibracion.pares).toBe(14);
    expect(conCal.calibracion.metricas.sesgo).toBeLessThan(0);
    expect(conCal.calibracion.aplicada).toBe(true);
    // Potrero A no tiene mediciones: su estimación satelital sube por el ajuste.
    expect(conCal.estados.A.kgMsHa).toBeGreaterThan(sinCal.estados.A.kgMsHa);
  });
});
