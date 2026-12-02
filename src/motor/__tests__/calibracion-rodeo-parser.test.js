import {
  metricasError,
  evaluarCalibracion,
  ajustarCorreccionLineal,
  divisionTemporal,
  validacionPorCampo,
} from "../calibracion";
import { derivarRodeo, calcularEstadoRodeo } from "../../utils/motorRodeo";
import { interpretarOperacion, resolverPotrero } from "../parserOperaciones";
import { sumarDias } from "../fechas";

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("calibración", () => {
  test("métricas MAE, RMSE y sesgo", () => {
    const m = metricasError([
      { predicho: 1100, observado: 1000 },
      { predicho: 900, observado: 1000 },
      { predicho: 1300, observado: 1000 },
    ]);
    expect(m.mae).toBeCloseTo(166.67, 1);
    expect(m.rmse).toBeCloseTo(Math.sqrt((1e4 + 1e4 + 9e4) / 3), 5);
    expect(m.sesgo).toBeCloseTo(100, 5);
  });

  test("validación usa las mediciones más nuevas, sin solapamiento", () => {
    const pares = Array.from({ length: 10 }, (_, i) => ({ fecha: sumarDias("2026-01-01", i * 7), predicho: 1, observado: 1 }));
    const { calibracion, validacion } = divisionTemporal(pares);
    expect(validacion.length).toBe(3);
    expect(calibracion[calibracion.length - 1].fecha < validacion[0].fecha).toBe(true);
  });

  test("con pocos pares la corrección se encoge hacia la identidad", () => {
    const pares = [
      { predicho: 1000, observado: 1500 },
      { predicho: 2000, observado: 2500 },
    ];
    const c = ajustarCorreccionLineal(pares);
    expect(c.b).toBeCloseTo(1, 5);
    expect(c.a).toBeLessThan(500);
    expect(c.a).toBeGreaterThan(0);
  });

  test("un sesgo sistemático real se detecta y se acepta corregir", () => {
    const r = rng(1);
    const pares = Array.from({ length: 30 }, (_, i) => {
      const obs = 1500 + r() * 1500;
      return { fecha: sumarDias("2026-01-01", i * 5), observado: obs, predicho: obs * 0.75 + (r() - 0.5) * 100 };
    });
    const ev = evaluarCalibracion(pares);
    expect(ev.aceptada).toBe(true);
    expect(ev.metricasCorregidas.rmse).toBeLessThan(ev.metricasBase.rmse);
  });

  test("ruido sin sesgo no justifica una corrección", () => {
    const r = rng(7);
    const pares = Array.from({ length: 30 }, (_, i) => {
      const obs = 1500 + r() * 1500;
      return { fecha: sumarDias("2026-01-01", i * 5), observado: obs, predicho: obs + (r() - 0.5) * 600 };
    });
    expect(evaluarCalibracion(pares).aceptada).toBe(false);
  });

  test("exige un mínimo de mediciones", () => {
    const ev = evaluarCalibracion([{ fecha: "2026-01-01", predicho: 1, observado: 2 }]);
    expect(ev.aceptada).toBe(false);
    expect(ev.motivo).toMatch(/al menos/);
  });

  test("validación dejando un campo afuera", () => {
    const pares = ["c1", "c2", "c3"].flatMap((c, k) =>
      Array.from({ length: 5 }, (_, i) => ({ campoId: c, fecha: `2026-0${i + 1}-01`, predicho: 1000 + i * 100, observado: 1100 + i * 100 + k })),
    );
    const r = validacionPorCampo(pares);
    expect(r.length).toBe(3);
    expect(r[0].corregido.mae).toBeLessThan(r[0].base.mae);
  });
});

