/**
 * Arranque de la interfaz: monta React sobre el `#root` de `index.html`.
 *
 * El orden de los proveedores importa: `BrowserRouter` va por fuera porque
 * `App` declara las rutas, y `SesionProvider` envuelve a `App` para que
 * cualquier pantalla pueda leer la sesión con `useSesion`.
 *
 * `StrictMode` monta los efectos dos veces en desarrollo: por eso los
 * componentes que piden datos usan una bandera `activo` al desmontar y no
 * duplican resultados en producción.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import { SesionProvider } from './sesion/contexto.tsx';
import './estilos/global.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SesionProvider>
        <App />
      </SesionProvider>
    </BrowserRouter>
  </StrictMode>
);
