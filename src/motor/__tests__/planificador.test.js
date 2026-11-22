import { RECURSOS } from "../recursos";
import { sumarDias } from "../fechas";
import { simularCampo, planConIncertidumbre, compararEscenarios, ESCENARIOS_ESTANDAR } from "../planificador";

const hoy = "2026-10-01";
const festuca = RECURSOS.festuca;

function potrero(id, kg, lng, extra = {}) {
  return { id, nombre: id, areaHa: 10, recurso: festuca, centroide: [-37, -58 + lng], kgMsHa: kg, sigma: 300, ...extra };
}

function climaPrimavera(dias = 16, lluvia = 3) {
  return Array.from({ length: dias }, (_, i) => ({
    fecha: sumarDias(hoy, i), radiacionMJ: 22, tempMedia: 16, lluviaMm: lluvia, et0Mm: 4,
  }));
}

describe("planificador coordinado", () => {
  test("dos lotes nunca reciben el mismo potrero destino el mismo día", () => {
    const r = simularCampo({
      hoy,
      potreros: [potrero("A", 1450, 0), potrero("B", 1450, 0.001), potrero("C", 3000, 0.002), potrero("D", 2900, 0.01)],
      lotes: [
        { id: "L1", potreroId: "A", grupo: { vaca_cria: 60 } },
        { id: "L2", potreroId: "B", grupo: { vaca_cria: 60 } },
      ],
      climaFuturo: climaPrimavera(),
      opciones: { horizonteDias: 5 },
    });
    const destinos = r.lotes.map((l) => l.movimientos[0]?.hacia).filter(Boolean);
    expect(destinos.length).toBe(2);
    expect(new Set(destinos).size).toBe(2);
  });

  test("el lote sale cuando el pasto llega al remanente objetivo", () => {
    const r = simularCampo({
      hoy,
      potreros: [potrero("A", 2500, 0), potrero("B", 3000, 0.002)],
      lotes: [{ id: "L1", potreroId: "A", grupo: { vaca_cria: 120 } }],
      climaFuturo: climaPrimavera(),
      opciones: { horizonteDias: 30 },
    });
    const l = r.lotes[0];
    expect(l.movimientos[0].hacia).toBe("B");
    const tray = r.potreros.find((p) => p.id === "A").trayectoria;
    const dia = l.diasHastaSalida;
    expect(tray[dia]).toBeLessThan(festuca.remanenteKgHa + 200);
    expect(dia).toBeGreaterThan(1);
  });

  test("prefiere el potrero cercano entre opciones de pasto similar", () => {
    const r = simularCampo({
      hoy,
      potreros: [potrero("A", 1420, 0), potrero("Lejos", 3000, 0.1), potrero("Cerca", 2950, 0.001)],
      lotes: [{ id: "L1", potreroId: "A", grupo: { vaca_cria: 40 } }],
      climaFuturo: climaPrimavera(),
      opciones: { horizonteDias: 3 },
    });
    expect(r.lotes[0].movimientos[0].hacia).toBe("Cerca");
  });

  test("respeta descanso mínimo: no vuelve a un potrero recién pastoreado si hay otro listo", () => {
    const r = simularCampo({
      hoy,
      potreros: [
        potrero("A", 1420, 0),
        potrero("Recien", 3200, 0.001, { ultimaSalida: sumarDias(hoy, -5) }),
        potrero("Listo", 2800, 0.003, { ultimaSalida: sumarDias(hoy, -40) }),
      ],
      lotes: [{ id: "L1", potreroId: "A", grupo: { vaca_cria: 40 } }],
      climaFuturo: climaPrimavera(),
      opciones: { horizonteDias: 3 },
    });
    expect(r.lotes[0].movimientos[0].hacia).toBe("Listo");
  });

  test("sobrecarga extrema genera déficit y entradas forzadas", () => {
    const r = simularCampo({
      hoy,
      potreros: [potrero("A", 1800, 0), potrero("B", 1900, 0.001), potrero("C", 1900, 0.002)],
      lotes: [{ id: "L1", potreroId: "A", grupo: { vaca_cria: 400 } }],
      climaFuturo: climaPrimavera(16, 0),
      opciones: { horizonteDias: 20 },
    });
    expect(r.deficitTotalKg).toBeGreaterThan(0);
    expect(r.alertas.some((a) => a.tipo === "deficit")).toBe(true);
  });

  test("intervalo de incertidumbre ordenado: pesimista sale antes que optimista", () => {
    const r = planConIncertidumbre({
      hoy,
      potreros: [potrero("A", 2600, 0), potrero("B", 3000, 0.002), potrero("C", 3000, 0.003)],
      lotes: [{ id: "L1", potreroId: "A", grupo: { vaca_cria: 120 } }],
      climaFuturo: climaPrimavera(),
      opciones: { horizonteDias: 40 },
    });
    const [pes, opt] = r.lotes[0].diasHastaSalidaRango;
    const central = r.lotes[0].diasHastaSalida;
    expect(central).not.toBeNull();
    expect(pes).toBeLessThanOrEqual(central);
    // null = no necesita salir dentro del horizonte (más que cualquier valor).
    if (opt != null) expect(opt).toBeGreaterThanOrEqual(central);
  });

  test("escenario sin lluvia nunca deja más pasto que el central", () => {
    const input = {
      hoy,
      potreros: [potrero("A", 2600, 0), potrero("B", 2800, 0.002), potrero("C", 2700, 0.003)],
      lotes: [{ id: "L1", potreroId: "A", grupo: { vaca_cria: 60 } }],
      climaFuturo: climaPrimavera(16, 6),
      aguaInicialMm: 50,
      opciones: { horizonteDias: 16 },
    };
    const res = compararEscenarios(input, ESCENARIOS_ESTANDAR);
    const sinLluvia = res.find((x) => x.id === "sin_lluvia");
    const masCarga = res.find((x) => x.id === "carga_mas20");
    expect(sinLluvia.deltaCoberturaKgHa).toBeLessThan(0);
    expect(masCarga.deltaCoberturaKgHa).toBeLessThan(0);
  });
});
