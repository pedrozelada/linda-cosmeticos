/**
 * Kardex: historial de movimientos de inventario con filtros por producto,
 * tipo y fechas. Cada fila muestra el saldo resultante.
 *
 * Es la vista de auditoría del stock: toda unidad que entró o salió tiene su
 * fila con tipo, origen, documento y usuario, y no se puede modificar.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { MovimientoKardex, Paginado, Producto } from '../../api/tipos.ts';
import { Aviso, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { fechaHora } from '../../utils/formato.ts';

/** Opciones del filtro por tipo, con el nombre que se muestra en el selector. */
const TIPOS: Array<{ valor: string; nombre: string }> = [
  { valor: '', nombre: 'Todos los movimientos' },
  { valor: 'entrada', nombre: 'Entradas' },
  { valor: 'salida', nombre: 'Salidas' },
  { valor: 'devolucion_entrada', nombre: 'Devoluciones (ingreso)' },
  { valor: 'devolucion_salida', nombre: 'Cambios (salida)' },
  { valor: 'ajuste', nombre: 'Ajustes' },
];

/** Color de la etiqueta: verde para lo que suma stock, rojo para lo que resta. */
const ESTILO: Record<string, string> = {
  entrada: 'etiqueta--exito',
  devolucion_entrada: 'etiqueta--exito',
  salida: 'etiqueta--alerta',
  devolucion_salida: 'etiqueta--alerta',
  ajuste: 'etiqueta--neutra',
};

/** Nombre legible de cada tipo de movimiento. */
const NOMBRE_TIPO: Record<string, string> = {
  entrada: 'Entrada',
  salida: 'Salida',
  ajuste: 'Ajuste',
  devolucion_entrada: 'Devolución',
  devolucion_salida: 'Cambio',
};

/** Nombre legible del documento que originó el movimiento (`origen` en la API). */
const NOMBRE_ORIGEN: Record<string, string> = {
  compra: 'Compra',
  venta: 'Venta',
  devolucion: 'Devolución',
  ajuste: 'Ajuste',
  inicial: 'Stock inicial',
  ingreso: 'Ingreso',
};

/**
 * Pestaña de kardex.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: filtros y la tabla de movimientos con su paginador.
 */
export default function Kardex() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [producto, setProducto] = useState('');
  const [tipo, setTipo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<MovimientoKardex> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Productos activos para el selector. El kardex también tiene movimientos de
  // productos ya dados de baja, pero el filtro solo ofrece los vigentes.
  useEffect(() => {
    api
      .get<Paginado<Producto>>('/productos?limite=100&activo=true')
      .then((respuesta) => setProductos(respuesta.datos))
      .catch(() => undefined);
  }, []);

  // Kardex paginado: se rehace cuando cambia algún filtro o la página; la
  // bandera `activo` descarta respuestas viejas.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (producto) parametros.set('producto_id', producto);
    if (tipo) parametros.set('tipo', tipo);
    if (desde) parametros.set('desde', desde);
    if (hasta) parametros.set('hasta', hasta);
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '15');

    api
      .get<Paginado<MovimientoKardex>>(`/inventario/movimientos?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cargar el kardex');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [producto, tipo, desde, hasta, pagina]);

  /**
   * Vuelve a la primera página y devuelve el valor elegido.
   *
   * Se usa en línea en los `onChange`: cualquier filtro nuevo invalida la
   * página en la que estaba la persona.
   */
  function cambiar(valor: string) {
    setPagina(1);
    return valor;
  }

  return (
    <div className="pila">
      {error && <Aviso tipo="error">{error}</Aviso>}

      <article className="tarjeta">
        <div className="barra-herramientas">
          <div className="filtros">
            <select value={producto} onChange={(evento) => setProducto(cambiar(evento.target.value))} aria-label="Producto">
              <option value="">Todos los productos</option>
              {productos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.codigo} · {item.nombre}
                </option>
              ))}
            </select>
            <select value={tipo} onChange={(evento) => setTipo(cambiar(evento.target.value))} aria-label="Tipo">
              {TIPOS.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.nombre}
                </option>
              ))}
            </select>
            <input type="date" value={desde} onChange={(evento) => setDesde(cambiar(evento.target.value))} aria-label="Desde" />
            <input type="date" value={hasta} onChange={(evento) => setHasta(cambiar(evento.target.value))} aria-label="Hasta" />
          </div>
        </div>

        {cargando && !datos ? (
          <SinResultados>Cargando movimientos…</SinResultados>
        ) : !datos || datos.datos.length === 0 ? (
          <SinResultados>No hay movimientos para los filtros elegidos.</SinResultados>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Producto</th>
                  <th>Tipo</th>
                  <th>Cantidad</th>
                  <th>Saldo</th>
                  <th>Origen</th>
                  <th>Usuario</th>
                </tr>
              </thead>
              <tbody>
                {datos.datos.map((movimiento) => (
                  <tr key={movimiento.id}>
                    <td className="tabla__fecha">{fechaHora(movimiento.fecha)}</td>
                    <td>
                      <strong>{movimiento.producto}</strong>
                      <span className="tabla__secundario">{movimiento.codigo}</span>
                    </td>
                    <td>
                      <span className={`etiqueta ${ESTILO[movimiento.tipo] ?? 'etiqueta--neutra'}`}>
                        {NOMBRE_TIPO[movimiento.tipo] ?? movimiento.tipo}
                      </span>
                    </td>
                    <td>
                      {movimiento.tipo === 'salida' || movimiento.tipo === 'devolucion_salida' ? '−' : '+'}
                      {movimiento.cantidad}
                    </td>
                    <td>{movimiento.saldo ?? '—'}</td>
                    <td>
                      {NOMBRE_ORIGEN[movimiento.origen] ?? movimiento.origen}
                      {movimiento.observacion && (
                        <span className="tabla__secundario">{movimiento.observacion}</span>
                      )}
                    </td>
                    <td>{movimiento.usuario}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {datos && (
          <Paginacion
            pagina={datos.meta.pagina}
            totalPaginas={datos.meta.totalPaginas}
            total={datos.meta.total}
            alCambiar={setPagina}
          />
        )}
      </article>
    </div>
  );
}
