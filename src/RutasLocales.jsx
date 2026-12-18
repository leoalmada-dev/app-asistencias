import { Route } from 'react-router-dom';
import { EquipoProvider } from './context/EquipoContext';
import { migrarObservacionesANotas } from './hooks/useDB';
import { useEffect } from 'react';

import Jugadores from './pages/Jugadores';
import Entrenamientos from './pages/Entrenamientos';
import Partidos from './pages/Partidos';
import Estadisticas from './pages/Estadisticas';
import Equipos from './pages/Equipos';
import RutasPlantel from './RutasPlantel';
import AppWrapper from './AppWrapper';
import Configuracion from './pages/Configuracion';
import DetalleEntrenamiento from './pages/DetalleEntrenamiento';
import DetallePartido from './pages/DetallePartido';
import Campeonatos from './pages/Campeonatos';

export default function RutasLocales() {
  useEffect(() => {
    // Solo corre si no migraste aún
    if (!localStorage.getItem("migracionNotasHecha")) {
      migrarObservacionesANotas().then(() => {
        localStorage.setItem("migracionNotasHecha", "1");
      });
    }
  }, []);

  return (
    <EquipoProvider>
      <AppWrapper>
        <RutasPlantel inicio={<Jugadores />} equipos={<Equipos />} entrenamientos={<Entrenamientos />}
          detalle={<DetalleEntrenamiento />} estadisticas={<Estadisticas />}>
          <Route path="/partidos" element={<Partidos />} />
          <Route path="/campeonatos" element={<Campeonatos />} />
          <Route path="/configuracion" element={<Configuracion />} />
          <Route path="/partidos/:id" element={<DetallePartido />} />
        </RutasPlantel>
      </AppWrapper>
    </EquipoProvider>
  );
}
