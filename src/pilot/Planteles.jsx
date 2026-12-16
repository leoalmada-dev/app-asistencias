import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import { descargarPlanteles, guardarPractica, leerCopia } from './data';
import { DetallePractica, ListaPracticas, NuevaPractica } from './Practicas';

export default function Planteles({ cuentaId, accessToken }) {
  const [vista, setVista] = useState({ estado: 'cargando', equipos: null });
  const [equipoId, setEquipoId] = useState('');
  const [intento, setIntento] = useState(0);
  const [guardadaId, setGuardadaId] = useState(null);
  const sesion = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const detalleId = useMatch('/practicas/:id')?.params.id;
  const [params] = useSearchParams();

  useEffect(() => {
    const controller = new AbortController();
    sesion.current = controller;
    return () => controller.abort();
  }, []);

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
    window.addEventListener('offline', reintentar);
    window.addEventListener('focus', reintentar);
    return () => {
      controller.abort();
      window.removeEventListener('online', reintentar);
      window.removeEventListener('offline', reintentar);
      window.removeEventListener('focus', reintentar);
    };
  }, [cuentaId, accessToken, intento, pathname]);

  function actualizar() {
    setIntento(valor => valor + 1);
  }

  async function guardar(plantelId, practica) {
    const { signal } = sesion.current;
    if (!navigator.onLine) throw new Error('El dispositivo está sin conexión.');
    const id = await guardarPractica(accessToken, plantelId, practica, signal);
    if (signal.aborted) return;
    setGuardadaId(id);
    if (detalleId === id) actualizar();
    else navigate(`/practicas/${id}`, { replace: true });
  }

  const { estado, equipos } = vista;
  const puedeGuardar = estado === 'listo';
  const equipoSeleccionado = equipos?.find(item => item.id === equipoId) ?? equipos?.[0];
  const nueva = detalleId === 'nueva';
  const equipo = !detalleId ? equipoSeleccionado : nueva
    ? equipos?.find(item => item.id === params.get('plantel'))
    : equipos?.find(item => item.practicas?.some(practica => practica.id === detalleId));
  const practica = nueva ? null : equipo?.practicas?.find(item => item.id === detalleId);

  return (
    <section className="card shadow-sm border-0 p-4 mx-auto" style={{ maxWidth: 680 }}>
      {!detalleId && <h1 className="h3">Planteles</h1>}
      {estado === 'cargando' && <p role="status">Actualizando planteles y prácticas…</p>}
      {!detalleId && estado === 'listo' && <p role="status" className="text-success">Listo para usar sin conexión</p>}
      {estado === 'offline' && <p role="status">{equipos ? 'Sin conexión. Mostrando la copia de este dispositivo.' : 'Conectate para descargar tus planteles por primera vez.'}</p>}
      {estado === 'error' && <div role="alert" className="alert alert-warning">
        <p>{equipos ? 'No se pudo actualizar la copia. Podés consultar los datos guardados en este dispositivo.' : 'No se completó la descarga de planteles.'}</p>
        <button type="button" className="btn btn-outline-dark btn-sm" onClick={actualizar}>Reintentar</button>
      </div>}
      {detalleId ? (
        <>
          {guardadaId === detalleId && equipo && <p role="status" className="text-success">Cambios guardados.</p>}
          {practica && <DetallePractica key={practica.id} {...{ equipo, practica, puedeGuardar }} onGuardar={guardar} onActualizar={actualizar} />}
          {nueva && equipo && <NuevaPractica key={equipo.id} {...{ equipo, puedeGuardar }} onGuardar={guardar} onCancelar={() => navigate('/')} />}
          {!equipo && estado !== 'cargando' && <>
            <p>La práctica o el plantel no está disponible para esta cuenta.</p>
            <Link to="/">Volver a planteles</Link>
          </>}
        </>
      ) : <>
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
        <ListaPracticas {...{ equipo, puedeGuardar }} />
      </>}
      </>}
    </section>
  );
}
