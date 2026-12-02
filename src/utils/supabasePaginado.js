// PostgREST corta cada respuesta en 1000 filas por defecto: el historial de
// movimientos se lee en páginas para que el conteo de hacienda no quede truncado.
export const TAMANIO_PAGINA = 1000;

/**
 * @param {(desde: number, hasta: number) => PromiseLike<{ data: any[] | null, error: any }>} consulta
 *   debe aplicar `.range(desde, hasta)` sobre una consulta con orden estable
 */
export async function leerTodo(consulta, maxPaginas = 50) {
  const filas = [];
  for (let i = 0; i < maxPaginas; i++) {
    const desde = i * TAMANIO_PAGINA;
    const { data, error } = await consulta(desde, desde + TAMANIO_PAGINA - 1);
    if (error) return { data: filas.length ? filas : null, error };
    filas.push(...(data ?? []));
    if (!data || data.length < TAMANIO_PAGINA) break;
  }
  return { data: filas, error: null };
}
