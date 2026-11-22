import { entradaNdviDesdeHistorial } from "../../utils/ndviHistorialService";

const filas = [
  { fecha: "2026-11-01", ndvi_valor: "0.610" },
  { fecha: "2026-11-11", ndvi_valor: "0.655" },
];

test("usa lo guardado si la última lectura tiene hasta 5 días", () => {
  const e = entradaNdviDesdeHistorial(filas, new Date("2026-11-15T12:00:00"));
  expect(e).toMatchObject({ status: "ok", meanNdvi: 0.655, intervalTo: "2026-11-11", desdeCache: true });
  expect(e.history).toHaveLength(2);
});

test("pide al satélite si lo guardado es viejo o no hay nada", () => {
  expect(entradaNdviDesdeHistorial(filas, new Date("2026-11-20T12:00:00"))).toBeNull();
  expect(entradaNdviDesdeHistorial([], new Date())).toBeNull();
  expect(entradaNdviDesdeHistorial(undefined, new Date())).toBeNull();
});
