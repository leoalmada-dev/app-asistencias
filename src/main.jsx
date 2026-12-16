import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import 'bootstrap/dist/css/bootstrap.min.css';
import App from './App.jsx'

const Pilot = import.meta.env.MODE === 'asis10' ? lazy(() => import('./pilot/Pilot.jsx')) : null

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {Pilot ? <Suspense fallback={<p role="status">Abriendo miPlantel…</p>}><Pilot /></Suspense> : <App />}
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error => {
    console.warn('No se pudo preparar la aplicación para el uso sin conexión.', error);
  });
}