describe("rodeo derivado", () => {
  const mov = (pid, fecha, direccion, cantidad, categoria, extra = {}) => ({
    potrero_id: pid, fecha, datos: { direccion, cantidad, categoria, ...extra },
  });

  test("ordena por fecha aunque lleguen desordenados", () => {
    const e = calcularEstadoRodeo([
      mov("A", "2026-03-01", "salida", 10, "novillo", { destino: { tipo: "salida_campo" } }),
      mov("A", "2026-01-01", "entrada", 30, "novillo"),
    ]);
    expect(e.A.novillo).toBe(20);
  });

  test("salida vieja hacia otro lote genera la entrada implícita", () => {
    const e = calcularEstadoRodeo([
      mov("A", "2026-01-01", "entrada", 40, "vaquillona"),
      mov("A", "2026-02-01", "salida", 40, "vaquillona", { destino: { tipo: "lote", potreroId: "B" } }),
    ]);
    expect(e.A.vaquillona).toBe(0);
    expect(e.B.vaquillona).toBe(40);
  });

  test("transferencia pareada no se cuenta dos veces", () => {
    const e = calcularEstadoRodeo([
      mov("A", "2026-01-01", "entrada", 40, "vaquillona"),
      mov("A", "2026-02-01", "salida", 40, "vaquillona", { destino: { tipo: "lote", potreroId: "B" }, transferenciaId: "t1" }),
      mov("B", "2026-02-01", "entrada", 40, "vaquillona", { transferenciaId: "t1" }),
    ]);
    expect(e.B.vaquillona).toBe(40);
  });

  test("reporta inconsistencias en vez de ocultarlas", () => {
    const r = derivarRodeo([
      mov("A", "2026-01-01", "entrada", 10, "toro"),
      mov("A", "2026-01-05", "salida", 15, "toro", { destino: { tipo: "salida_campo" } }),
    ]);
    expect(r.estado.A.toro).toBe(0);
    expect(r.inconsistencias).toEqual([{ potreroId: "A", categoria: "toro", fecha: "2026-01-05", faltan: 5 }]);
  });

  test("registra desde cuándo está ocupado cada potrero", () => {
    const r = derivarRodeo([mov("A", "2026-01-01", "entrada", 10, "toro"), mov("A", "2026-01-03", "entrada", 5, "toro")]);
    expect(r.desdePorPotrero.A).toBe("2026-01-01");
  });
});

describe("intérprete de operaciones", () => {
  const potreros = [
    { id: "p2", nombre: "Lote 2" },
    { id: "p6", nombre: "Potrero 6" },
    { id: "pb", nombre: "El Bajo" },
    { id: "p12", nombre: "Lote 12" },
  ];

  test("ejemplo canónico de transferencia", () => {
    const r = interpretarOperacion("Pasé las 40 vaquillonas del lote 2 al potrero 6", potreros);
    expect(r).toMatchObject({ tipo: "movimiento", subtipo: "transferencia", cantidad: 40, categoria: "vaquillona", origenId: "p2", destinoId: "p6" });
    expect(r.faltantes).toEqual([]);
  });

  test("números en palabras y referencias cortas", () => {
    const r = interpretarOperacion("movimos treinta y cinco vacas de la 12 a la 2", potreros);
    expect(r).toMatchObject({ subtipo: "transferencia", cantidad: 35, categoria: "vaca_cria", origenId: "p12", destinoId: "p2" });
  });

  test("'vacas de cría' no se confunde con un potrero", () => {
    const r = interpretarOperacion("pasé 20 vacas de cría del bajo al 6", potreros);
    expect(r).toMatchObject({ origenId: "pb", destinoId: "p6", categoria: "vaca_cria" });
  });

  test("venta y muerte son salidas con motivo", () => {
    expect(interpretarOperacion("vendí 10 terneros del 2", potreros)).toMatchObject({ subtipo: "salida", motivo: "venta", origenId: "p2", cantidad: 10, categoria: "ternero" });
    expect(interpretarOperacion("murió una vaca en el lote 12", potreros)).toMatchObject({ subtipo: "salida", motivo: "muerte", origenId: "p12", cantidad: 1 });
  });

  test("entrada usa el potrero abierto si no se nombra", () => {
    const r = interpretarOperacion("entraron 25 novillos", potreros, { potreroContextoId: "pb" });
    expect(r).toMatchObject({ subtipo: "entrada", destinoId: "pb", cantidad: 25, categoria: "novillo" });
  });

  test("lluvia y medición de altura", () => {
    expect(interpretarOperacion("llovieron 32 mm", potreros)).toMatchObject({ tipo: "lluvia", mm: 32 });
    expect(interpretarOperacion("medí 12 cm en el potrero 6", potreros)).toMatchObject({ tipo: "medicion", alturaCm: 12, potreroId: "p6" });
  });

  test("informa lo que falta en vez de adivinar", () => {
    const r = interpretarOperacion("pasé los animales al 6", potreros);
    expect(r.faltantes).toEqual(expect.arrayContaining(["cantidad", "categoria", "potrero de origen"]));
    expect(interpretarOperacion("hola", potreros).tipo).toBe("desconocido");
  });

  test("número de potrero exacto: 2 no coincide con 12", () => {
    expect(resolverPotrero("2", potreros).id).toBe("p2");
  });
});
