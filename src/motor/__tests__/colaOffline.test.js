import { insertarOEncolar, sincronizar, pendientes, esErrorDeRed } from "../../utils/colaOffline";

function supabaseFalso({ caida = false, existentes = [], errorDatos = null } = {}) {
  const tabla = [...existentes];
  const estado = { caida, inserts: 0 };
  const api = {
    estado,
    tabla,
    from: () => ({
      insert: async (filas) => {
        if (estado.caida) return { error: { message: "Failed to fetch" } };
        if (errorDatos) return { error: { message: errorDatos } };
        const arr = Array.isArray(filas) ? filas : [filas];
        estado.inserts += arr.length;
        tabla.push(...arr);
        return { error: null };
      },
      select: () => ({
        contains: (_col, { clientId }) => ({
          limit: async () => {
            if (estado.caida) return { data: null, error: { message: "Failed to fetch" } };
            return { data: tabla.filter((r) => r.datos?.clientId === clientId).map(() => ({ id: 1 })), error: null };
          },
        }),
      }),
    }),
  };
  return api;
}

const fila = (id) => ({ potrero_id: "A", tipo: "movimiento", datos: { clientId: id, direccion: "entrada", cantidad: 5, categoria: "toro" } });

beforeEach(() => localStorage.clear());

test("sin red encola y la sincronización posterior inserta", async () => {
  const sb = supabaseFalso({ caida: true });
  const r = await insertarOEncolar(sb, [fila("x1"), fila("x2")]);
  expect(r).toEqual({ ok: true, encolado: true });
  expect(pendientes()).toHaveLength(2);
  sb.estado.caida = false;
  const s = await sincronizar(sb);
  expect(s).toEqual({ enviados: 2, quedan: 0, conError: 0 });
  expect(sb.tabla).toHaveLength(2);
});

test("no duplica si la fila ya había llegado al servidor", async () => {
  const sb = supabaseFalso({ existentes: [fila("x1")] });
  localStorage.setItem("rotia_cola_eventos_v1", JSON.stringify([{ fila: fila("x1"), intentos: 0 }]));
  const s = await sincronizar(sb);
  expect(s.enviados).toBe(1);
  expect(sb.estado.inserts).toBe(0);
  expect(pendientes()).toHaveLength(0);
});

test("si se corta la red a mitad de camino conserva el resto en orden", async () => {
  const sb = supabaseFalso();
  localStorage.setItem("rotia_cola_eventos_v1", JSON.stringify([fila("a"), fila("b")].map((f) => ({ fila: f, intentos: 0 }))));
  sb.estado.caida = true;
  const s = await sincronizar(sb);
  expect(s.quedan).toBe(2);
  expect(pendientes().map((f) => f.datos.clientId)).toEqual(["a", "b"]);
});

test("un error de permisos no se encola: se informa", async () => {
  const sb = supabaseFalso({ errorDatos: "new row violates row-level security policy" });
  const r = await insertarOEncolar(sb, [fila("z")]);
  expect(r.ok).toBe(false);
  expect(pendientes()).toHaveLength(0);
  expect(esErrorDeRed({ message: "new row violates row-level security policy" })).toBe(false);
});
