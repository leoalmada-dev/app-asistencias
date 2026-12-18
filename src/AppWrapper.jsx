import Layout from "./components/Layout";
import { useEquipo } from "./context/EquipoContext";
import Equipos from "./pages/Equipos";

function AppWrapper({ children }) {
  const { equipos, equipoId, setEquipoId } = useEquipo();

  // Si no hay equipos, forzá al usuario a crearlos
  if (equipos.length === 0) {
    return (
      <div className="container py-5">
        <h4>Debes crear al menos un equipo para comenzar a usar el sistema</h4>
        <Equipos />
      </div>
    );
  }

  return <Layout local={{ equipos, equipoId, setEquipoId }}>{children}</Layout>;
}

export default AppWrapper;
