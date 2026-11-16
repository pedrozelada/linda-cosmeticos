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
