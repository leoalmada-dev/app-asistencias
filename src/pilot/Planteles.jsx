import { useEffect, useState } from 'react';
import { descargarPlanteles, leerCopia } from './data';

export default function Planteles({ cuentaId, accessToken }) {
  const [vista, setVista] = useState({ estado: 'cargando', equipos: null });
  const [equipoId, setEquipoId] = useState('');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let copia = null;

    async function preparar() {
      try {
        copia = await leerCopia(cuentaId);
        if (signal.aborted) return;
        if (!navigator.onLine) {
          setVista({ estado: 'offline', equipos: copia });
          return;
        }
        setVista({ estado: 'cargando', equipos: copia });
        const equipos = await descargarPlanteles(cuentaId, accessToken, signal);
        if (!signal.aborted) setVista({ estado: 'listo', equipos });
      } catch {
        if (!signal.aborted) setVista({ estado: 'error', equipos: copia });
      }
    }

    function reintentar() {
      setIntento(valor => valor + 1);
    }

    preparar();
    window.addEventListener('online', reintentar);
    return () => {
      controller.abort();
      window.removeEventListener('online', reintentar);
    };
  }, [cuentaId, accessToken, intento]);

  const { estado, equipos } = vista;
  const equipo = equipos?.find(item => item.id === equipoId) ?? equipos?.[0];
  return (
    <section className="card shadow-sm border-0 p-4 mx-auto" style={{ maxWidth: 680 }}>
      <h1 className="h3">Planteles</h1>
      {estado === 'cargando' && <p role="status">Descargando equipos y jugadores…</p>}
      {estado === 'listo' && <p role="status" className="text-success">Listo para usar sin conexión</p>}
      {estado === 'offline' && <p role="status">{equipos ? 'Sin conexión. Mostrando la copia de este dispositivo.' : 'Conectate para descargar tus planteles por primera vez.'}</p>}
      {estado === 'error' && <div role="alert" className="alert alert-warning">
        <p>{equipos ? 'No se pudo actualizar la copia. Podés consultar los datos guardados en este dispositivo.' : 'No se completó la descarga de planteles.'}</p>
        <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setIntento(valor => valor + 1)}>Reintentar</button>
      </div>}
      {equipos?.length === 0 && <p>Esta cuenta no tiene planteles.</p>}
      {equipo && <>
        <label className="form-label" htmlFor="plantel">Elegí un plantel</label>
        <select id="plantel" className="form-select" value={equipo.id} onChange={event => setEquipoId(event.target.value)}>
          {equipos.map(item => <option value={item.id} key={item.id}>{item.nombre}</option>)}
        </select>
        <div className="mt-4">
          <h2 className="h5">{equipo.nombre}</h2>
          <p className="text-body-secondary">Fútbol {equipo.modalidad}</p>
          {equipo.jugadores.length ? <ul aria-label="Jugadores" className="list-group list-group-flush">
            {equipo.jugadores.map(jugador => <li className="list-group-item px-0" key={jugador.id}>{jugador.nombre}</li>)}
          </ul> : <p>Este plantel no tiene jugadores.</p>}
        </div>
      </>}
    </section>
  );
}
