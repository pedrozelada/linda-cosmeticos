import { useState } from 'react';
import { useSesion } from '../../sesion/contexto.tsx';
import Existencias from './Existencias.tsx';
import IngresoMercaderia from './IngresoMercaderia.tsx';
import Kardex from './Kardex.tsx';

type Pestana = 'existencias' | 'kardex' | 'ingreso';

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
