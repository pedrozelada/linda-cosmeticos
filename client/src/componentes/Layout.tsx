import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { MODULOS } from '../dominio/modulos.ts';
import { useSesion } from '../sesion/contexto.tsx';
import { Icono } from './Icono.tsx';

function iniciales(nombre: string): string {
  return nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('');
}

export default function Layout() {
  const { sesion, cerrarSesion } = useSesion();
  const ubicacion = useLocation();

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
