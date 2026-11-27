// Backend SIMULADO para desarrollo (?demo): imita la parte de supabase-js que usa
// Rotia, en memoria y con datos SINTÉTICOS. Nunca se conecta a la base real.
// El clima sí es real (Open-Meteo); el NDVI es inventado y determinístico.

const USER = { id: "demo-user", email: "demo@rotia.local" };

function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isoDiasAtras(n, hora = 10) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
}

function rect(lat, lng, dLat, dLng) {
  return [[lat, lng], [lat + dLat, lng], [lat + dLat, lng + dLng], [lat, lng + dLng]];
}

function semilla() {
  const campo = { id: "campo-demo", user_id: USER.id, name: "La Esperanza (demo)", lat: -37.3215, lng: -59.128, zoom: 15, created_at: isoDiasAtras(400), descanso_bases_dias: null };
  const LAT = -37.325;
  const LNG = -59.135;
  const def = [
    ["Lote 1", "festuca", 0, 0], ["Lote 2", "festuca", 0, 1], ["Lote 3", "raigras", 0, 2],
    ["Lote 4", "alfalfa", 1, 0], ["Lote 5", "pastura_mixta", 1, 1], ["El Bajo", "campo_natural", 1, 2],
  ];
  const potreros = def.map(([name, tipo, f, c], i) => ({
    id: `pot-${i + 1}`,
    user_id: USER.id,
    campo_id: campo.id,
    name,
    tipo_pasto: tipo,
    aguada_id: i % 3 === 1 ? "ag-1" : null,
    positions: rect(LAT + f * 0.0037, LNG + c * 0.0047, 0.0035, 0.0045),
    created_at: isoDiasAtras(300 - i),
  }));
  const aguadas = [{ id: "ag-1", campo_id: campo.id, user_id: USER.id, lat: LAT + 0.0036, lng: LNG + 0.007, label: "Molino", created_at: isoDiasAtras(300) }];

  const ev = [];
  const mov = (pot, dias, direccion, cantidad, categoria, extra = {}) =>
    ev.push({
      id: uid(), user_id: USER.id, potrero_id: pot, tipo: "movimiento", fecha: isoDiasAtras(dias),
      categoria, descripcion: `${direccion === "entrada" ? "Entrada" : "Salida"} ${cantidad} ${categoria}`,
      datos: { direccion, cantidad, categoria, ...extra },
    });
  const transferir = (de, a, dias, cantidad, categoria) => {
    const t = uid();
    mov(de, dias, "salida", cantidad, categoria, { destino: { tipo: "lote", potreroId: a }, transferenciaId: t });
    mov(a, dias, "entrada", cantidad, categoria, { transferenciaId: t, origen: { tipo: "lote", potreroId: de } });
  };
  // Rodeo de cría: rota por los lotes 1→2→5→4.
  mov("pot-1", 70, "entrada", 90, "vaca_cria");
  transferir("pot-1", "pot-2", 58, 90, "vaca_cria");
  transferir("pot-2", "pot-5", 45, 90, "vaca_cria");
  transferir("pot-5", "pot-4", 30, 90, "vaca_cria");
  transferir("pot-4", "pot-1", 4, 90, "vaca_cria");
  // Recría: vaquillonas en el raigrás.
  mov("pot-3", 40, "entrada", 60, "vaquillona");
  transferir("pot-3", "pot-6", 25, 60, "vaquillona");
  transferir("pot-6", "pot-3", 6, 60, "vaquillona");
  // Lluvias y una medición.
  for (const [d, mm] of [[3, 18], [12, 32], [26, 9]]) {
    ev.push({ id: uid(), user_id: USER.id, potrero_id: "pot-1", tipo: "lluvia", fecha: isoDiasAtras(d), datos: { mm }, descripcion: `Lluvia ${mm} mm` });
  }
  ev.push({
    id: uid(), user_id: USER.id, potrero_id: "pot-2", tipo: "medicion", fecha: isoDiasAtras(2),
    datos: { metodo: "regla", alturaCm: 13 }, descripcion: "Pasto medido: 13 cm (regla)",
  });

  return { campos: [campo], potreros, aguadas, eventos: ev, parcelas: [], ndvi_historial: [], clima_historial: [] };
}

// NDVI sintético: depende del potrero y de los días desde la última salida de hacienda.
function ndviSintetico(db, positions) {
  const pot = db.potreros.find((p) => JSON.stringify(p.positions) === JSON.stringify(positions));
  const movs = db.eventos
    .filter((e) => e.potrero_id === pot?.id && e.tipo === "movimiento")
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const ultimo = movs[0];
  const diasDesde = ultimo ? (Date.now() - new Date(ultimo.fecha).getTime()) / 86400000 : 60;
  const ocupado = ultimo?.datos?.direccion === "entrada";
  const base = ocupado ? 0.5 : Math.min(0.8, 0.42 + diasDesde * 0.009);
  const hoy = new Date();
  const history = [];
  for (let k = 8; k >= 0; k--) {
    const d = new Date(hoy);
    d.setDate(d.getDate() - 3 - k * 10);
    history.push({ date: d.toISOString().slice(0, 10), mean: Math.max(0.3, base - k * 0.012), n: 140, fraccionValida: 0.95 });
  }
  const last = history[history.length - 1];
  return { ok: true, meanNdvi: last.mean, intervalTo: `${last.date}T00:00:00Z`, nPixeles: 140, fraccionValida: 0.95, history };
}

