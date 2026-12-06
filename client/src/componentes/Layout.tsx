/**
 * Estructura visual de la aplicación: barra lateral con los módulos
 * permitidos, cabecera con usuario/rol y el contenido de la ruta hija.
 *
 * Es solo presentación: no pide datos ni decide permisos más allá de filtrar
 * el menú. Las rutas y el control de acceso están en `App`.
 */
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { MODULOS } from '../dominio/modulos.ts';
import { useSesion } from '../sesion/contexto.tsx';
import { Icono } from './Icono.tsx';

/**
 * Iniciales del nombre para el avatar de la cabecera.
 *
 * Recibe: el nombre completo.
 * Devuelve: hasta dos iniciales en mayúscula (`Linda Pérez` → `LP`); si el
 * nombre viene vacío, devuelve una cadena vacía.
 */
function iniciales(nombre: string): string {
  return nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Marco de las pantallas con sesión.
 *
 * Recibe los datos de `useSesion` (no tiene props).
 * Renderiza: barra lateral, cabecera y el `Outlet` con la página activa.
 *
 * El menú se filtra por permiso de consulta y el título de la cabecera se
 * busca por prefijo de ruta, para que las subrutas (`/productos/...`) sigan
 * mostrando el módulo al que pertenecen.
 */
export default function Layout() {
  const { sesion, cerrarSesion } = useSesion();
  const ubicacion = useLocation();

  // Solo los módulos visibles para el rol; `puede` no se usa acá para poder
  // filtrar una sola vez y reutilizar la lista en el título.
  const modulos = MODULOS.filter((modulo) => sesion?.permisos?.[modulo.clave]?.ver);
  const actual = modulos.find((modulo) => ubicacion.pathname.startsWith(modulo.ruta));

  return (
    <div className="disposicion">
      <aside className="lateral">
        <div className="lateral__marca">
          <span className="lateral__logo">L</span>
          <div>
            <strong>Linda Cosméticos</strong>
            <span>Gestión de inventario</span>
          </div>
        </div>

        <nav className="lateral__nav">
          {modulos.map((modulo) => (
            <NavLink
              key={modulo.clave}
              to={modulo.ruta}
              className={({ isActive }) => `lateral__enlace${isActive ? ' lateral__enlace--activo' : ''}`}
            >
              <Icono nombre={modulo.icono} />
              {modulo.nombre}
            </NavLink>
          ))}
        </nav>

        <div className="lateral__pie">
          <span>Taller de Ingeniería II</span>
          <span>Versión 1.0</span>
        </div>
      </aside>

      <div className="cuerpo">
        <header className="cabecera">
          <div>
            <p className="cabecera__seccion">Módulo</p>
            <h1>{actual?.nombre ?? 'Panel'}</h1>
          </div>

          <div className="cabecera__sesion">
            <span className="avatar">{iniciales(sesion?.nombre ?? '')}</span>
            <div className="cabecera__datos">
              <strong>{sesion?.nombre}</strong>
              <span>{sesion?.rol.nombre}</span>
            </div>
            <button type="button" className="boton boton--fantasma" onClick={() => void cerrarSesion()}>
              <Icono nombre="salir" tamano={18} />
              Salir
            </button>
          </div>
        </header>

        <main className="principal">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
