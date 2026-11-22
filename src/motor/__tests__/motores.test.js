import { sumarDias, diasEntre, estacionDe } from "../fechas";
import { RECURSOS, parametrosRecurso, alturaAKgMsHa } from "../recursos";
import {
  factorTemperatura,
  pasoBalanceHidrico,
  correrBalanceHidrico,
  crecimientoDiario,
  fAparDesdeNdvi,
} from "../crecimiento";
import {
  ndviABiomasa,
  biomasaANdvi,
  observacionSatelital,
  observacionMedicion,
  predecir,
  corregir,
} from "../biomasa";
import { consumoPotencialCabeza, demandaGrupo, nemDesdeDigestibilidad } from "../demanda";
import { estimarEstadoPotrero, disponibilidad } from "../estadoPotrero";

const festuca = RECURSOS.festuca;

describe("fechas", () => {
  test("suma y diferencia de días cruzando meses y años", () => {
    expect(sumarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(diasEntre("2026-02-27", "2026-03-01")).toBe(2);
  });
  test("estaciones del hemisferio sur", () => {
    expect(estacionDe("2026-01-15")).toBe("verano");
    expect(estacionDe("2026-07-15")).toBe("invierno");
    expect(estacionDe("2026-10-15")).toBe("primavera");
  });
});

describe("recursos", () => {
  test("overrides válidos reemplazan, inválidos se ignoran", () => {
    const p = parametrosRecurso("festuca", { remanenteKgHa: 1700, rue: "x", inventado: 3 });
    expect(p.remanenteKgHa).toBe(1700);
    expect(p.rue).toBe(festuca.rue);
    expect(p.inventado).toBeUndefined();
  });
  test("tipo desconocido cae en 'otro'", () => {
    expect(parametrosRecurso("xyz").label).toMatch(/Otro/);
  });
});

describe("crecimiento", () => {
  test("respuesta trapezoidal a temperatura", () => {
    const t = festuca.temperatura;
    expect(factorTemperatura(t.tBase, t)).toBe(0);
    expect(factorTemperatura(18, t)).toBe(1);
    expect(factorTemperatura(t.tMax, t)).toBe(0);
    expect(factorTemperatura(9.5, t)).toBeCloseTo(0.5, 5);
  });

  test("balance hídrico conserva masa y respeta la capacidad", () => {
    const r = pasoBalanceHidrico(100, { lluviaMm: 50, et0Mm: 5 }, 120);
    expect(r.aguaMm).toBe(120);
    expect(r.excesoMm).toBeCloseTo(100 - r.etrMm + 50 - 120, 6);
  });

  test("sin lluvia el suelo se seca y aparece estrés hídrico", () => {
    const serie = Array.from({ length: 40 }, (_, i) => ({ fecha: sumarDias("2026-01-01", i), lluviaMm: 0, et0Mm: 6 }));
    const r = correrBalanceHidrico(serie, 120, 120);
    expect(r.aguaRelativa).toBeLessThan(0.2);
    expect(r.porDia[r.porDia.length - 1].ks).toBeLessThan(0.5);
  });

  test("magnitudes coherentes con INTA Balcarce: pico primaveral alto, invierno 5–10", () => {
    const primavera = crecimientoDiario({
      fecha: "2026-10-15", recurso: festuca, clima: { radiacionMJ: 22, tempMedia: 16 }, ks: 1, biomasa: 1800,
    });
    const invierno = crecimientoDiario({
      fecha: "2026-07-15", recurso: festuca, clima: { radiacionMJ: 8, tempMedia: 8 }, ks: 1, biomasa: 1800,
    });
    expect(primavera.metodo).toBe("rue");
    expect(primavera.kgHaDia).toBeGreaterThan(25);
    expect(primavera.kgHaDia).toBeLessThan(100);
    expect(invierno.kgHaDia).toBeLessThan(primavera.kgHaDia / 3);
    expect(invierno.kgHaDia).toBeGreaterThan(3);
    expect(invierno.kgHaDia).toBeLessThan(12);
    const noviembre = crecimientoDiario({
      fecha: "2026-11-15", recurso: festuca, clima: { radiacionMJ: 25, tempMedia: 17 }, ks: 1, biomasa: 2200,
    });
    expect(noviembre.kgHaDia).toBeGreaterThan(70);
    expect(noviembre.kgHaDia).toBeLessThan(110);
  });

  test("sin agua no hay crecimiento y cerca del techo se frena", () => {
    const base = { fecha: "2026-10-15", recurso: festuca, clima: { radiacionMJ: 22, tempMedia: 16 } };
    expect(crecimientoDiario({ ...base, ks: 0, biomasa: 1800 }).kgHaDia).toBe(0);
    const alto = crecimientoDiario({ ...base, ks: 1, biomasa: 4800 }).kgHaDia;
    const medio = crecimientoDiario({ ...base, ks: 1, biomasa: 2000 }).kgHaDia;
    expect(alto).toBeLessThan(medio);
  });

  test("sin radiación usa la tabla mensual sin duplicar el efecto temperatura", () => {
    const r = crecimientoDiario({ fecha: "2026-07-10", recurso: festuca, clima: { tempMedia: 6 }, ks: 1, biomasa: 1500 });
    expect(r.metodo).toBe("tabla");
    expect(r.kgHaDia).toBeCloseTo(7, 5);
  });
});

describe("biomasa", () => {
  test("curva NDVI→biomasa monótona, con inversa y saturación ~3000 kg en NDVI 0.8", () => {
    const a = ndviABiomasa(0.4);
    const b = ndviABiomasa(0.6);
    expect(b).toBeGreaterThan(a);
    expect(biomasaANdvi(b)).toBeCloseTo(0.6, 3);
    expect(ndviABiomasa(0.8)).toBeGreaterThan(2800);
    expect(ndviABiomasa(0.8)).toBeLessThan(3200);
  });

  test("lectura saturada no baja una estimación más alta", () => {
    const obs = observacionSatelital({ ndvi: 0.85, fecha: "2026-10-01" });
    expect(obs.saturado).toBe(true);
    expect(corregir({ x: 3800, P: 300 ** 2 }, obs).x).toBe(3800);
    expect(corregir({ x: 2000, P: 300 ** 2 }, obs).x).toBeGreaterThan(2000);
  });

  test("fPAR de Oyarzabal: 0 con suelo desnudo y tope 0,95", () => {
    expect(fAparDesdeNdvi(0.2)).toBe(0);
    expect(fAparDesdeNdvi(0.95)).toBe(0.95);
    expect(fAparDesdeNdvi(0.8)).toBeCloseTo((9 - 1.55) / (11.62 - 1.55), 5);
  });

  test("NDVI saturado y pocos píxeles aumentan la incertidumbre", () => {
    const normal = observacionSatelital({ ndvi: 0.55, fecha: "2026-10-01", nPixeles: 50 }, festuca);
    const sat = observacionSatelital({ ndvi: 0.82, fecha: "2026-10-01", nPixeles: 3 }, festuca);
    expect(sat.sigma / sat.kgMsHa).toBeGreaterThan(normal.sigma / normal.kgMsHa);
    expect(sat.motivos.length).toBe(2);
  });

  test("altura con regla se convierte con kg MS/cm del recurso", () => {
    const m = observacionMedicion({ fecha: "2026-10-01", metodo: "regla", alturaCm: 10 }, festuca);
    expect(m.kgMsHa).toBeCloseTo(alturaAKgMsHa(10, festuca), 6);
    expect(m.kgMsHa).toBeCloseTo(137.8 * 10 + 774, 6);
  });

  test("el filtro pondera más la fuente más precisa", () => {
    const prior = { x: 2000, P: 600 ** 2 };
    const corte = corregir(prior, { kgMsHa: 2600, sigma: 150 });
    expect(corte.x).toBeGreaterThan(2500);
    const visual = corregir(prior, { kgMsHa: 2600, sigma: 900 });
    expect(visual.x).toBeLessThan(2300);
    expect(corte.P).toBeLessThan(prior.P);
  });

  test("la predicción aumenta la varianza y nunca baja del mínimo físico", () => {
    const e = predecir({ x: 300, P: 100 }, 0, 1000);
    expect(e.x).toBe(200);
    expect(e.P).toBeGreaterThan(100);
  });
});

describe("demanda (NRC)", () => {
  test("NEm crece con la digestibilidad", () => {
    expect(nemDesdeDigestibilidad(0.75)).toBeGreaterThan(nemDesdeDigestibilidad(0.6));
  });

  test("consumo de vaca 450 kg entre 1.8% y 2.8% del peso vivo", () => {
    const c = consumoPotencialCabeza({ categoria: "vaca_cria", pesoKg: 450, digestibilidad: 0.65 });
    expect(c.kgMsDia / 450).toBeGreaterThan(0.018);
    expect(c.kgMsDia / 450).toBeLessThan(0.028);
  });

  test("lactancia suma y preñez resta respecto a vaca seca", () => {
    const seca = consumoPotencialCabeza({ categoria: "vaca_cria", pesoKg: 450, digestibilidad: 0.65 }).kgMsDia;
    const lact = consumoPotencialCabeza({ categoria: "vaca_cria", pesoKg: 450, digestibilidad: 0.65, lecheKgDia: 8 }).kgMsDia;
    const pre = consumoPotencialCabeza({ categoria: "vaca_cria", pesoKg: 450, digestibilidad: 0.65, prenada: true }).kgMsDia;
    expect(lact).toBeCloseTo(seca + 1.6, 5);
    expect(pre).toBeLessThan(seca);
  });

  test("recría consume más % PV que vaca adulta", () => {
    const r = consumoPotencialCabeza({ categoria: "vaquillona", pesoKg: 300, digestibilidad: 0.68 });
    const v = consumoPotencialCabeza({ categoria: "vaca_cria", pesoKg: 450, digestibilidad: 0.68 });
    expect(r.kgMsDia / 300).toBeGreaterThan(v.kgMsDia / 450);
  });

  test("grupo agrega cabezas, EV y marca pesos de referencia", () => {
    const g = demandaGrupo({ vaca_cria: 30, ternero: { n: 25, pesoKg: 160 } }, festuca);
    expect(g.cabezas).toBe(55);
    expect(g.fraccionConPesoReal).toBeCloseTo(25 / 55, 5);
    expect(g.kgMsDia).toBeGreaterThan(30 * 8);
  });
});

describe("estado del potrero", () => {
  const hoy = "2026-10-30";
  const area = 20;

  test("sin observaciones no inventa un valor", () => {
    const r = estimarEstadoPotrero({ hoy, recurso: festuca, areaHa: area });
    expect(r.kgMsHa).toBeNull();
    expect(r.requiereVerificacion).toBe(true);
  });

  test("el pastoreo posterior a la imagen se descuenta", () => {
    const obs = [{ fecha: "2026-10-20", ndvi: 0.6, nPixeles: 50 }];
    const clima = {};
    for (let i = 0; i <= 10; i++) clima[sumarDias("2026-10-20", i)] = { radiacionMJ: 22, tempMedia: 16 };
    const sinPastoreo = estimarEstadoPotrero({ hoy, recurso: festuca, areaHa: area, observacionesNdvi: obs, climaPorDia: clima });
    const desap = {};
    for (let i = 3; i <= 10; i++) desap[sumarDias("2026-10-20", i)] = 1500;
    const conPastoreo = estimarEstadoPotrero({
      hoy, recurso: festuca, areaHa: area, observacionesNdvi: obs, climaPorDia: clima, desaparicionKgDia: desap,
    });
    expect(conPastoreo.kgMsHa).toBeLessThan(sinPastoreo.kgMsHa - 500);
    expect(sinPastoreo.razones.join(" ")).toMatch(/hace 10 días/);
  });

  test("una medición reciente domina sobre una imagen vieja y sube la confianza", () => {
    const r = estimarEstadoPotrero({
      hoy,
      recurso: festuca,
      areaHa: area,
      observacionesNdvi: [{ fecha: "2026-09-25", ndvi: 0.5 }],
      mediciones: [{ fecha: hoy, metodo: "corte", kgMsHa: 2400 }],
    });
    expect(Math.abs(r.kgMsHa - 2400)).toBeLessThan(200);
    expect(r.fuenteUltima).toBe("corte");
    expect(r.confianza).not.toBe("baja");
    expect(r.p10).toBeLessThan(r.kgMsHa);
    expect(r.p90).toBeGreaterThan(r.kgMsHa);
  });

  test("disponibilidad descuenta el remanente", () => {
    expect(disponibilidad(2500, 10, festuca).kgMsTotal).toBe((2500 - festuca.remanenteKgHa) * 10);
    expect(disponibilidad(1000, 10, festuca).kgMsTotal).toBe(0);
  });
});
