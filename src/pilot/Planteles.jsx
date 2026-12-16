import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import { descargarPlanteles } from './data';
import { guardarLocal, observarCopia } from './plantelesLocal';
import { DetallePractica, ListaPracticas, NuevaPractica } from './Practicas';
import { useSincronizacion } from './sincronizacion';

export default function Planteles({ cuentaId, accessToken }) {
  const [estado, setEstado] = useState('cargando');
  const [equipos, setEquipos] = useState(undefined);
  const [equipoId, setEquipoId] = useState('');
  const [intento, setIntento] = useState(0);
  const [guardadaId, setGuardadaId] = useState(null);
  const sesion = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const detalleId = useMatch('/practicas/:id')?.params.id;
  const [params] = useSearchParams();
  useSincronizacion(cuentaId, accessToken);

  useEffect(() => {
    const controller = new AbortController();
    sesion.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const subscription = observarCopia(cuentaId).subscribe({
      next: setEquipos,
      error: () => setEstado('error'),
    });
    return () => subscription.unsubscribe();
  }, [cuentaId]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function preparar() {
      try {
        if (!navigator.onLine || !accessToken) {
          setEstado('offline');
          return;
        }
        setEstado('cargando');
        await descargarPlanteles(cuentaId, accessToken, signal);
        if (!signal.aborted) setEstado('listo');
      } catch {
        if (!signal.aborted) setEstado('error');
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
    const id = await guardarLocal(cuentaId, plantelId, practica, signal);
    if (signal.aborted) return;
    setGuardadaId(id);
    if (detalleId !== id) navigate(`/practicas/${id}`, { replace: true });
  }

  const equipoSeleccionado = equipos?.find(item => item.id === equipoId) ?? equipos?.[0];
  const nueva = detalleId === 'nueva';
  const equipo = !detalleId ? equipoSeleccionado : nueva
    ? equipos?.find(item => item.id === params.get('plantel'))
    : equipos?.find(item => item.practicas?.some(practica => practica.id === detalleId));
  const practica = nueva ? null : equipo?.practicas?.find(item => item.id === detalleId);
  const puedeGuardar = Array.isArray(equipo?.practicas) && practica?.sincronizacion !== 'bloqueada';

  return (
    <section className="card shadow-sm border-0 p-4 mx-auto" style={{ maxWidth: 680 }}>
      {!detalleId && <h1 className="h3">Planteles</h1>}
      {estado === 'cargando' && <p role="status">Actualizando planteles y prácticas…</p>}
      {!detalleId && estado === 'listo' && equipos && <p role="status" className="text-success">Listo para usar sin conexión</p>}
      {estado === 'offline' && <p role="status">{equipos ? 'Sin conexión. Mostrando la copia de este dispositivo.' : 'Conectate para descargar tus planteles por primera vez.'}</p>}
      {estado === 'error' && <div role="alert" className="alert alert-warning">
        <p>{equipos ? 'No se pudo actualizar la copia. Podés consultar los datos guardados en este dispositivo.' : 'No se completó la descarga de planteles.'}</p>
        <button type="button" className="btn btn-outline-dark btn-sm" onClick={actualizar}>Reintentar</button>
      </div>}
      {detalleId ? (
        <>
          {guardadaId === detalleId && practica?.sincronizacion === 'pendiente' && <p role="status">Guardado en este dispositivo.</p>}
          {practica && <DetallePractica key={practica.id} {...{ equipo, practica, puedeGuardar }} onGuardar={guardar} onActualizar={actualizar} />}
          {nueva && equipo && <NuevaPractica key={equipo.id} {...{ equipo, puedeGuardar }} onGuardar={guardar} onCancelar={() => navigate('/')} />}
          {!equipo && guardadaId === detalleId && <p role="status">Abriendo la práctica…</p>}
          {!equipo && equipos !== undefined && guardadaId !== detalleId && estado !== 'cargando' && <>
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
