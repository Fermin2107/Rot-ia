/**
 * Catálogo de recursos forrajeros: parámetros del motor por tipo de pastura.
 *
 * Unidades: temperaturas °C · biomasa kg MS/ha (medida a ras del suelo) ·
 * altura cm · RUE g MS/MJ PAR absorbida · digestibilidad fracción 0–1.
 *
 * `estado` de cada parámetro:
 *   "literatura"  → valor tomado de fuentes citadas en docs/investigacion
 *   "provisorio"  → orden de magnitud razonable, sin validación local
 * Ningún valor está calibrado con mediciones de campo propias todavía.
 */

const C3_TEMPLADA = { tBase: 4, tOpt1: 15, tOpt2: 22, tMax: 32 };
const C4_O_MIXTO = { tBase: 8, tOpt1: 22, tOpt2: 30, tMax: 40 };

export const RECURSOS = {
  festuca: {
    label: "Festuca",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.65,
    biomasaMaxKgHa: 5000,
    remanenteKgHa: 1500,
    remanenteCm: 6,
    entradaKgHa: 2800,
    kgMsPorCm: 220,
    digestibilidad: 0.68,
    descansoMinDias: 18,
    estado: "provisorio",
  },
  raigras: {
    label: "Raigrás",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.7,
    biomasaMaxKgHa: 4800,
    remanenteKgHa: 1400,
    remanenteCm: 5,
    entradaKgHa: 2600,
    kgMsPorCm: 220,
    digestibilidad: 0.74,
    descansoMinDias: 15,
    estado: "provisorio",
  },
  alfalfa: {
    label: "Alfalfa",
    tipoFotosintetico: "C3",
    temperatura: { tBase: 5, tOpt1: 18, tOpt2: 28, tMax: 36 },
    rue: 0.8,
    biomasaMaxKgHa: 5500,
    remanenteKgHa: 1300,
    remanenteCm: 6,
    entradaKgHa: 2800,
    kgMsPorCm: 180,
    digestibilidad: 0.68,
    descansoMinDias: 28,
    estado: "provisorio",
  },
  pastura_mixta: {
    label: "Pastura consociada",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.68,
    biomasaMaxKgHa: 5000,
    remanenteKgHa: 1500,
    remanenteCm: 6,
    entradaKgHa: 2700,
    kgMsPorCm: 210,
    digestibilidad: 0.68,
    descansoMinDias: 20,
    estado: "provisorio",
  },
  campo_natural: {
    label: "Campo natural",
    tipoFotosintetico: "mixto",
    temperatura: C4_O_MIXTO,
    rue: 0.5,
    biomasaMaxKgHa: 4500,
    remanenteKgHa: 1500,
    remanenteCm: 6,
    entradaKgHa: 2500,
    kgMsPorCm: 180,
    digestibilidad: 0.58,
    descansoMinDias: 30,
    estado: "provisorio",
  },
  verdeo: {
    label: "Verdeo",
    tipoFotosintetico: "C3",
    temperatura: { tBase: 3, tOpt1: 13, tOpt2: 20, tMax: 30 },
    rue: 0.7,
    biomasaMaxKgHa: 4500,
    remanenteKgHa: 1000,
    remanenteCm: 5,
    entradaKgHa: 2200,
    kgMsPorCm: 200,
    digestibilidad: 0.75,
    descansoMinDias: 20,
    estado: "provisorio",
  },
  otro: {
    label: "Otro / sin especificar",
    tipoFotosintetico: "C3",
    temperatura: C3_TEMPLADA,
    rue: 0.62,
    biomasaMaxKgHa: 4800,
    remanenteKgHa: 1500,
    remanenteCm: 6,
    entradaKgHa: 2600,
    kgMsPorCm: 200,
    digestibilidad: 0.65,
    descansoMinDias: 20,
    estado: "provisorio",
  },
};

/** Eficiencia de cosecha: fracción del forraje que desaparece y es efectivamente consumida. */
export const EFICIENCIA_COSECHA = {
  franja_diaria: 0.8,
  rotativo: 0.7,
  continuo: 0.55,
};

export function recursoDe(tipoPasto) {
  return RECURSOS[tipoPasto] ?? RECURSOS.otro;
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
