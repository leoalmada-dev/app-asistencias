import { useEffect, useState } from "react";
import { useEquipo } from "../context/EquipoContext";
import { obtenerEntrenamientos, obtenerJugadores } from "../hooks/useDB";
import { Tabs, Tab } from "react-bootstrap";
import { FaFutbol,  FaChartBar } from "react-icons/fa";
import PartidosStats from "../components/PartidosStats";
import EntrenamientosStats from "../components/EntrenamientosStats";
import { FaDumbbell } from "react-icons/fa6";

function AsistenciasLocales({ equipo }) {
    const [datos, setDatos] = useState(null);
    const id = equipo.id;
    useEffect(() => {
        let vigente = true;
        Promise.all([obtenerJugadores(), obtenerEntrenamientos()]).then(([jugadores, entrenamientos]) => {
            if (vigente) setDatos({
                jugadores: jugadores.filter(j => j.equipoId === id),
                entrenamientos: entrenamientos.filter(p => p.equipoId === id),
            });
        });
        return () => { vigente = false; };
    }, [id]);

    const hoy = new Date();
    const periodoInicial = { anio: String(hoy.getFullYear()), mes: String(hoy.getMonth() + 1).padStart(2, '0') };
    return datos && <EntrenamientosStats equipoNombre={equipo.nombre} periodoInicial={periodoInicial} {...datos} />;
}

export default function Estadisticas() {
    const { equipos, equipoId } = useEquipo();
    const equipo = equipos.find(item => item.id === equipoId);
    return (
        <div className="container mt-4">
            <h3 className="mb-3 d-flex align-items-center">
                <FaChartBar className="me-2" />
                Estadísticas del equipo
            </h3>
            <Tabs defaultActiveKey="partidos" className="mb-4" fill>
                <Tab
                    eventKey="partidos"
                    title={<span><FaFutbol className="me-2 mb-1" />Partidos</span>}
                >
                    <PartidosStats />
                </Tab>
                <Tab
                    eventKey="entrenamientos"
                    title={<span><FaDumbbell className="me-2 mb-1" />Entrenamientos</span>}
                >
                    {equipo && <AsistenciasLocales key={equipo.id} equipo={equipo} />}
                </Tab>
            </Tabs>
        </div>
    );
}
