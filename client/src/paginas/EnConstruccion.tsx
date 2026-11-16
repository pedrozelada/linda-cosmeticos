import { Icono } from '../componentes/Icono.tsx';
import type { DefinicionModulo } from '../dominio/modulos.ts';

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
