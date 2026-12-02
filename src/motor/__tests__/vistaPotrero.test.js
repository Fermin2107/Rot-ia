import { estadoVisualPotrero } from "../vistaPotrero";
import { RECURSOS } from "../recursos";
import { construirFilasEvento } from "../../utils/eventos";
import { calcularEstadoRodeo } from "../../utils/motorRodeo";

const recurso = RECURSOS.festuca;
const hoy = "2026-11-01";

describe("estado visual del potrero", () => {
  test("ocupado y sin datos", () => {
    expect(estadoVisualPotrero({ ocupado: true, hoy }).kind).toBe("en_uso");
    expect(estadoVisualPotrero({ estado: { kgMsHa: null }, ocupado: false, hoy }).kind).toBe("sin_datos");
  });

  test("listo cuando hay pasto y descanso suficiente", () => {
    const v = estadoVisualPotrero({ estado: { kgMsHa: 2900, recurso, crecimientoRecienteKgHaDia: 40 }, ocupado: false, ultimaSalida: "2026-09-01", hoy });
    expect(v.listo).toBe(true);
    expect(v.primaryLine).toMatch(/Listo para entrar/);
  });

  test("mucho pasto pero descanso corto no está listo", () => {
    const v = estadoVisualPotrero({ estado: { kgMsHa: 3000, recurso, crecimientoRecienteKgHaDia: 40 }, ocupado: false, ultimaSalida: "2026-10-28", hoy });
    expect(v.listo).toBe(false);
    expect(v.hint).toMatch(/descanso/);
  });

  test("calcula días hasta estar listo con el crecimiento reciente", () => {
    const v = estadoVisualPotrero({ estado: { kgMsHa: 2000, recurso, crecimientoRecienteKgHaDia: 40 }, ocupado: false, ultimaSalida: "2026-09-01", hoy });
    expect(v.diasParaListo).toBe(Math.ceil((recurso.entradaKgHa * 0.9 - 2000) / 40));
    expect(v.tier).toBe("recup");
  });
});

describe("filas de evento", () => {
  test("transferencia se guarda como par y el rodeo la cuenta una sola vez", () => {
    const filas = construirFilasEvento({
      tipo: "movimiento",
      fields: { cantidad: "40", categoria: "vaquillona", direccion: "salida", destino: { tipo: "lote", potreroId: "B" } },
      potreroId: "A",
      fechaIso: "2026-11-01T10:00:00.000Z",
      nombreDestino: "Lote 6",
      nombreOrigen: "Lote 2",
    });
    expect(filas).toHaveLength(2);
    expect(filas[0].datos.transferenciaId).toBe(filas[1].datos.transferenciaId);
    expect(filas[1]).toMatchObject({ potrero_id: "B", datos: { direccion: "entrada" } });
    expect(filas[0].descripcion).toMatch(/Lote 6/);
    const estado = calcularEstadoRodeo([
      { potrero_id: "A", fecha: "2026-10-01T10:00:00Z", datos: { direccion: "entrada", cantidad: 40, categoria: "vaquillona" } },
      ...filas,
    ]);
    expect(estado.A.vaquillona).toBe(0);
    expect(estado.B.vaquillona).toBe(40);
  });

  test("evento simple genera una sola fila", () => {
    const filas = construirFilasEvento({ tipo: "medicion", fields: { metodo: "regla", alturaCm: 12 }, potreroId: "A" });
    expect(filas).toHaveLength(1);
    expect(filas[0].descripcion).toMatch(/12 cm/);
  });
});
