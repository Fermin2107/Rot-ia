/**
 * Motor 4 — Demanda animal (kg MS/día).
 *
 * Distingue:
 *   requerimiento potencial → consumo voluntario predicho (NRC Beef 1996/2000)
 *   consumo estimado        → potencial limitado por la asignación de forraje
 *   desaparición de forraje → consumo / eficiencia de cosecha (pisoteo, rechazo)
 *
 * Ecuaciones NRC (SBW = peso vivo vacío ≈ 0.96·PV; NEm en Mcal/kg MS):
 *   terneros:   DMI = SBW^0.75 · (0.2435·NEm − 0.0466·NEm² − 0.1128) / NEm
 *   recría:     DMI = SBW^0.75 · (0.2435·NEm − 0.0466·NEm² − 0.0869) / NEm
 *   vacas:      DMI = SBW^0.75 · (0.04997·NEm² + 0.04631) / NEm   (+0.2·leche si lacta)
 *   vacas preñadas: término independiente 0.03840 en lugar de 0.04631
 * NEm se deriva de la digestibilidad del forraje: TDN ≈ DMS, DE = 4.409·TDN,
 * EM = 0.82·DE, NEm = 1.37·EM − 0.138·EM² + 0.0105·EM³ − 1.12.
 */

export const CATEGORIAS = {
  vaca_cria: { label: "Vaca de cría", pesoRefKg: 450, tipo: "vaca" },
  vaca_invernada: { label: "Vaca de invernada", pesoRefKg: 420, tipo: "vaca" },
  novillo: { label: "Novillo", pesoRefKg: 350, tipo: "recria" },
  vaquillona: { label: "Vaquillona", pesoRefKg: 320, tipo: "recria" },
  ternero: { label: "Ternero/a", pesoRefKg: 180, tipo: "ternero" },
  toro: { label: "Toro", pesoRefKg: 750, tipo: "vaca" },
};

/** Equivalente Vaca (EV) aproximado por categoría, solo para indicadores de carga. */
export const EV_CATEGORIA = {
  vaca_cria: 1,
  vaca_invernada: 0.9,
  novillo: 0.8,
  vaquillona: 0.75,
  ternero: 0.45,
  toro: 1.3,
};

export function nemDesdeDigestibilidad(dms) {
  const tdn = Math.min(0.85, Math.max(0.4, dms));
  const de = 4.409 * tdn;
  const em = 0.82 * de;
  return 1.37 * em - 0.138 * em ** 2 + 0.0105 * em ** 3 - 1.12;
}

/**
 * Consumo voluntario potencial por cabeza (kg MS/día).
 * @param {{ categoria: string, pesoKg?: number|null, digestibilidad: number,
 *           prenada?: boolean, lecheKgDia?: number|null }} a
 */
export function consumoPotencialCabeza(a) {
  const cat = CATEGORIAS[a.categoria] ?? CATEGORIAS.vaca_cria;
  const pv = a.pesoKg != null && a.pesoKg > 0 ? a.pesoKg : cat.pesoRefKg;
  const sbw = 0.96 * pv;
  const nem = Math.max(0.6, nemDesdeDigestibilidad(a.digestibilidad));
  const m = sbw ** 0.75;
  let dmi;
  if (cat.tipo === "ternero") {
    dmi = (m * (0.2435 * nem - 0.0466 * nem ** 2 - 0.1128)) / nem;
  } else if (cat.tipo === "recria") {
    dmi = (m * (0.2435 * nem - 0.0466 * nem ** 2 - 0.0869)) / nem;
  } else {
    const indep = a.prenada ? 0.0384 : 0.04631;
    dmi = (m * (0.04997 * nem ** 2 + indep)) / nem;
    if (a.lecheKgDia > 0) dmi += 0.2 * a.lecheKgDia;
  }
  return {
    kgMsDia: Math.max(0, dmi),
    pesoUsadoKg: pv,
    pesoEsReferencia: !(a.pesoKg > 0),
    nem,
  };
}

/**
 * Limitación del consumo por asignación de forraje (kg MS ofrecido / kg PV / día).
 * Con asignaciones bajas el animal no llega a su potencial. Forma exponencial
 * de saturación: 95% del potencial con ~4 kg MS/100 kg PV (supuesto a calibrar).
 */
export function factorAsignacion(asignacionKgPorKgPv) {
  if (asignacionKgPorKgPv == null || !Number.isFinite(asignacionKgPorKgPv)) return 1;
  if (asignacionKgPorKgPv <= 0) return 0;
  return 1 - Math.exp(-75 * asignacionKgPorKgPv);
}

/**
 * Demanda de un grupo de animales.
 * @param {Record<string, number | { n: number, pesoKg?: number, prenada?: boolean, lecheKgDia?: number }>} grupo
 * @param {{ digestibilidad: number }} recurso
 */
export function demandaGrupo(grupo, recurso) {
  let total = 0;
  let cabezas = 0;
  let pesoTotal = 0;
  let ev = 0;
  let conPesoReal = 0;
  const detalle = [];
  for (const [categoria, v] of Object.entries(grupo ?? {})) {
    const item = typeof v === "number" ? { n: v } : v ?? {};
    const n = Number(item.n);
    if (!Number.isFinite(n) || n <= 0) continue;
    const c = consumoPotencialCabeza({ ...item, categoria, digestibilidad: recurso.digestibilidad });
    total += n * c.kgMsDia;
    cabezas += n;
    pesoTotal += n * c.pesoUsadoKg;
    ev += n * (EV_CATEGORIA[categoria] ?? 1);
    if (!c.pesoEsReferencia) conPesoReal += n;
    detalle.push({ categoria, n, kgMsDiaCabeza: c.kgMsDia, pesoKg: c.pesoUsadoKg });
  }
  return {
    kgMsDia: total,
    cabezas,
    pesoVivoTotalKg: pesoTotal,
    ev,
    fraccionConPesoReal: cabezas > 0 ? conPesoReal / cabezas : 0,
    detalle,
  };
}
