import { lazy, Suspense } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';

// La compilación desplegable conserva los datos de dispositivo hasta la transición.
// La selección en compilación impide inicializar ambas bases o enviar datos de Beta.
const Acceso = import.meta.env.MODE === 'production'
  ? lazy(() => import('./RutasLocales'))
  : lazy(() => import('./cuenta/Sesion'));

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Suspense fallback={<p role="status">Abriendo miPlantel…</p>}>
          <Acceso />
        </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  );
}
