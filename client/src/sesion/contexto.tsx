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

interface ContextoSesion {
  sesion: UsuarioSesion | null;
  cargando: boolean;
  iniciarSesion: (usuario: string, contrasena: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  puede: (modulo: Modulo, accion: Accion) => boolean;
}

const Contexto = createContext<ContextoSesion | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<UsuarioSesion | null>(null);
  const [cargando, setCargando] = useState(true);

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

  const iniciarSesion = useCallback(async (usuario: string, contrasena: string) => {
    const respuesta = await api.post<{ datos: UsuarioSesion }>('/auth/login', { usuario, contrasena });
    setSesion(respuesta.datos);
  }, []);

  const cerrarSesion = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setSesion(null);
  }, []);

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

export function useSesion(): ContextoSesion {
  const contexto = useContext(Contexto);

  if (!contexto) {
    throw new Error('useSesion debe usarse dentro de SesionProvider');
  }

  return contexto;
}
