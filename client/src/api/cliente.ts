/**
 * Cliente HTTP de la interfaz: centraliza `fetch`, el envío de la cookie de
 * sesión y el formato de error que devuelve la API.
 *
 * Todas las páginas pasan por aquí; ninguna llama a `fetch` directamente. Así
 * el manejo de errores y el prefijo `/api` se cambian en un solo lugar.
 */
export class ErrorApi extends Error {
  /** Código HTTP de la respuesta. */
  estado: number;
  /** Código de error del backend (`STOCK_INSUFICIENTE`, `SIN_PERMISO`, etc.). */
  codigo: string;

  /**
   * Recibe: el status HTTP, el código del backend y el mensaje ya listo para
   * mostrar. El `message` de `Error` queda con el mismo texto, así las páginas
   * pueden usar `problema.message` sin distinguir el tipo.
   */
  constructor(estado: number, codigo: string, mensaje: string) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
  }
}

/** Forma del cuerpo de error que devuelve el backend. */
interface RespuestaError {
  error?: { codigo?: string; mensaje?: string };
}

/**
 * Hace una petición a la API y devuelve el cuerpo ya parseado.
 *
 * Recibe: `ruta` relativa a `/api` (por ejemplo `/ventas/12`) y las opciones
 * de `fetch` (método y cuerpo).
 * Devuelve: el JSON tipado con `T`. Un 204 devuelve `undefined`.
 * Lanza: `ErrorApi` con el status y el código del backend si la respuesta no
 * es 2xx; si el cuerpo no es JSON, usa un mensaje genérico.
 *
 * `credentials: 'include'` es lo que envía la cookie `lc_token` en cada
 * petición; sin eso la API respondería 401 en todas las rutas protegidas.
 */
async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${ruta}`, {
    credentials: 'include',
    ...opciones,
    headers: {
      'Content-Type': 'application/json',
      ...(opciones.headers ?? {}),
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const texto = await res.text();
  let cuerpo: unknown = null;

  try {
    cuerpo = texto ? JSON.parse(texto) : null;
  } catch {
    cuerpo = null;
  }

  if (!res.ok) {
    const error = (cuerpo as RespuestaError | null)?.error;
    throw new ErrorApi(
      res.status,
      error?.codigo ?? 'ERROR_DESCONOCIDO',
      error?.mensaje ?? 'No se pudo completar la operación'
    );
  }

  return cuerpo as T;
}

/**
 * Atajos tipados para los cuatro verbos que usa la interfaz.
 *
 * Recibe: la ruta relativa a `/api` y, en los verbos con cuerpo, el objeto a
 * serializar (si es `undefined` no se envía cuerpo).
 * Devuelve: la promesa del cuerpo tipado con `T`.
 */
export const api = {
  get: <T>(ruta: string) => pedir<T>(ruta),
  post: <T>(ruta: string, cuerpo?: unknown) =>
    pedir<T>(ruta, { method: 'POST', body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }),
  put: <T>(ruta: string, cuerpo?: unknown) =>
    pedir<T>(ruta, { method: 'PUT', body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }),
  patch: <T>(ruta: string, cuerpo?: unknown) =>
    pedir<T>(ruta, { method: 'PATCH', body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }),
};
