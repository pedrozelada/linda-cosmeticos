/**
 * Módulo Devoluciones: listado por estado y acceso a las acciones de cada
 * etapa (evaluar, autorizar, completar o rechazar).
 *
 * Las acciones visibles dependen del estado: pendiente se evalúa o se rechaza,
 * evaluada se autoriza y autorizada se completa. Cada una abre
 * `GestionDevolucion` con el formulario que le corresponde.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Devolucion, Paginado } from '../../api/tipos.ts';
import { Aviso, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { bs, fechaCorta } from '../../utils/formato.ts';
import GestionDevolucion, { type AccionDevolucion } from './GestionDevolucion.tsx';
import NuevaDevolucion from './NuevaDevolucion.tsx';

/**
 * Nombre y color de cada estado de devolución.
 * `no_procede` existe en el esquema pero hoy no lo genera ningún flujo, por
 * eso no aparece en el filtro ni en la tabla.
 */
const ESTADOS: Array<{ valor: string; nombre: string; estilo: string }> = [
  { valor: 'pendiente', nombre: 'Pendiente', estilo: 'etiqueta--aviso' },
  { valor: 'evaluada', nombre: 'Evaluada', estilo: 'etiqueta--neutra' },
  { valor: 'autorizada', nombre: 'Autorizada', estilo: 'etiqueta--aviso' },
  { valor: 'completada', nombre: 'Completada', estilo: 'etiqueta--exito' },
  { valor: 'rechazada', nombre: 'Rechazada', estilo: 'etiqueta--alerta' },
];

/**
 * Listado y gestión de devoluciones.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: filtro por estado, tabla con acciones, el alta de solicitud y el
 * modal de gestión.
 */
export default function Devoluciones() {
  const { puede } = useSesion();
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<Devolucion> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [gestion, setGestion] = useState<{ devolucion: Devolucion; accion: AccionDevolucion } | null>(null);
  const [recarga, setRecarga] = useState(0);

  // Listado paginado: se rehace al cambiar el filtro, la página o tras una
  // acción. La bandera `activo` descarta respuestas viejas.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (estado) parametros.set('estado', estado);
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '12');

    api
      .get<Paginado<Devolucion>>(`/devoluciones?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron cargar las devoluciones');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [estado, pagina, recarga]);

  /** Estilo y nombre del estado para la tabla, con respaldo si llega uno nuevo. */
  const estiloEstado = (valor: string) => ESTADOS.find((item) => item.valor === valor)?.estilo ?? 'etiqueta--neutra';
  const nombreEstado = (valor: string) => ESTADOS.find((item) => item.valor === valor)?.nombre ?? valor;

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <article className="tarjeta">
        <div className="barra-herramientas">
          <div className="filtros">
            <select value={estado} onChange={(evento) => { setEstado(evento.target.value); setPagina(1); }} aria-label="Estado">
              <option value="">Todos los estados</option>
              {ESTADOS.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </div>

          {puede('devoluciones', 'crear') && (
            <button type="button" className="boton" onClick={() => setNueva(true)}>
              + Nueva solicitud
            </button>
          )}
        </div>

        {cargando && !datos ? (
          <SinResultados>Cargando devoluciones…</SinResultados>
        ) : !datos || datos.datos.length === 0 ? (
          <SinResultados>No hay devoluciones registradas para ese filtro.</SinResultados>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Fecha</th>
                  <th>Venta</th>
                  <th>Producto</th>
                  <th>Operación</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {datos.datos.map((devolucion) => (
                  <tr key={devolucion.id}>
                    <td className="tabla__codigo">{devolucion.numero}</td>
                    <td className="tabla__fecha">{fechaCorta(devolucion.fecha)}</td>
                    <td>
                      N.º {devolucion.venta_numero}
                      <span className="tabla__secundario">{devolucion.cliente ?? 'Consumidor final'}</span>
                    </td>
                    <td>
                      <strong>{devolucion.producto}</strong>
                      <span className="tabla__secundario">
                        {devolucion.cantidad} u. · {devolucion.motivo}
                      </span>
                    </td>
                    <td>
                      {devolucion.tipo_operacion === 'reembolso'
                        ? `Reembolso ${bs(devolucion.monto_reembolso ?? 0)}`
                        : devolucion.tipo_operacion === 'cambio'
                          ? `Cambio por ${devolucion.producto_nuevo ?? '—'}`
                          : 'Sin definir'}
                      {devolucion.comprobante && (
                        <span className="tabla__secundario">{devolucion.comprobante}</span>
                      )}
                    </td>
                    <td>
                      <span className={`etiqueta ${estiloEstado(devolucion.estado)}`}>
                        {nombreEstado(devolucion.estado)}
                      </span>
                    </td>
                    <td>
                      <div className="acciones-fila">
                        {puede('devoluciones', 'editar') && devolucion.estado === 'pendiente' && (
                          <>
                            <button
                              type="button"
                              className="boton--texto"
                              onClick={() => setGestion({ devolucion, accion: 'evaluar' })}
                            >
                              Evaluar
                            </button>
                            <button
                              type="button"
                              className="boton--texto"
                              onClick={() => setGestion({ devolucion, accion: 'rechazar' })}
                            >
                              Rechazar
                            </button>
                          </>
                        )}
                        {puede('devoluciones', 'editar') && devolucion.estado === 'evaluada' && (
                          <button
                            type="button"
                            className="boton--texto"
                            onClick={() => setGestion({ devolucion, accion: 'autorizar' })}
                          >
                            Autorizar
                          </button>
                        )}
                        {puede('devoluciones', 'editar') && devolucion.estado === 'autorizada' && (
                          <button
                            type="button"
                            className="boton--texto"
                            onClick={() => setGestion({ devolucion, accion: 'completar' })}
                          >
                            Completar
                          </button>
                        )}
                      </div>
                    </td>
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

      {nueva && (
        <NuevaDevolucion
          onCerrar={() => setNueva(false)}
          onCreada={(devolucion) => {
            setNueva(false);
            setAviso(`Solicitud N.º ${devolucion.numero} registrada y pendiente de evaluación`);
            setRecarga((valor) => valor + 1);
          }}
        />
      )}

      {gestion && (
        <GestionDevolucion
          devolucion={gestion.devolucion}
          accion={gestion.accion}
          onCerrar={() => setGestion(null)}
          onHecho={(mensaje) => {
            setGestion(null);
            setAviso(mensaje);
            setRecarga((valor) => valor + 1);
          }}
        />
      )}
    </div>
  );
}
