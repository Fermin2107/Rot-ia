// El motor trabaja con días calendario "YYYY-MM-DD" para que las simulaciones
// sean deterministas e independientes de la zona horaria del dispositivo.

const MS_DIA = 86400000;

export function isoDia(d) {
  if (typeof d === "string") return d.slice(0, 10);
  const x = d instanceof Date ? d : new Date(d);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const dd = String(x.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function utcMs(iso) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function sumarDias(iso, n) {
  const t = new Date(utcMs(iso) + n * MS_DIA);
  return t.toISOString().slice(0, 10);
}

export function diasEntre(desde, hasta) {
  return Math.round((utcMs(isoDia(hasta)) - utcMs(isoDia(desde))) / MS_DIA);
}

export function mesDe(iso) {
  return Number(isoDia(iso).slice(5, 7)) - 1;
}

/** Día del año 1..366. */
export function diaDelAnio(iso) {
  const s = isoDia(iso);
  return diasEntre(`${s.slice(0, 4)}-01-01`, s) + 1;
}

/** Hemisferio sur. */
export function estacionDe(iso) {
  const m = mesDe(iso);
  if (m === 11 || m <= 1) return "verano";
  if (m <= 4) return "otonio";
  if (m <= 7) return "invierno";
  return "primavera";
}

export function rangoDias(desde, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(sumarDias(desde, i));
  return out;
}
