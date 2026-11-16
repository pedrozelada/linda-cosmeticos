import { useEffect, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Paginado, Producto } from '../../api/tipos.ts';
import { Aviso, SinResultados } from '../../componentes/ui.tsx';
import { bs } from '../../utils/formato.ts';

interface Linea {
  clave: number;
  productoId: string;
  cantidad: string;
  costo: string;
}

interface Confirmacion {
  producto_id: number;
  cantidad: number;
  saldo: number;
}

let consecutivo = 1;

const lineaVacia = (): Linea => ({ clave: consecutivo++, productoId: '', cantidad: '1', costo: '' });

export default function IngresoMercaderia() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [lineas, setLineas] = useState<Linea[]>([lineaVacia()]);
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmados, setConfirmados] = useState<Confirmacion[]>([]);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api
      .get<Paginado<Producto>>('/productos?limite=100&activo=true')
      .then((respuesta) => setProductos(respuesta.datos))
      .catch(() => setError('No se pudo cargar la lista de productos'));
  }, []);

  function actualizar(clave: number, campo: keyof Linea, valor: string) {
    setLineas((previas) =>
      previas.map((linea) => (linea.clave === clave ? { ...linea, [campo]: valor } : linea))
    );
  }

  function quitar(clave: number) {
    setLineas((previas) => (previas.length === 1 ? previas : previas.filter((linea) => linea.clave !== clave)));
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setAviso(null);
    setGuardando(true);

    const items = lineas
      .filter((linea) => linea.productoId && Number(linea.cantidad) > 0)
      .map((linea) => ({
        producto_id: Number(linea.productoId),
        cantidad: Number(linea.cantidad),
        ...(linea.costo ? { costo_unitario: Number(linea.costo) } : {}),
      }));

    try {
      const respuesta = await api.post<{ datos: Confirmacion[] }>('/inventario/ingresos', {
        observacion: observacion.trim() || undefined,
        items,
      });

      setConfirmados(respuesta.datos);
      setAviso('La mercadería ingresó al inventario y quedó registrada en el kardex.');
      setLineas([lineaVacia()]);
      setObservacion('');
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo registrar el ingreso');
    } finally {
      setGuardando(false);
    }
  }

  const nombreProducto = (id: number) => productos.find((producto) => producto.id === id)?.nombre ?? `Producto ${id}`;

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {confirmados.length > 0 && (
        <article className="tarjeta">
          <h3>Movimientos registrados</h3>
          <table className="tabla">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Saldo resultante</th>
              </tr>
            </thead>
            <tbody>
              {confirmados.map((movimiento) => (
                <tr key={movimiento.producto_id}>
                  <td>{nombreProducto(movimiento.producto_id)}</td>
                  <td>+{movimiento.cantidad}</td>
                  <td>
                    <strong>{movimiento.saldo} u.</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      )}

      <form className="tarjeta" onSubmit={enviar}>
        <div className="barra-herramientas">
          <div>
            <h3>Ingreso de mercadería</h3>
            <p className="texto-suave">
              Suma unidades al stock y deja el movimiento en el kardex con el saldo resultante.
            </p>
          </div>
        </div>

        {productos.length === 0 ? (
          <SinResultados>No hay productos activos para cargar.</SinResultados>
        ) : (
          <div className="lineas">
            {lineas.map((linea, indice) => {
              const producto = productos.find((item) => item.id === Number(linea.productoId));

              return (
                <div className="linea-ingreso" key={linea.clave}>
                  <label className="campo">
                    <span>Producto {indice + 1}</span>
                    <select
                      value={linea.productoId}
                      onChange={(evento) => actualizar(linea.clave, 'productoId', evento.target.value)}
                      required
                    >
                      <option value="">Selecciona un producto</option>
                      {productos.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.codigo} · {item.nombre}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="campo">
                    <span>Cantidad</span>
                    <input
                      type="number"
                      min="1"
                      value={linea.cantidad}
                      onChange={(evento) => actualizar(linea.clave, 'cantidad', evento.target.value)}
                      required
                    />
                  </label>

                  <label className="campo">
                    <span>Costo unitario</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={linea.costo}
                      onChange={(evento) => actualizar(linea.clave, 'costo', evento.target.value)}
                      placeholder={producto ? String(producto.precioCompra) : 'Opcional'}
                    />
                  </label>

                  <button
                    type="button"
                    className="boton--texto linea-ingreso__quitar"
                    onClick={() => quitar(linea.clave)}
                    disabled={lineas.length === 1}
                  >
                    Quitar
                  </button>

                  {producto && (
                    <p className="texto-suave linea-ingreso__detalle">
                      Stock actual {producto.inventario.stockActual} u. · venta {bs(producto.precioVenta)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <button type="button" className="boton boton--fantasma boton--chico" onClick={() => setLineas((previas) => [...previas, lineaVacia()])}>
          + Agregar otro producto
        </button>

        <label className="campo campo--ancho base-linea">
          <span>Observación</span>
          <input
            value={observacion}
            onChange={(evento) => setObservacion(evento.target.value)}
            placeholder="Ej. Compra directa a distribuidora"
            maxLength={120}
          />
        </label>

        <div className="modal__pie">
          <button type="submit" className="boton" disabled={guardando}>
            {guardando ? 'Registrando…' : 'Registrar ingreso'}
          </button>
        </div>
      </form>
    </div>
  );
}
