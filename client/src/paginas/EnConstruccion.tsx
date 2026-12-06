/**
 * Pantalla de respaldo si un módulo no tiene vista asignada (hoy todos la
 * tienen, así que en la práctica no se ve).
 *
 * Existe para que agregar un módulo a `dominio/modulos.ts` no obligue a crear
 * la página el mismo día: la ruta funciona y avisa que falta la pantalla.
 */
import { Icono } from '../componentes/Icono.tsx';
import type { DefinicionModulo } from '../dominio/modulos.ts';

/**
 * Muestra el nombre, el icono y la descripción del módulo pendiente.
 *
 * Recibe: `modulo`, la definición completa (nombre, icono y descripción).
 * Renderiza: una tarjeta vacía con el aviso de próxima entrega.
 */
export default function EnConstruccion({ modulo }: { modulo: DefinicionModulo }) {
  return (
    <section className="tarjeta vacio">
      <span className="vacio__icono">
        <Icono nombre={modulo.icono} tamano={28} />
      </span>
      <h2>{modulo.nombre}</h2>
      <p className="texto-suave">{modulo.descripcion}</p>
      <p className="vacio__nota">
        Esta pantalla se habilita en la siguiente entrega, con la lista, los formularios y las
        acciones que permite tu rol.
      </p>
    </section>
  );
}
