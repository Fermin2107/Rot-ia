/**
 * Catálogo de recursos forrajeros: parámetros del motor por tipo de pastura.
 * Fuentes y nivel de verificación: docs/investigacion/bibliografia-agronomica.md
 * ([V] verificado en texto completo/abstract, [S] fragmento o fuente secundaria,
 * [NV] sin verificar → supuesto de diseño).
 *
 * Unidades: temperaturas °C · biomasa kg MS/ha (medida a ras del suelo) ·
 * altura cm · RUE g MS/MJ PAR absorbida · digestibilidad fracción 0–1.
 *
 * RUE "efectiva": se usa con fT·Ks·fAPAR(biomasa) (enfoque tipo ModVege, opción B
 * del informe). Su valor se ajustó para reproducir las magnitudes medidas en
 * INTA Balcarce para pasturas mejoradas — pico ~90 kg MS/ha/d en oct–nov y
 * 5–10 en invierno (Agnusdei 2001 [V]) — y queda dentro del rango satelital
 * 0,6–0,9 (Grigera 2007 [S]; Ortega 2023 [V]). NO está calibrada con
 * mediciones de ningún campo de Rotia.
 *
 * Remanente por altura: raigrás 4–5 cm (Teagasc [S]), festuca 6–8 cm o
 * 800–1.200 kg MS/ha en recría (Balcarce [S]), alfalfa ≥5 cm (INTA [S]).
 * La conversión a kg es incierta: no hay relación altura–masa regional para regla.
 * Campo natural: sin pauta verificada [NV].
 */

// Trapezoide C3: base 4 °C (ModVege [V]); plateau desde 15 °C en lugar de 10 °C
// porque con 10 °C el modelo sobreestima el crecimiento invernal medido (5–10).
const C3_TEMPLADA = { tBase: 4, tOpt1: 15, tOpt2: 22, tMax: 35 };
// Mezcla C3/C4: C4 con base ~9 °C y óptimo 25–35 °C (PampaGraze [S]) → provisorio.
const C3_C4_MIXTO = { tBase: 6, tOpt1: 18, tOpt2: 30, tMax: 40 };

/** Relación altura (regla, cm sin comprimir) → kg MS/ha: C-DAX en Uruguay, 13,78·mm + 774 (Ortega 2023 [V]). */
export const ALTURA_A_MASA_DEFAULT = { kgPorCm: 137.8, interceptoKg: 774 };

export const RECURSOS = {
  festuca: {
    label: "Festuca",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.85,
    biomasaMaxKgHa: 5000,
    remanenteKgHa: 1400,
    remanenteCm: 6,
    entradaKgHa: 2600,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.68,
    descansoMinDias: 18,
    ocupacionMaxDias: 5,
    estado: "provisorio",
  },
  raigras: {
    label: "Raigrás",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.85,
    biomasaMaxKgHa: 4800,
    remanenteKgHa: 1350,
    remanenteCm: 4.5,
    entradaKgHa: 2500,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.74,
    descansoMinDias: 15,
    ocupacionMaxDias: 3,
    estado: "provisorio",
  },
  alfalfa: {
    label: "Alfalfa",
    tipoFotosintetico: "C3",
    temperatura: { tBase: 5, tOpt1: 18, tOpt2: 28, tMax: 38 },
    rue: 0.95,
    biomasaMaxKgHa: 5500,
    remanenteKgHa: 1450,
    remanenteCm: 5,
    entradaKgHa: 2800,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.68,
    descansoMinDias: 28,
    ocupacionMaxDias: 5,
    estado: "provisorio",
  },
  pastura_mixta: {
    label: "Pastura consociada",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.85,
    biomasaMaxKgHa: 5000,
    remanenteKgHa: 1400,
    remanenteCm: 5.5,
    entradaKgHa: 2600,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.68,
    descansoMinDias: 20,
    ocupacionMaxDias: 5,
    estado: "provisorio",
  },
  campo_natural: {
    label: "Campo natural",
    tipoFotosintetico: "mixto",
    temperatura: C3_C4_MIXTO,
    // Relación naturalizada/implantada ≈ 0,27/0,6 de la EUR satelital (Grigera 2007 [S]).
    rue: 0.4,
    biomasaMaxKgHa: 4500,
    remanenteKgHa: 1500,
    remanenteCm: 6,
    entradaKgHa: 2400,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.58,
    descansoMinDias: 30,
    ocupacionMaxDias: 7,
    estado: "sin_pauta_verificada",
  },
  verdeo: {
    label: "Verdeo",
    tipoFotosintetico: "C3",
    temperatura: { tBase: 3, tOpt1: 13, tOpt2: 20, tMax: 32 },
    rue: 0.85,
    biomasaMaxKgHa: 4500,
    remanenteKgHa: 1300,
    remanenteCm: 5,
    entradaKgHa: 2300,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.75,
    descansoMinDias: 20,
    ocupacionMaxDias: 3,
    estado: "provisorio",
  },
  otro: {
    label: "Otro / sin especificar",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.75,
    biomasaMaxKgHa: 4800,
    remanenteKgHa: 1450,
    remanenteCm: 6,
    entradaKgHa: 2500,
    alturaAMasa: ALTURA_A_MASA_DEFAULT,
    digestibilidad: 0.65,
    descansoMinDias: 20,
    ocupacionMaxDias: 5,
    estado: "provisorio",
  },
};

/**
 * Eficiencia de cosecha (consumido / desaparecido). Sin valores verificados por
 * sistema para la pampa [NV]: supuestos de diseño, calibrables por campo.
 */
export const EFICIENCIA_COSECHA = {
  franja_diaria: 0.8,
  rotativo: 0.7,
  continuo: 0.55,
};

/** Stock medio objetivo de la plataforma: 1.500–2.000 kg MS/ha (Berone et al. 2022, INTA Balcarce [S/V]). */
export const STOCK_PLATAFORMA_OBJETIVO = { minKgHa: 1500, maxKgHa: 2000 };

export function recursoDe(tipoPasto) {
  return RECURSOS[tipoPasto] ?? RECURSOS.otro;
}

export function alturaAKgMsHa(cm, recurso) {
  const r = recurso?.alturaAMasa ?? ALTURA_A_MASA_DEFAULT;
  return r.interceptoKg + r.kgPorCm * cm;
}

/** Mezcla los parámetros base con overrides calibrados por campo/potrero. */
export function parametrosRecurso(tipoPasto, overrides = null) {
  const base = recursoDe(tipoPasto);
  if (!overrides || typeof overrides !== "object") return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(overrides)) {
    if (k in base && typeof v === typeof base[k]) out[k] = v;
  }
  return out;
}
