import { Navigate, Route, Routes } from 'react-router-dom';

export default function RutasPlantel({ inicio, equipos = inicio, entrenamientos, detalle, estadisticas, children }) {
  return (
    <Routes>
      <Route path="/" element={inicio} />
      <Route path="/jugadores" element={inicio} />
      <Route path="/equipos" element={equipos} />
      <Route path="/entrenamientos" element={entrenamientos} />
      <Route path="/entrenamientos/:id" element={detalle} />
      {estadisticas && <Route path="/estadisticas" element={estadisticas} />}
      {children}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
