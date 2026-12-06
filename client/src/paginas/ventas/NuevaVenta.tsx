/**
 * Punto de venta: arma el carrito, calcula total y cambio solo para mostrar y
 * envía la venta; el servidor valida el stock y emite la factura.
 *
 * Los importes de esta pantalla son una vista previa: el total, el cambio y el
 * número de factura que valen son los que devuelve la API al registrar.
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Cliente, Paginado, Producto, VentaDetalle } from '../../api/tipos.ts';
import { Aviso, SinResultados } from '../../componentes/ui.tsx';
import { bs } from '../../utils/formato.ts';
import DetalleVenta from './DetalleVenta.tsx';

/**
 * Línea del carrito.
 * `precio` se guarda al agregar para que el total no cambie si el catálogo se
 * recarga a mitad de la venta.
 */
interface Linea {
  productoId: number;
  cantidad: number;
  precio: number;
}

/**
 * Formulario de venta completo.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: carrito, datos de cobro y, después de registrar, el comprobante
 * con la opción de verlo o empezar otra venta.
 */
export default function NuevaVenta() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [productoId, setProductoId] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [modalidad, setModalidad] = useState<'mostrador' | 'linea'>('mostrador');
  const [clienteId, setClienteId] = useState('');
  const [nit, setNit] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [pagado, setPagado] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [registrada, setRegistrada] = useState<VentaDetalle | null>(null);
  const [verDetalle, setVerDetalle] = useState(false);

  // Productos activos y clientes para los selectores, en paralelo. Si fallan
  // los clientes se puede vender igual a consumidor final; si falla el
  // catálogo no hay nada que vender, así que ese error sí se muestra.
  useEffect(() => {
    api
      .get<Paginado<Producto>>('/productos?limite=100&activo=true')
      .then((respuesta) => setProductos(respuesta.datos))
      .catch(() => setError('No se pudo cargar el catálogo'));

    api
      .get<Paginado<Cliente>>('/clientes?limite=100&activo=true')
      .then((respuesta) => setClientes(respuesta.datos))
      .catch(() => undefined);
  }, []);

  /**
   * Total del carrito.
   * Redondea a dos decimales solo para mostrar; el servidor vuelve a calcular
   * precios, subtotales y total antes de guardar.
   */
  const total = useMemo(
    () => Math.round(lineas.reduce((suma, linea) => suma + linea.precio * linea.cantidad, 0) * 100) / 100,
    [lineas]
  );

  /**
   * Cobro y cambio estimados, solo para mostrar.
   * Si el campo de pago está vacío se asume pago exacto; el cambio nunca se
   * muestra negativo porque el servidor rechaza un pago insuficiente.
   */
  const montoPagado = pagado === '' ? total : Number(pagado);
  const cambio = Math.max(0, Math.round((montoPagado - total) * 100) / 100);

  /** Producto seleccionado al agregar una línea. */
  const producto = productos.find((item) => item.id === Number(productoId));

  /**
   * Agrega unidades al carrito.
   *
   * Recibe el producto y la cantidad elegidos en los selectores.
   * Valida que la cantidad sea un entero positivo (los `input type=number`
   * aceptan texto intermedio) y, si el producto ya está en el carrito, suma
   * unidades en lugar de duplicar la línea.
   */
  function agregar() {
    if (!producto) return;

    const unidades = Number(cantidad);

    if (!Number.isInteger(unidades) || unidades <= 0) {
      setError('Indicá una cantidad válida');
      return;
    }

    setError(null);
    setLineas((previas) => {
      const existente = previas.find((linea) => linea.productoId === producto.id);

      if (existente) {
        return previas.map((linea) =>
          linea.productoId === producto.id ? { ...linea, cantidad: linea.cantidad + unidades } : linea
        );
      }

      return [...previas, { productoId: producto.id, cantidad: unidades, precio: producto.precioVenta }];
    });
    setProductoId('');
    setCantidad('1');
  }

  /** Elimina la línea del carrito; el total y el cambio se recalculan solos. */
  function quitar(productoIdLinea: number) {
    setLineas((previas) => previas.filter((linea) => linea.productoId !== productoIdLinea));
  }

  /**
   * Registra la venta.
   *
   * Envía modalidad, cliente o datos de factura, monto pagado y las líneas con
   * el precio mostrado. Si el servidor acepta, guarda la venta devuelta y
   * limpia el formulario; un 409 de stock se muestra tal cual, con el
   * disponible que informa la API.
   */
  async function registrar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      const respuesta = await api.post<{ datos: VentaDetalle }>('/ventas', {
        modalidad,
        cliente_id: clienteId ? Number(clienteId) : null,
        nit_cliente: nit.trim() || undefined,
        razon_social: razonSocial.trim() || undefined,
        monto_pagado: montoPagado,
        items: lineas.map((linea) => ({
          producto_id: linea.productoId,
          cantidad: linea.cantidad,
          precio_unitario: linea.precio,
        })),
      });

      setRegistrada(respuesta.datos);
      setLineas([]);
      setPagado('');
      setClienteId('');
      setNit('');
      setRazonSocial('');
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo registrar la venta');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="pila">
      {error && <Aviso tipo="error">{error}</Aviso>}

      {registrada && (
        <article className="tarjeta confirmacion">
          <div>
            <span className="etiqueta etiqueta--exito">Venta registrada</span>
            <h3>
              Venta N.º {registrada.numero} · Factura N.º {registrada.factura_numero}
            </h3>
            <p className="texto-suave">
              Total {bs(registrada.total)} · pagó {bs(registrada.monto_pagado)} · cambio{' '}
              {bs(registrada.cambio)}
            </p>
          </div>
          <div className="acciones-fila">
            <button type="button" className="boton boton--fantasma" onClick={() => setVerDetalle(true)}>
              Ver comprobante
            </button>
            <button type="button" className="boton" onClick={() => setRegistrada(null)}>
              Nueva venta
            </button>
          </div>
        </article>
      )}

      {!registrada && (
        <form className="rejilla rejilla--venta" onSubmit={registrar}>
          <article className="tarjeta">
            <h3>Productos</h3>

            <div className="agregar-linea">
              <label className="campo">
                <span>Producto</span>
                <select value={productoId} onChange={(evento) => setProductoId(evento.target.value)}>
                  <option value="">Selecciona un producto</option>
                  {productos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.codigo} · {item.nombre} — {bs(item.precioVenta)} ({item.inventario.stockActual} u.)
                    </option>
                  ))}
                </select>
              </label>

              <label className="campo">
                <span>Cantidad</span>
                <input
                  type="number"
                  min="1"
                  value={cantidad}
                  onChange={(evento) => setCantidad(evento.target.value)}
                />
              </label>

              <button type="button" className="boton" onClick={agregar} disabled={!producto}>
                Agregar
              </button>
            </div>

            {producto && (
              <p className="texto-suave">
                Disponible: {producto.inventario.stockActual} u. · precio {bs(producto.precioVenta)}
              </p>
            )}

            {lineas.length === 0 ? (
              <SinResultados>El carrito está vacío. Agregá al menos un producto.</SinResultados>
            ) : (
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Cantidad</th>
                    <th>Precio</th>
                    <th>Subtotal</th>
                    <th aria-label="Quitar" />
                  </tr>
                </thead>
                <tbody>
                  {lineas.map((linea) => {
                    const item = productos.find((candidato) => candidato.id === linea.productoId);

                    return (
                      <tr key={linea.productoId}>
                        <td>
                          <strong>{item?.nombre ?? 'Producto'}</strong>
                          <span className="tabla__secundario">{item?.codigo}</span>
                        </td>
                        <td>{linea.cantidad}</td>
                        <td>{bs(linea.precio)}</td>
                        <td>{bs(linea.precio * linea.cantidad)}</td>
                        <td>
                          <div className="acciones-fila">
                            <button type="button" className="boton--texto" onClick={() => quitar(linea.productoId)}>
                              Quitar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </article>

          <article className="tarjeta">
            <h3>Cobro y factura</h3>

            <div className="campo">
              <span>Modalidad</span>
              <div className="opciones">
                <label className={`opcion${modalidad === 'mostrador' ? ' opcion--activa' : ''}`}>
                  <input
                    type="radio"
                    name="modalidad"
                    checked={modalidad === 'mostrador'}
                    onChange={() => setModalidad('mostrador')}
                  />
                  Mostrador
                </label>
                <label className={`opcion${modalidad === 'linea' ? ' opcion--activa' : ''}`}>
                  <input
                    type="radio"
                    name="modalidad"
                    checked={modalidad === 'linea'}
                    onChange={() => setModalidad('linea')}
                  />
                  Pedido en línea
                </label>
              </div>
            </div>

            <label className="campo">
              <span>Cliente</span>
              <select value={clienteId} onChange={(evento) => setClienteId(evento.target.value)}>
                <option value="">Consumidor final</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nombre} {cliente.apellido} · {cliente.nit}
                  </option>
                ))}
              </select>
            </label>

            <div className="formulario">
              <label className="campo">
                <span>NIT para la factura</span>
                <input value={nit} onChange={(evento) => setNit(evento.target.value)} maxLength={15} />
              </label>

              <label className="campo">
                <span>Razón social</span>
                <input
                  value={razonSocial}
                  onChange={(evento) => setRazonSocial(evento.target.value)}
                  maxLength={60}
                />
              </label>
            </div>

            <label className="campo">
              <span>Monto pagado (Bs)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={pagado}
                onChange={(evento) => setPagado(evento.target.value)}
                placeholder={String(total)}
              />
            </label>

            <div className="totales totales--destacado">
              <div>
                <span>Total</span>
                <strong>{bs(total)}</strong>
              </div>
              <div>
                <span>Cambio</span>
                <strong>{bs(cambio)}</strong>
              </div>
            </div>

            <button type="submit" className="boton boton--ancho" disabled={guardando || lineas.length === 0}>
              {guardando ? 'Registrando…' : 'Registrar venta y emitir factura'}
            </button>
          </article>
        </form>
      )}

      {verDetalle && registrada && (
        <DetalleVenta ventaId={registrada.id} onCerrar={() => setVerDetalle(false)} />
      )}
    </div>
  );
}
