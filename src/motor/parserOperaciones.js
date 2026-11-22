/**
 * Intérprete de operaciones dictadas o escritas en lenguaje de campo.
 * Basado en reglas (funciona offline y es predecible): nunca guarda nada por
 * sí mismo, devuelve una propuesta que el usuario confirma.
 *
 *   "Pasé las 40 vaquillonas del lote 2 al potrero 6"
 *   "Entraron 25 novillos al bajo"   "Vendí 10 terneros del 3"
 *   "Llovieron 25 mm"   "Murió una vaca en el 4"   "Medí 12 cm en el potrero 6"
 */

const NUM_PALABRAS = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200,
  trescientos: 300, trescientas: 300,
};

const CATEGORIA_SINONIMOS = [
  { re: /vacas? de invernada|vacas? gordas?|vacas? de descarte/, id: "vaca_invernada" },
  { re: /vaquillonas?|vaquillas?/, id: "vaquillona" },
  { re: /novillit[oa]s?|novillos?/, id: "novillo" },
  { re: /terner[oa]s?|guacher[oa]s?/, id: "ternero" },
  { re: /toros?/, id: "toro" },
  { re: /vacas?( de cr[ií]a)?|madres/, id: "vaca_cria" },
];

export function normalizar(s) {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.,;:!?¡¿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function palabrasANumero(texto) {
  return texto.replace(/\b(\w+)( y (\w+))?\b/g, (m, a, _y, b) => {
    const va = NUM_PALABRAS[a];
    const vb = b ? NUM_PALABRAS[b] : null;
    if (va != null && vb != null && va >= 20 && vb < 10) return String(va + vb);
    if (va != null && !b) return String(va);
    if (va != null && b && vb == null) return `${va} y ${b}`;
    return m;
  });
}

/** Busca el potrero cuyo nombre mejor coincide con la referencia hablada. */
export function resolverPotrero(ref, potreros) {
  if (!ref) return null;
  const r = normalizar(ref).replace(/^(el|la|los|las)\s+/, "").replace(/^(lote|potrero|parcela|cuadro)\s+/, "");
  if (!r) return null;
  const cands = potreros.map((p) => {
    const n = normalizar(p.nombre ?? p.name ?? "");
    const sinPref = n.replace(/^(lote|potrero|parcela|cuadro)\s+/, "");
    let score = 0;
    if (sinPref === r || n === r) score = 3;
    else if (/^\d+$/.test(r) && (sinPref.match(/\d+/g) ?? []).includes(r)) score = 2;
    else if (!/^\d+$/.test(r) && (sinPref.includes(r) || r.includes(sinPref))) score = 1;
    return { p, score };
  });
  const max = Math.max(0, ...cands.map((c) => c.score));
  if (max === 0) return null;
  const mejores = cands.filter((c) => c.score === max);
  return mejores.length === 1 ? mejores[0].p : { ambiguo: mejores.map((c) => c.p) };
}

function detectarCategoria(t) {
  for (const c of CATEGORIA_SINONIMOS) if (c.re.test(t)) return c.id;
  if (/\b(animales|cabezas|bichos|hacienda)\b/.test(t)) return null;
  return null;
}

const STOP = "(?:al|a|del|de|en|y|hoy|ayer|con|para|hacia|las|los|la|el|por|que)";
const REF = `((?:el|la|los|las)\\s+)?((?:lote|potrero|parcela|cuadro)\\s+)?((?!${STOP}\\b)[a-z0-9]+(?:\\s(?!${STOP}\\b)[a-z0-9]+)?)`;

/**
 * @param {string} texto
 * @param {Array<{ id: string, nombre?: string, name?: string }>} potreros
 * @param {{ potreroContextoId?: string|null }} [ctx] potrero abierto en pantalla
 */
export function interpretarOperacion(texto, potreros, ctx = {}) {
  const t = palabrasANumero(normalizar(texto));
  const faltantes = [];
  const potCtx = ctx.potreroContextoId ? potreros.find((p) => p.id === ctx.potreroContextoId) : null;

  const lluvia = t.match(/(llovi\w*|cayeron|cayo|lluvia( de)?)\D*(\d+(?:\s?\d+)?)\s*(mm|milimetros?)/);
  if (lluvia) {
    return { tipo: "lluvia", mm: Number(lluvia[3].replace(/\s/g, "")), potreroId: potCtx?.id ?? null, faltantes: [] };
  }

  const medicion = t.match(/(\d+(?:\s\d+)?)\s*(cm|centimetros?)/);
  if (medicion && /\b(medi|mide|altura|tiene|hay)\b/.test(t)) {
    const enRef = t.match(new RegExp(`\\ben\\s+${REF}`));
    const pot = enRef ? resolverPotrero(enRef[3], potreros) : potCtx;
    const r = { tipo: "medicion", metodo: "regla", alturaCm: Number(medicion[1].replace(/\s/g, ".")), faltantes };
    asignarPot(r, "potreroId", pot, faltantes, "potrero");
    return r;
  }

  const categoria = detectarCategoria(t);
  let tr = t;
  for (const c of CATEGORIA_SINONIMOS) tr = tr.replace(new RegExp(c.re.source, "g"), " ");
  tr = tr.replace(/\s+/g, " ");
  const deM = tr.match(new RegExp(`\\b(?:del|de la|de los|de las|desde el|desde la|de)\\s+${REF.replace("((?:el|la|los|las)\\s+)?", "()")}`));
  const aM = tr.match(new RegExp(`\\b(?:al|a la|a los|a las|para el|para la|hacia el|hacia la|a)\\s+${REF.replace("((?:el|la|los|las)\\s+)?", "()")}`));
  const enM = tr.match(new RegExp(`\\ben\\s+${REF}`));
  // La cantidad es un número que no forma parte de una referencia a potrero.
  let tq = tr;
  for (const m of [deM, aM, enM]) if (m) tq = tq.replace(m[0], " ");
  const cantM = tq.match(/\b(\d+)\b/);
  const cantidad = cantM ? Number(cantM[1]) : null;

  let subtipo = null;
  let motivo = null;
  if (/\b(muri\w*|murieron|muerto|muerta|mortandad)\b/.test(t)) { subtipo = "salida"; motivo = "muerte"; }
  else if (/\b(vend\w*|cargue|cargamos|embarque)\b/.test(t)) { subtipo = "salida"; motivo = "venta"; }
  else if (/\b(compre|compramos|llegaron|ingresaron|entraron|meti|metimos|entre|largue|largamos)\b/.test(t) && !deM) subtipo = "entrada";
  else if (/\b(sali\w*|saque|sacamos|retire|retiramos)\b/.test(t) && !aM) subtipo = "salida";
  else if (/\b(pase|pasamos|movi|movimos|cambie|cambiamos|lleve|llevamos|traslade|rote|rotamos|pasaron)\b/.test(t) || (deM && aM)) subtipo = "transferencia";

  if (!subtipo) return { tipo: "desconocido", texto, faltantes: ["no entendí la operación"] };

  const r = { tipo: "movimiento", subtipo, cantidad, categoria, motivo, faltantes };
  if (!cantidad) faltantes.push("cantidad");
  if (!categoria) faltantes.push("categoria");
  if (subtipo === "transferencia") {
    asignarPot(r, "origenId", deM ? resolverPotrero(deM[3], potreros) : potCtx, faltantes, "potrero de origen");
    asignarPot(r, "destinoId", aM ? resolverPotrero(aM[3], potreros) : null, faltantes, "potrero de destino");
    if (r.origenId && r.origenId === r.destinoId) faltantes.push("origen y destino son el mismo potrero");
  } else if (subtipo === "entrada") {
    const ref = aM?.[3] ?? enM?.[3];
    asignarPot(r, "destinoId", ref ? resolverPotrero(ref, potreros) : potCtx, faltantes, "potrero");
  } else {
    const ref = deM?.[3] ?? enM?.[3];
    asignarPot(r, "origenId", ref ? resolverPotrero(ref, potreros) : potCtx, faltantes, "potrero");
    if (!motivo) faltantes.push("motivo de salida");
  }
  return r;
}

function asignarPot(r, campo, pot, faltantes, etiqueta) {
  if (!pot) faltantes.push(etiqueta);
  else if (pot.ambiguo) {
    faltantes.push(`${etiqueta} (¿cuál de: ${pot.ambiguo.map((p) => p.nombre ?? p.name).join(", ")}?)`);
    r[`${campo}Opciones`] = pot.ambiguo.map((p) => p.id);
  } else r[campo] = pot.id;
}
