/**
 * Componente raíz de la interfaz: decide qué se ve según la sesión.
 *
 * - Mientras `cargando`, muestra la pantalla de carga: evita el parpadeo del
 *   login antes de saber si la cookie de sesión sigue vigente.
 * - Sin sesión, monta `Login`.
 * - Con sesión, monta el `Layout` con una ruta por módulo y redirige al
 *   primero habilitado cuando falta permiso o la URL no existe.
 *
 * No pide datos: la sesión y los permisos llegan de `useSesion`.
 */
import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './componentes/Layout.tsx';
import { MODULOS } from './dominio/modulos.ts';
import EnConstruccion from './paginas/EnConstruccion.tsx';
import Login from './paginas/Login.tsx';
import Panel from './paginas/Panel.tsx';
import Compras from './paginas/compras/Compras.tsx';
import Devoluciones from './paginas/devoluciones/Devoluciones.tsx';
import Inventario from './paginas/inventario/Inventario.tsx';
import Productos from './paginas/productos/Productos.tsx';
import Reportes from './paginas/reportes/Reportes.tsx';
import Usuarios from './paginas/usuarios/Usuarios.tsx';
import Ventas from './paginas/ventas/Ventas.tsx';
import { useSesion } from './sesion/contexto.tsx';

/**
 * Página de cada módulo, indexada por la misma clave que usa el backend.
 * Si un módulo no tiene entrada acá, la ruta muestra `EnConstruccion`.
 */
const PAGINAS: Record<string, ReactNode> = {
  dashboard: <Panel />,
  productos: <Productos />,
  inventario: <Inventario />,
  ventas: <Ventas />,
  compras: <Compras />,
  devoluciones: <Devoluciones />,
  reportes: <Reportes />,
  usuarios: <Usuarios />,
};

/**
 * Decide entre login y aplicación y arma las rutas de la sesión activa.
 *
 * Recibe la sesión del contexto (no tiene props).
 * Renderiza: pantalla de carga, login o el layout con la ruta pedida.
 *
 * `inicio` es la primera ruta que la persona puede ver; se usa como destino
 * cuando entra a un módulo sin permiso, para no dejarla en una pantalla vacía.
 */
export default function App() {
  const { sesion, cargando, puede } = useSesion();

  if (cargando) {
    return (
      <div className="cargando">
        <span className="cargando__logo">L</span>
        <p>Cargando Linda Cosméticos…</p>
      </div>
    );
  }

  if (!sesion) {
    return <Login />;
  }

  // Solo los módulos con permiso de consulta cuentan para el menú y el inicio.
  const habilitados = MODULOS.filter((modulo) => sesion.permisos[modulo.clave].ver);
  const inicio = habilitados[0]?.ruta ?? '/panel';

  return (
    <Routes>
      <Route element={<Layout />}>
        {MODULOS.map((modulo) => (
          <Route
            key={modulo.clave}
            path={modulo.ruta}
            element={
              puede(modulo.clave, 'ver') ? (
                (PAGINAS[modulo.clave] ?? <EnConstruccion modulo={modulo} />)
              ) : (
                <Navigate to={inicio} replace />
              )
            }
          />
        ))}
        <Route path="*" element={<Navigate to={inicio} replace />} />
      </Route>
    </Routes>
  );
}
