import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/cliente.ts';
import type { ProductoBajoStock, ResumenInventario, VentasDelDia } from '../api/tipos.ts';
import { Icono } from '../componentes/Icono.tsx';
import { useSesion } from '../sesion/contexto.tsx';
import { bs, fechaCorta, fechaLarga, isoHaceDias, numero } from '../utils/formato.ts';

interface PorVencer {
  codigo: string;
  nombre: string;
  marca: string;
  stock_actual: number;
  fecha_vencimiento: string;
  dias_restantes: number;
}

interface DatosPanel {
  inventario: ResumenInventario | null;
  porDia: VentasDelDia[];
  bajoStock: ProductoBajoStock[];
  porVencer: PorVencer[];
}

const VACIO: DatosPanel = { inventario: null, porDia: [], bajoStock: [], porVencer: [] };

async function opcional<T>(ruta: string): Promise<T | null> {
  try {
    return await api.get<T>(ruta);
  } catch {
    return null;
  }
}

export default function Panel() {
  const { sesion } = useSesion();
  const [datos, setDatos] = useState<DatosPanel>(VACIO);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;

    Promise.all([
      opcional<ResumenInventario>('/reportes/inventario'),
      opcional<{ datos: VentasDelDia[] }>('/reportes/ventas-por-dia'),
      opcional<{ datos: ProductoBajoStock[] }>('/inventario/bajo-stock'),
      opcional<{ datos: PorVencer[] }>('/inventario/por-vencer'),
    ]).then(([inventario, porDia, bajoStock, porVencer]) => {
      if (!activo) return;

      setDatos({
        inventario,
        porDia: porDia?.datos ?? [],
        bajoStock: (bajoStock?.datos ?? []).slice(0, 6),
        porVencer: (porVencer?.datos ?? []).slice(0, 5),
      });
      setCargando(false);
    });

    return () => {
      activo = false;
    };
  }, []);

  const ventasMes = useMemo(() => {
    const desde = isoHaceDias(30);
    const dias = datos.porDia.filter((dia) => dia.dia >= desde);

    return {
      monto: dias.reduce((suma, dia) => suma + dia.total, 0),
      cantidad: dias.reduce((suma, dia) => suma + dia.cantidad_ventas, 0),
    };
  }, [datos.porDia]);

  const ultimaSemana = useMemo(() => datos.porDia.slice(0, 7).reverse(), [datos.porDia]);
  const maximoSemana = Math.max(...ultimaSemana.map((dia) => dia.total), 1);
  const resumen = datos.inventario?.resumen;

  return (
    <div className="pila">
      <section className="bienvenida">
        <div>
          <p className="texto-suave">{fechaLarga(new Date())}</p>
          <h2>Hola, {sesion?.nombre.split(' ')[0]}</h2>
          <p className="texto-suave">
            Este es el estado de Linda Cosméticos. Revisa las alertas de inventario antes de abrir el
            salón.
          </p>
        </div>
      </section>

      <section className="rejilla rejilla--kpi">
        <article className="tarjeta kpi">
          <div className="kpi__icono"><Icono nombre="dinero" tamano={22} /></div>
          <p className="kpi__etiqueta">Ventas · últimos 30 días</p>
          <p className="kpi__valor">{cargando ? '—' : bs(ventasMes.monto)}</p>
          <p className="kpi__detalle">{numero(ventasMes.cantidad)} ventas registradas</p>
        </article>

        <article className="tarjeta kpi">
          <div className="kpi__icono"><Icono nombre="productos" tamano={22} /></div>
          <p className="kpi__etiqueta">Productos activos</p>
          <p className="kpi__valor">{cargando ? '—' : numero(resumen?.productos ?? 0)}</p>
          <p className="kpi__detalle">{numero(resumen?.unidades ?? 0)} unidades en stock</p>
        </article>

        <article className="tarjeta kpi kpi--alerta">
          <div className="kpi__icono"><Icono nombre="alerta" tamano={22} /></div>
          <p className="kpi__etiqueta">Bajo stock</p>
          <p className="kpi__valor">{cargando ? '—' : numero(resumen?.bajo_stock ?? 0)}</p>
          <p className="kpi__detalle">Productos por reponer</p>
        </article>

        <article className="tarjeta kpi kpi--aviso">
          <div className="kpi__icono"><Icono nombre="reloj" tamano={22} /></div>
          <p className="kpi__etiqueta">Por vencer</p>
          <p className="kpi__valor">{cargando ? '—' : numero(resumen?.por_vencer ?? 0)}</p>
          <p className="kpi__detalle">Dentro del plazo de alerta</p>
        </article>
      </section>

      <section className="rejilla rejilla--dos">
        <article className="tarjeta">
          <div className="tarjeta__cabecera">
            <h3>Ventas de los últimos 7 días</h3>
            <span className="texto-suave">Total {bs(ultimaSemana.reduce((suma, dia) => suma + dia.total, 0))}</span>
          </div>

          {ultimaSemana.length === 0 ? (
            <p className="texto-suave">Todavía no hay ventas para mostrar.</p>
          ) : (
            <div className="grafico">
              {ultimaSemana.map((dia) => (
                <div className="grafico__columna" key={dia.dia}>
                  <span className="grafico__valor">{bs(dia.total)}</span>
                  <div className="grafico__barra" style={{ height: `${(dia.total / maximoSemana) * 100}%` }} />
                  <span className="grafico__dia">{fechaCorta(dia.dia)}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="tarjeta">
          <div className="tarjeta__cabecera">
            <h3>Valorización del inventario</h3>
          </div>

          <dl className="lista-datos">
            <div>
              <dt>A precio de costo</dt>
              <dd>{bs(resumen?.valor_costo ?? 0)}</dd>
            </div>
            <div>
              <dt>A precio de venta</dt>
              <dd>{bs(resumen?.valor_venta ?? 0)}</dd>
            </div>
            <div>
              <dt>Margen estimado</dt>
              <dd>{bs((resumen?.valor_venta ?? 0) - (resumen?.valor_costo ?? 0))}</dd>
            </div>
          </dl>

          {datos.inventario && datos.inventario.porCategoria.length > 0 && (
            <ul className="barras">
              {datos.inventario.porCategoria.slice(0, 4).map((categoria) => (
                <li key={categoria.categoria}>
                  <span>{categoria.categoria}</span>
                  <div className="barras__pista">
                    <div
                      className="barras__relleno"
                      style={{
                        width: `${(categoria.valor_venta / (resumen?.valor_venta || 1)) * 100}%`,
                      }}
                    />
                  </div>
                  <strong>{bs(categoria.valor_venta)}</strong>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <section className="rejilla rejilla--dos">
        <article className="tarjeta">
          <div className="tarjeta__cabecera">
            <h3>Productos por reponer</h3>
            <span className="texto-suave">{datos.bajoStock.length} de los más urgentes</span>
          </div>

          {datos.bajoStock.length === 0 ? (
            <p className="texto-suave">Sin alertas de stock por ahora.</p>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Stock</th>
                  <th>Faltan</th>
                </tr>
              </thead>
              <tbody>
                {datos.bajoStock.map((producto) => (
                  <tr key={producto.producto_id}>
                    <td>
                      <strong>{producto.nombre}</strong>
                      <span className="tabla__secundario">{producto.marca}</span>
                    </td>
                    <td>
                      {producto.stock_actual} / {producto.stock_minimo}
                    </td>
                    <td>
                      <span className="etiqueta etiqueta--alerta">{producto.faltante} u.</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>

        <article className="tarjeta">
          <div className="tarjeta__cabecera">
            <h3>Próximos a vencer</h3>
            <span className="texto-suave">Según el plazo configurado</span>
          </div>

          {datos.porVencer.length === 0 ? (
            <p className="texto-suave">No hay productos próximos a vencer.</p>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Vence</th>
                  <th>Días</th>
                </tr>
              </thead>
              <tbody>
                {datos.porVencer.map((producto) => (
                  <tr key={producto.codigo}>
                    <td>
                      <strong>{producto.nombre}</strong>
                      <span className="tabla__secundario">{producto.stock_actual} u. en stock</span>
                    </td>
                    <td>{fechaCorta(producto.fecha_vencimiento)}</td>
                    <td>
                      <span className="etiqueta etiqueta--aviso">{producto.dias_restantes} días</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
      </section>
    </div>
  );
}
