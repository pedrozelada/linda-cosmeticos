/**
 * Módulo Reportes: cinco pestañas (ventas por día, ranking, compras,
 * inventario y parámetros). Cada pestaña consulta su endpoint al activarse.
 *
 * El rango de fechas es compartido por las tres pestañas que lo usan; la de
 * inventario es una foto del momento y la de parámetros no lleva fechas.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type {
  CompraReporte,
  Parametro,
  ProductoMasVendido,
  ResumenCompras,
  ResumenInventario,
  VentasDelDia,
} from '../../api/tipos.ts';
import { Aviso, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { bs, fechaCorta, isoHaceDias, numero } from '../../utils/formato.ts';

/** Claves de las cinco pestañas del módulo. */
type Pestana = 'ventas' | 'productos' | 'compras' | 'inventario' | 'parametros';

/** Nombre visible de cada pestaña. */
const PESTANAS: Array<{ clave: Pestana; nombre: string }> = [
  { clave: 'ventas', nombre: 'Ventas por día' },
  { clave: 'productos', nombre: 'Productos más vendidos' },
  { clave: 'compras', nombre: 'Compras' },
  { clave: 'inventario', nombre: 'Inventario valorizado' },
  { clave: 'parametros', nombre: 'Parámetros' },
];

/** Conteos por estado que se muestran en los KPIs de compras. */
const ESTADOS_COMPRA: Array<{ clave: keyof ResumenCompras; nombre: string }> = [
  { clave: 'pendientes', nombre: 'Pendientes' },
  { clave: 'aprobadas', nombre: 'Aprobadas' },
  { clave: 'registradas', nombre: 'Recibidas' },
  { clave: 'anuladas', nombre: 'Anuladas' },
];

/**
 * Fecha de hoy en formato `AAAA-MM-DD`, que es el que acepta la API.
 * Usa UTC (`toISOString`), igual que `isoHaceDias`, para que ambos extremos
 * del rango se calculen con el mismo criterio.
 */
const hoy = () => new Date().toISOString().slice(0, 10);

/**
 * Pantalla de reportes y parámetros.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: pestañas, filtros de fecha, el reporte activo y la edición de
 * parámetros cuando hay permiso.
 */
