/**
 * Contexto de sesión: carga la sesión al abrir la app y expone login, logout y
 * la comprobación de permisos `puede(modulo, accion)`.
 *
 * Es la única fuente de la identidad en el cliente. Las rutas del backend
 * vuelven a validar la cookie en cada petición, así que este contexto sirve
 * para mostrar u ocultar opciones, no como control de seguridad.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../api/cliente.ts';
import type { Accion, Modulo, UsuarioSesion } from '../api/tipos.ts';

/**
 * Valores que comparten todas las pantallas sobre la sesión activa.
 *
 * - `sesion`: usuario, rol y matriz de permisos, o `null` si no hay sesión.
 * - `cargando`: la consulta inicial a `/auth/me` todavía está en curso.
 * - `iniciarSesion` / `cerrarSesion`: llaman a la API y actualizan el estado.
 * - `puede`: responde si hay permiso para una acción en un módulo.
 */
interface ContextoSesion {
  sesion: UsuarioSesion | null;
  cargando: boolean;
  iniciarSesion: (usuario: string, contrasena: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  puede: (modulo: Modulo, accion: Accion) => boolean;
}

/** Contexto interno; vale `null` fuera del proveedor. */
const Contexto = createContext<ContextoSesion | null>(null);

/**
 * Proveedor de sesión para toda la aplicación.
 *
 * Recibe: `children`, el árbol que podrá usar `useSesion`.
 * Renderiza: el contexto con el estado de sesión y las acciones.
 *
 * Al montar consulta `/auth/me`; un 401 se traduce a "sin sesión" y no a un
 * error visible, porque es el estado normal de alguien que todavía no entró.
 */
export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<UsuarioSesion | null>(null);
  const [cargando, setCargando] = useState(true);

  // `activo` evita actualizar estado si el componente se desmontó (o si
  // StrictMode ejecutó el efecto dos veces en desarrollo).
  useEffect(() => {
    let activo = true;

    api
      .get<{ datos: UsuarioSesion }>('/auth/me')
      .then((respuesta) => {
        if (activo) setSesion(respuesta.datos);
      })
      .catch(() => {
        if (activo) setSesion(null);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  /**
   * Envía las credenciales y guarda la sesión que devuelve la API.
   *
   * Recibe: el usuario y la contraseña tal como se escribieron.
   * Los errores (401/403) se propagan a propósito para que `Login` muestre el
   * mensaje del backend bajo el formulario.
   */
  const iniciarSesion = useCallback(async (usuario: string, contrasena: string) => {
    const respuesta = await api.post<{ datos: UsuarioSesion }>('/auth/login', { usuario, contrasena });
    setSesion(respuesta.datos);
  }, []);

  /**
   * Borra la cookie en el servidor y limpia la sesión en memoria.
   *
   * El error de red se ignora: aunque la API no responda, la interfaz debe
   * quedar sin sesión en este navegador.
   */
  const cerrarSesion = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setSesion(null);
  }, []);

  /**
   * Comprueba un permiso de la matriz del rol.
   *
   * Recibe: el módulo y la acción.
   * Devuelve: `true` solo si hay sesión y el permiso está concedido; sin sesión
   * o con un módulo desconocido responde `false`, que es el valor seguro para
   * decidir si se muestra un botón.
   */
  const puede = useCallback(
    (modulo: Modulo, accion: Accion) => Boolean(sesion?.permisos?.[modulo]?.[accion]),
    [sesion]
  );

  const valor = useMemo(
    () => ({ sesion, cargando, iniciarSesion, cerrarSesion, puede }),
    [sesion, cargando, iniciarSesion, cerrarSesion, puede]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/**
 * Hook de acceso al contexto de sesión.
 *
 * Devuelve: los valores del contexto.
 * Lanza: un error de programación si se usa fuera de `SesionProvider`, para
 * detectar el olvido al montar una pantalla nueva.
 */
export function useSesion(): ContextoSesion {
  const contexto = useContext(Contexto);

  if (!contexto) {
    throw new Error('useSesion debe usarse dentro de SesionProvider');
  }

  return contexto;
}
