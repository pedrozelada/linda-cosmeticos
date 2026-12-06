/**
 * Solicitud de compra en un modal: proveedor, observación y líneas con
 * producto, cantidad y costo. Queda pendiente de aprobación.
 *
 * Acá no se mueve stock: la mercadería entra recién cuando la compra se
 * aprueba y se recibe desde el listado.
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { CompraDetalle, Paginado, Producto, Proveedor } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { bs } from '../../utils/formato.ts';

/**
 * Una línea del pedido.
 * `clave` es solo para React: identifica la fila aunque se cambie el producto
 * o se reordenen las líneas, cosa que el id del producto no garantiza mientras
 * está vacío.
 */
interface Linea {
  clave: number;
  productoId: string;
  cantidad: string;
  precio: string;
}

/**
 * Contador de claves de línea.
 * Vive a nivel de módulo para que dos líneas creadas en momentos distintos no
 * compartan clave; no tiene otro significado.
 */
let consecutivo = 1;

/** Crea una línea vacía lista para editar. */
const lineaVacia = (): Linea => ({ clave: consecutivo++, productoId: '', cantidad: '1', precio: '' });

/**
 * Props del modal.
 * - `proveedores`: lista ya cargada por el listado de compras.
 * - `onCerrar`: cierra sin registrar.
 * - `onCreada`: recibe la compra creada para avisar y recargar.
 */
interface Props {
  proveedores: Proveedor[];
  onCerrar: () => void;
  onCreada: (compra: CompraDetalle) => void;
}

/**
 * Formulario de solicitud de compra.
 *
 * Recibe las props descritas arriba.
 * Renderiza: proveedor, observación, líneas editables y el total estimado.
 *
 * El total es solo una estimación: el servidor recalcula con el costo que
 * reciba (o el del catálogo) y guarda ese total.
 */
export default function NuevaCompra({ proveedores, onCerrar, onCreada }: Props) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [proveedorId, setProveedorId] = useState('');
  const [observacion, setObservacion] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([lineaVacia()]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Catálogo activo para los selectores. Un producto dado de baja no se puede
  // pedir, y la API también lo rechazaría.
  useEffect(() => {
    api
      .get<Paginado<Producto>>('/productos?limite=100&activo=true')
      .then((respuesta) => setProductos(respuesta.datos))
      .catch(() => setError('No se pudo cargar el catálogo'));
  }, []);

  /**
   * Total estimado de la solicitud.
   *
   * Por cada línea usa el costo escrito si existe y, si no, el precio de
   * compra del producto; las cantidades vacías cuentan como cero.
   */
  const total = useMemo(
    () =>
      lineas.reduce((suma, linea) => {
        const producto = productos.find((item) => item.id === Number(linea.productoId));
        const precio = Number(linea.precio || producto?.precioCompra || 0);
        return suma + precio * Number(linea.cantidad || 0);
      }, 0),
    [lineas, productos]
  );

  /**
   * Modifica un campo de una línea concreta.
   * Recibe la clave de la línea, el campo y el valor; las demás quedan igual.
   */
  function actualizar(clave: number, campo: keyof Linea, valor: string) {
    setLineas((previas) =>
      previas.map((linea) => (linea.clave === clave ? { ...linea, [campo]: valor } : linea))
    );
  }

  /**
   * Registra la solicitud.
   *
   * Descarta las líneas sin producto y envía el costo solo si se escribió: si
   * falta, el backend toma el precio de compra del catálogo. Los errores de
   * validación (proveedor o producto inexistente, repetidos) se muestran sin
   * cerrar el modal.
   */
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      const respuesta = await api.post<{ datos: CompraDetalle }>('/compras', {
        proveedor_id: Number(proveedorId),
        observacion: observacion.trim() || undefined,
        items: lineas
          .filter((linea) => linea.productoId)
          .map((linea) => ({
            producto_id: Number(linea.productoId),
            cantidad: Number(linea.cantidad),
            ...(linea.precio ? { precio_unitario: Number(linea.precio) } : {}),
          })),
      });

      onCreada(respuesta.datos);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo registrar la compra');
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo="Nueva solicitud de compra"
      descripcion="Queda pendiente de aprobación antes de que la mercadería pueda ingresar."
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-compra" className="boton" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Registrar solicitud'}
          </button>
        </>
      }
    >
      <form id="form-compra" onSubmit={enviar}>
        <div className="formulario">
          <label className="campo">
            <span>Proveedor</span>
            <select value={proveedorId} onChange={(evento) => setProveedorId(evento.target.value)} required>
              <option value="">Selecciona un proveedor</option>
              {proveedores.map((proveedor) => (
                <option key={proveedor.id} value={proveedor.id}>
                  {proveedor.nombreEmpresa}
                </option>
              ))}
            </select>
          </label>

          <label className="campo">
            <span>Observación</span>
            <input
              value={observacion}
              onChange={(evento) => setObservacion(evento.target.value)}
              placeholder="Ej. Reposición mensual"
              maxLength={150}
            />
          </label>
        </div>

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
                    value={linea.precio}
                    onChange={(evento) => actualizar(linea.clave, 'precio', evento.target.value)}
                    placeholder={producto ? String(producto.precioCompra) : 'Opcional'}
                  />
                </label>

                <button
                  type="button"
                  className="boton--texto linea-ingreso__quitar"
                  onClick={() =>
                    setLineas((previas) => (previas.length === 1 ? previas : previas.filter((item) => item.clave !== linea.clave)))
                  }
                  disabled={lineas.length === 1}
                >
                  Quitar
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="boton boton--fantasma boton--chico"
          onClick={() => setLineas((previas) => [...previas, lineaVacia()])}
        >
          + Agregar otro producto
        </button>

        <div className="totales">
          <div>
            <span>Total solicitado</span>
            <strong>{bs(total)}</strong>
          </div>
        </div>

        {error && <Aviso tipo="error">{error}</Aviso>}
      </form>
    </Modal>
  );
}
