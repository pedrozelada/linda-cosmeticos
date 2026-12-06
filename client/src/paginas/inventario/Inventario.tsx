/**
 * Módulo Inventario: pestañas de existencias, kardex e ingreso de mercadería.
 *
 * Existencias y kardex los ve cualquiera con `inventario/ver`; la pestaña de
 * ingreso solo aparece con `inventario/crear`. Al cambiar de pestaña el
 * contenido anterior se desmonta y vuelve a cargar al regresar.
 */
import { useState } from 'react';
import { useSesion } from '../../sesion/contexto.tsx';
import Existencias from './Existencias.tsx';
import IngresoMercaderia from './IngresoMercaderia.tsx';
import Kardex from './Kardex.tsx';

/** Claves de las tres pestañas del módulo. */
type Pestana = 'existencias' | 'kardex' | 'ingreso';

/**
 * Contenedor del módulo Inventario.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: la barra de pestañas y la pestaña activa.
 *
 * La lista de pestañas se arma en cada render con el permiso vigente, así que
 * si un rol pierde `crear`, la pestaña de ingreso desaparece sin recargar.
 */
export default function Inventario() {
  const { puede } = useSesion();
  const [pestana, setPestana] = useState<Pestana>('existencias');

  const pestanas: Array<{ clave: Pestana; nombre: string }> = [
    { clave: 'existencias', nombre: 'Existencias' },
    { clave: 'kardex', nombre: 'Kardex' },
    ...(puede('inventario', 'crear') ? [{ clave: 'ingreso' as Pestana, nombre: 'Ingreso de mercadería' }] : []),
  ];

  return (
    <div className="pila">
      <div className="pestanas" role="tablist">
        {pestanas.map((item) => (
          <button
            key={item.clave}
            type="button"
            role="tab"
            aria-selected={pestana === item.clave}
            className={`pestana${pestana === item.clave ? ' pestana--activa' : ''}`}
            onClick={() => setPestana(item.clave)}
          >
            {item.nombre}
          </button>
        ))}
      </div>

      {pestana === 'existencias' && <Existencias />}
      {pestana === 'kardex' && <Kardex />}
      {pestana === 'ingreso' && <IngresoMercaderia />}
    </div>
  );
}
