/**
 * Calibración y validación del modelo con mediciones de campo.
 *
 * Reglas:
 *  - Calibración y validación usan conjuntos separados (división temporal:
 *    las mediciones más nuevas validan lo ajustado con las más viejas).
 *  - Una corrección sólo se acepta si mejora el error en el conjunto de
 *    validación y hay un mínimo de pares; si no, se conserva el modelo base.
 *  - La corrección se "encoge" hacia la identidad con pocos datos para no
 *    sobreajustar a un puñado de mediciones.
 */

export const MIN_PARES_CALIBRACION = 8;
export const FRACCION_VALIDACION = 0.3;
/** Peso a priori (en pares equivalentes) de la identidad en la regresión encogida. */
export const PARES_PRIOR = 10;

/** @param {Array<{ predicho: number, observado: number }>} pares */
export function metricasError(pares) {
  const n = pares.length;
  if (n === 0) return { n: 0, mae: null, rmse: null, sesgo: null, errorRelativo: null };
  let sa = 0;
  let s2 = 0;
  let sb = 0;
  let so = 0;
  for (const { predicho, observado } of pares) {
    const e = predicho - observado;
    sa += Math.abs(e);
    s2 += e * e;
    sb += e;
    so += observado;
  }
  const mediaObs = so / n;
  return {
    n,
    mae: sa / n,
    rmse: Math.sqrt(s2 / n),
    sesgo: sb / n,
    errorRelativo: mediaObs > 0 ? sa / n / mediaObs : null,
  };
}

/** Divide pares ordenados por fecha: los más recientes quedan para validar. */
export function divisionTemporal(pares, fraccionValidacion = FRACCION_VALIDACION) {
  const ord = [...pares].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  const nVal = Math.max(1, Math.round(ord.length * fraccionValidacion));
  return { calibracion: ord.slice(0, ord.length - nVal), validacion: ord.slice(ord.length - nVal) };
}

/**
 * Ajuste observado = a + b·predicho por mínimos cuadrados, encogido hacia
 * (a=0, b=1) con un prior equivalente a `PARES_PRIOR` pares.
 */
export function ajustarCorreccionLineal(pares, paresPrior = PARES_PRIOR) {
  const n = pares.length;
  if (n < 2) return { a: 0, b: 1, n };
  const mx = pares.reduce((s, p) => s + p.predicho, 0) / n;
  const my = pares.reduce((s, p) => s + p.observado, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pares) {
    sxx += (p.predicho - mx) ** 2;
    sxy += (p.predicho - mx) * (p.observado - my);
  }
  const bOls = sxx > 0 ? sxy / sxx : 1;
  const w = n / (n + paresPrior);
  const b = w * bOls + (1 - w) * 1;
  const a = w * (my - bOls * mx);
  return { a, b, n };
}

export function aplicarCorreccion(valor, corr) {
  if (valor == null || !corr) return valor;
  return Math.max(0, corr.a + corr.b * valor);
}

/**
 * Evalúa si conviene adoptar una corrección.
 * @param {Array<{ fecha: string, predicho: number, observado: number }>} pares
 * @returns {{ aceptada: boolean, motivo: string, correccion: object|null,
 *             metricasBase: object, metricasCorregidas: object|null }}
 */
export function evaluarCalibracion(pares) {
  if (pares.length < MIN_PARES_CALIBRACION) {
    return {
      aceptada: false,
      motivo: `Hacen falta al menos ${MIN_PARES_CALIBRACION} mediciones comparables (hay ${pares.length}).`,
      correccion: null,
      metricasBase: metricasError(pares),
      metricasCorregidas: null,
    };
  }
  const { calibracion, validacion } = divisionTemporal(pares);
  const corr = ajustarCorreccionLineal(calibracion);
  const base = metricasError(validacion);
  const corregidas = metricasError(
    validacion.map((p) => ({ ...p, predicho: aplicarCorreccion(p.predicho, corr) })),
  );
  const mejora = base.rmse - corregidas.rmse;
  const aceptada = mejora > 0.05 * base.rmse;
  return {
    aceptada,
    motivo: aceptada
      ? `La corrección baja el error en mediciones nuevas de ${Math.round(base.rmse)} a ${Math.round(corregidas.rmse)} kg MS/ha.`
      : "La corrección no mejora lo suficiente en mediciones que no usó para ajustarse; se mantiene el modelo base.",
    correccion: aceptada ? corr : null,
    metricasBase: base,
    metricasCorregidas: corregidas,
    nCalibracion: calibracion.length,
    nValidacion: validacion.length,
  };
}

/**
 * Validación "dejando un campo afuera": ajusta con todos los campos menos uno
 * y mide el error en el excluido. Indica si el modelo generaliza.
 * @param {Array<{ campoId: string, fecha: string, predicho: number, observado: number }>} pares
 */
export function validacionPorCampo(pares) {
  const campos = [...new Set(pares.map((p) => p.campoId))];
  if (campos.length < 2) return null;
  return campos.map((c) => {
    const entren = pares.filter((p) => p.campoId !== c);
    const prueba = pares.filter((p) => p.campoId === c);
    const corr = ajustarCorreccionLineal(entren);
    return {
      campoId: c,
      base: metricasError(prueba),
      corregido: metricasError(prueba.map((p) => ({ ...p, predicho: aplicarCorreccion(p.predicho, corr) }))),
    };
  });
}