class Consulta {
  constructor(db, tabla) {
    this.db = db;
    this.tabla = tabla;
    this.filtros = [];
    this.orden = [];
    this.op = "select";
    this.devolver = false;
    this.rango = null;
    this.lim = null;
    this.modo = null;
  }
  select() { if (this.op !== "select") this.devolver = true; return this; }
  eq(c, v) { this.filtros.push((r) => r[c] === v); return this; }
  neq(c, v) { this.filtros.push((r) => r[c] !== v); return this; }
  in(c, arr) { this.filtros.push((r) => arr.includes(r[c])); return this; }
  is(c, v) { this.filtros.push((r) => (v === null ? r[c] == null : r[c] === v)); return this; }
  gte(c, v) { this.filtros.push((r) => r[c] != null && String(r[c]) >= String(v)); return this; }
  lte(c, v) { this.filtros.push((r) => r[c] != null && String(r[c]) <= String(v)); return this; }
  contains(c, obj) { this.filtros.push((r) => Object.entries(obj).every(([k, v]) => r[c]?.[k] === v)); return this; }
  order(c, { ascending = true } = {}) { this.orden.push([c, ascending]); return this; }
  range(a, b) { this.rango = [a, b]; return this; }
  limit(n) { this.lim = n; return this; }
  single() { this.modo = "single"; return this; }
  maybeSingle() { this.modo = "maybe"; return this; }
  insert(filas) { this.op = "insert"; this.carga = Array.isArray(filas) ? filas : [filas]; return this; }
  update(obj) { this.op = "update"; this.carga = obj; return this; }
  delete() { this.op = "delete"; return this; }
  upsert(filas, { onConflict } = {}) { this.op = "upsert"; this.carga = Array.isArray(filas) ? filas : [filas]; this.conflicto = onConflict?.split(",") ?? ["id"]; return this; }

  then(ok, err) { return Promise.resolve().then(() => this.ejecutar()).then(ok, err); }

  ejecutar() {
    if (!this.db[this.tabla]) this.db[this.tabla] = [];
    const t = this.db[this.tabla];
    const coincide = (r) => this.filtros.every((f) => f(r));
    let data = null;
    if (this.op === "insert") {
      const nuevas = this.carga.map((f) => ({ id: uid(), created_at: new Date().toISOString(), ...f }));
      t.push(...nuevas);
      data = this.devolver ? nuevas : null;
    } else if (this.op === "upsert") {
      for (const f of this.carga) {
        const i = t.findIndex((r) => this.conflicto.every((k) => r[k] === f[k]));
        if (i >= 0) t[i] = { ...t[i], ...f };
        else t.push({ id: uid(), ...f });
      }
    } else if (this.op === "update") {
      const m = t.filter(coincide);
      for (const r of m) Object.assign(r, this.carga);
      data = this.devolver ? m : null;
    } else if (this.op === "delete") {
      this.db[this.tabla] = t.filter((r) => !coincide(r));
    } else {
      data = t.filter(coincide).map((r) => ({ ...r }));
      for (const [c, asc] of [...this.orden].reverse()) {
        data.sort((a, b) => (a[c] === b[c] ? 0 : (a[c] < b[c] ? -1 : 1) * (asc ? 1 : -1)));
      }
      if (this.rango) data = data.slice(this.rango[0], this.rango[1] + 1);
      if (this.lim != null) data = data.slice(0, this.lim);
    }
    if (this.modo === "single") {
      const fila = Array.isArray(data) ? data[0] : null;
      return fila ? { data: fila, error: null } : { data: null, error: { message: "Sin filas" } };
    }
    if (this.modo === "maybe") return { data: Array.isArray(data) ? data[0] ?? null : null, error: null };
    return { data, error: null };
  }
}

export function crearSupabaseDemo() {
  const db = semilla();
  let session = { user: USER, access_token: "demo" };
  const oyentes = new Set();
  const avisar = (evento) => oyentes.forEach((cb) => cb(evento, session));
  return {
    esDemo: true,
    from: (tabla) => new Consulta(db, tabla),
    functions: {
      invoke: async (nombre, { body } = {}) => {
        await new Promise((r) => setTimeout(r, 250));
        if (nombre !== "ndvi") return { data: null, error: { message: "Función inexistente en demo" } };
        return { data: ndviSintetico(db, body?.positions), error: null };
      },
    },
    auth: {
      getSession: async () => ({ data: { session } }),
      getUser: async () => ({ data: { user: session?.user ?? null } }),
      onAuthStateChange: (cb) => {
        oyentes.add(cb);
        return { data: { subscription: { unsubscribe: () => oyentes.delete(cb) } } };
      },
      signInWithPassword: async () => { session = { user: USER, access_token: "demo" }; avisar("SIGNED_IN"); return { error: null }; },
      signUp: async () => { session = { user: USER, access_token: "demo" }; avisar("SIGNED_IN"); return { error: null }; },
      signOut: async () => { session = null; avisar("SIGNED_OUT"); return { error: null }; },
    },
  };
}