export default function Reportes() {
  const { puede } = useSesion();
  const [pestana, setPestana] = useState<Pestana>('ventas');
  const [desde, setDesde] = useState(isoHaceDias(30));
  const [hasta, setHasta] = useState(hoy());
  const [limite, setLimite] = useState('10');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [ventas, setVentas] = useState<VentasDelDia[]>([]);
  const [masVendidos, setMasVendidos] = useState<ProductoMasVendido[]>([]);
  const [compras, setCompras] = useState<{ resumen: ResumenCompras; datos: CompraReporte[] } | null>(null);
  const [inventario, setInventario] = useState<ResumenInventario | null>(null);
  const [parametros, setParametros] = useState<Parametro[]>([]);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Pide el reporte de la pestaña activa; se rehace al cambiar rango o límite.
  // Las respuestas tienen formas distintas por pestaña, por eso cada `set`
  // hace su propio cast después de comprobar cuál se pidió.
  // La bandera `activo` descarta respuestas viejas al cambiar de pestaña.
  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError(null);

    const rango = `desde=${desde}&hasta=${hasta}`;
    const peticion =
      pestana === 'ventas'
        ? api.get<{ datos: VentasDelDia[] }>(`/reportes/ventas-por-dia?${rango}`)
        : pestana === 'productos'
          ? api.get<{ datos: ProductoMasVendido[] }>(`/reportes/productos-mas-vendidos?${rango}&limite=${limite}`)
          : pestana === 'compras'
            ? api.get<{ resumen: ResumenCompras; datos: CompraReporte[] }>(`/reportes/compras?${rango}`)
            : pestana === 'inventario'
              ? api.get<ResumenInventario>('/reportes/inventario')
              : api.get<{ datos: Parametro[] }>('/parametros');

    peticion
      .then((respuesta) => {
        if (!activo) return;

        if (pestana === 'ventas') setVentas((respuesta as { datos: VentasDelDia[] }).datos);
        if (pestana === 'productos') setMasVendidos((respuesta as { datos: ProductoMasVendido[] }).datos);
        if (pestana === 'compras') setCompras(respuesta as { resumen: ResumenCompras; datos: CompraReporte[] });
        if (pestana === 'inventario') setInventario(respuesta as ResumenInventario);
        if (pestana === 'parametros') setParametros((respuesta as { datos: Parametro[] }).datos);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudo generar el reporte');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [pestana, desde, hasta, limite]);

  /**
   * Guarda un parámetro del sistema.
   *
   * Envía el valor como texto; el servidor valida que los numéricos sean
   * enteros. La respuesta trae el valor normalizado y se usa para actualizar
   * la fila sin recargar toda la lista.
   */
  async function guardarParametro(parametro: Parametro, valor: string) {
    setGuardando(parametro.clave);
    setError(null);

    try {
      const respuesta = await api.put<{ datos: Parametro }>(`/parametros/${parametro.clave}`, { valor });
      setParametros((previos) =>
        previos.map((item) => (item.clave === parametro.clave ? respuesta.datos : item))
      );
      setAviso(`Parámetro ${parametro.clave} actualizado a ${respuesta.datos.valor}`);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo guardar el parámetro');
    } finally {
      setGuardando(null);
    }
  }

  /** Totales del período para los KPIs; se calculan en el cliente sobre el día a día. */
  const totalVentas = ventas.reduce((suma, dia) => suma + dia.total, 0);
  const cantidadVentas = ventas.reduce((suma, dia) => suma + dia.cantidad_ventas, 0);
  /** Altura de referencia de las barras; el `1` evita dividir por cero. */
  const maximo = Math.max(...ventas.map((dia) => dia.total), 1);

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <div className="pestanas" role="tablist">
        {PESTANAS.map((item) => (
          <button
            key={item.clave}
            type="button"
            role="tab"
            aria-selected={pestana === item.clave}
            className={`pestana${pestana === item.clave ? ' pestana--activa' : ''}`}
            onClick={() => {
              setPestana(item.clave);
              setAviso(null);
            }}
          >
            {item.nombre}
          </button>
        ))}
      </div>

      {(pestana === 'ventas' || pestana === 'productos' || pestana === 'compras') && (
        <article className="tarjeta">
          <div className="filtros">
            <label className="campo campo--enlinea">
              <span>Desde</span>
              <input type="date" value={desde} max={hasta} onChange={(evento) => setDesde(evento.target.value)} />
            </label>
            <label className="campo campo--enlinea">
              <span>Hasta</span>
              <input type="date" value={hasta} min={desde} onChange={(evento) => setHasta(evento.target.value)} />
            </label>
            {pestana === 'productos' && (
              <label className="campo campo--enlinea">
                <span>Mostrar</span>
                <select value={limite} onChange={(evento) => setLimite(evento.target.value)}>
                  <option value="5">Top 5</option>
                  <option value="10">Top 10</option>
                  <option value="20">Top 20</option>
                </select>
              </label>
            )}
          </div>
        </article>
      )}

      {pestana === 'ventas' && (
        <>
          <section className="rejilla rejilla--tres">
            <article className="tarjeta kpi">
              <p className="kpi__etiqueta">Total vendido</p>
              <p className="kpi__valor">{cargando ? '—' : bs(totalVentas)}</p>
              <p className="kpi__detalle">Del {fechaCorta(desde)} al {fechaCorta(hasta)}</p>
            </article>
            <article className="tarjeta kpi">
              <p className="kpi__etiqueta">Ventas registradas</p>
              <p className="kpi__valor">{cargando ? '—' : numero(cantidadVentas)}</p>
              <p className="kpi__detalle">En {ventas.length} día(s) con movimiento</p>
            </article>
            <article className="tarjeta kpi">
              <p className="kpi__etiqueta">Ticket promedio</p>
              <p className="kpi__valor">
                {cargando || cantidadVentas === 0 ? '—' : bs(totalVentas / cantidadVentas)}
              </p>
              <p className="kpi__detalle">Promedio por venta</p>
            </article>
          </section>

          <article className="tarjeta">
            <div className="tarjeta__cabecera">
              <h3>Evolución diaria</h3>
            </div>

            {cargando ? (
              <SinResultados>Generando reporte…</SinResultados>
            ) : ventas.length === 0 ? (
              <SinResultados>No hubo ventas en el período.</SinResultados>
            ) : (
              <>
                <div className="grafico">
                  {ventas
                    .slice(0, 14)
                    .reverse()
                    .map((dia) => (
                      <div className="grafico__columna" key={dia.dia}>
                        <span className="grafico__valor">{bs(dia.total)}</span>
                        <div className="grafico__barra" style={{ height: `${(dia.total / maximo) * 100}%` }} />
                        <span className="grafico__dia">{fechaCorta(dia.dia)}</span>
                      </div>
                    ))}
                </div>

                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Día</th>
                      <th>Ventas</th>
                      <th>Total</th>
                      <th>Ticket promedio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ventas.map((dia) => (
                      <tr key={dia.dia}>
                        <td>{fechaCorta(dia.dia)}</td>
                        <td>{dia.cantidad_ventas}</td>
                        <td>
                          <strong>{bs(dia.total)}</strong>
                        </td>
                        <td>{bs(dia.ticket_promedio)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </article>
        </>
      )}

      {pestana === 'productos' && (
        <article className="tarjeta">
          <div className="tarjeta__cabecera">
            <h3>Ranking de productos</h3>
            <span className="texto-suave">Por unidades vendidas en el período</span>
          </div>

          {cargando ? (
            <SinResultados>Generando reporte…</SinResultados>
          ) : masVendidos.length === 0 ? (
            <SinResultados>No hay ventas para el período seleccionado.</SinResultados>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>Unidades</th>
                  <th>Monto</th>
                </tr>
              </thead>
              <tbody>
                {masVendidos.map((producto, indice) => (
                  <tr key={producto.producto_id}>
                    <td className="tabla__codigo">{indice + 1}</td>
                    <td>
                      <strong>{producto.nombre}</strong>
                      <span className="tabla__secundario">
                        {producto.codigo} · {producto.marca}
                      </span>
                    </td>
                    <td>{producto.categoria}</td>
                    <td>{producto.cantidad_vendida}</td>
                    <td>
                      <strong>{bs(producto.monto_total)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
      )}

      {pestana === 'compras' && (
        <>
          {compras && (
            <section className="rejilla rejilla--tres">
              <article className="tarjeta kpi">
                <p className="kpi__etiqueta">Compras del período</p>
                <p className="kpi__valor">{numero(compras.resumen.cantidad)}</p>
                <p className="kpi__detalle">{bs(compras.resumen.total)} solicitados</p>
              </article>
              {ESTADOS_COMPRA.map((estado) => (
                <article className="tarjeta kpi" key={estado.clave}>
                  <p className="kpi__etiqueta">{estado.nombre}</p>
                  <p className="kpi__valor">{numero(compras.resumen[estado.clave])}</p>
                  <p className="kpi__detalle">Solicitudes</p>
                </article>
              ))}
            </section>
          )}

          <article className="tarjeta">
            <div className="tarjeta__cabecera">
              <h3>Detalle de compras</h3>
            </div>

            {cargando ? (
              <SinResultados>Generando reporte…</SinResultados>
            ) : !compras || compras.datos.length === 0 ? (
              <SinResultados>No hay compras en el período.</SinResultados>
            ) : (
              <table className="tabla">
                <thead>
                  <tr>
                    <th>N.º</th>
                    <th>Proveedor</th>
                    <th>Fecha</th>
                    <th>Ítems</th>
                    <th>Total</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {compras.datos.map((compra) => (
                    <tr key={compra.id}>
                      <td className="tabla__codigo">{compra.numero}</td>
                      <td>{compra.proveedor}</td>
                      <td className="tabla__fecha">{fechaCorta(compra.fecha)}</td>
                      <td>{compra.items}</td>
                      <td>
                        <strong>{bs(compra.total)}</strong>
                      </td>
                      <td className="tabla__fecha">{compra.estado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </article>
        </>
      )}

      {pestana === 'inventario' && (
        <>
          {inventario && (
            <section className="rejilla rejilla--kpi">
              <article className="tarjeta kpi">
                <p className="kpi__etiqueta">Productos activos</p>
                <p className="kpi__valor">{numero(inventario.resumen.productos)}</p>
                <p className="kpi__detalle">{numero(inventario.resumen.unidades)} unidades</p>
              </article>
              <article className="tarjeta kpi">
                <p className="kpi__etiqueta">Valor a costo</p>
                <p className="kpi__valor">{bs(inventario.resumen.valor_costo)}</p>
                <p className="kpi__detalle">Inversión en existencias</p>
              </article>
              <article className="tarjeta kpi">
                <p className="kpi__etiqueta">Valor a venta</p>
                <p className="kpi__valor">{bs(inventario.resumen.valor_venta)}</p>
                <p className="kpi__detalle">Margen {bs(inventario.resumen.valor_venta - inventario.resumen.valor_costo)}</p>
              </article>
              <article className="tarjeta kpi kpi--alerta">
                <p className="kpi__etiqueta">Alertas</p>
                <p className="kpi__valor">{numero(inventario.resumen.bajo_stock)}</p>
                <p className="kpi__detalle">{inventario.resumen.por_vencer} por vencer</p>
              </article>
            </section>
          )}

          <article className="tarjeta">
            <div className="tarjeta__cabecera">
              <h3>Distribución por categoría</h3>
            </div>

            {cargando ? (
              <SinResultados>Generando reporte…</SinResultados>
            ) : !inventario ? (
              <SinResultados>No se pudo generar el reporte.</SinResultados>
            ) : (
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th>Productos</th>
                    <th>Unidades</th>
                    <th>Valor a venta</th>
                  </tr>
                </thead>
                <tbody>
                  {inventario.porCategoria.map((categoria) => (
                    <tr key={categoria.categoria}>
                      <td>
                        <strong>{categoria.categoria}</strong>
                      </td>
                      <td>{categoria.productos}</td>
                      <td>{numero(categoria.unidades)}</td>
                      <td>
                        <strong>{bs(categoria.valor_venta)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </article>
        </>
      )}

      {pestana === 'parametros' && (
        <article className="tarjeta">
          <div className="tarjeta__cabecera">
            <h3>Parámetros del sistema</h3>
            <span className="texto-suave">Se aplican a las alertas y a los plazos</span>
          </div>

          {cargando ? (
            <SinResultados>Cargando parámetros…</SinResultados>
          ) : (
            <div className="pila">
              {parametros.map((parametro) => (
                <form
                  key={parametro.clave}
                  className="parametro"
                  onSubmit={(evento) => {
                    evento.preventDefault();
                    const formulario = new FormData(evento.currentTarget);
                    void guardarParametro(parametro, String(formulario.get('valor') ?? ''));
                  }}
                >
                  <div>
                    <strong>{parametro.clave}</strong>
                    <span className="texto-suave">{parametro.descripcion ?? 'Sin descripción'}</span>
                  </div>
                  <input
                    name="valor"
                    defaultValue={parametro.valor}
                    key={`${parametro.clave}-${parametro.valor}`}
                    maxLength={60}
                    disabled={!puede('reportes', 'editar')}
                  />
                  {puede('reportes', 'editar') && (
                    <button type="submit" className="boton boton--chico" disabled={guardando === parametro.clave}>
                      {guardando === parametro.clave ? 'Guardando…' : 'Guardar'}
                    </button>
                  )}
                </form>
              ))}
            </div>
          )}
        </article>
      )}
    </div>
  );
}
