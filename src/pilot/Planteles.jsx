import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import { descargarPlanteles } from './data';
import { elegirVersion, guardarLocal, observarCopia } from './plantelesLocal';
import { DetallePractica, ListaPracticas, NuevaPractica } from './Practicas';
import { useSincronizacion } from './sincronizacion';

export default function Planteles({ cuentaId, conexion, conSesion, obtenerToken }) {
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
  useSincronizacion(cuentaId, obtenerToken);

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
    let actualizando = false;

    async function preparar() {
      const token = obtenerToken(cuentaId);
      if (conexion !== 'online' || !token || actualizando) return;
      actualizando = true;
      try {
        setEstado('cargando');
        await descargarPlanteles(cuentaId, token, signal);
        if (!signal.aborted) setEstado('listo');
      } catch {
        if (!signal.aborted) setEstado('error');
      } finally {
        actualizando = false;
      }
    }

    function reintentar() {
      setIntento(valor => valor + 1);
    }

    preparar();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') preparar();
    }, 8000);
    window.addEventListener('focus', reintentar);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', reintentar);
    };
  }, [cuentaId, conexion, conSesion, obtenerToken, intento, pathname]);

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
  const puedeGuardar = Array.isArray(equipo?.practicas) && practica?.sincronizacion !== 'bloqueada' && !practica?.conflicto;
  const sinConexion = conexion !== 'online';
  const estadoVisible = sinConexion
    ? equipos ? 'Sin conexión. Mostrando la copia de este dispositivo.' : 'Conectate para descargar tus planteles por primera vez.'
    : equipos && !detalleId ? 'Listo para usar sin conexión' : '';

  return (
    <section className="card shadow-sm border-0 p-4 mx-auto" style={{ maxWidth: 680 }}>
      {!detalleId && <h1 className="h3">Planteles</h1>}
      <p role="status" className={sinConexion ? 'text-body-secondary' : 'text-success'} style={{ minHeight: '1.5rem' }}>{estadoVisible}</p>
      {!sinConexion && !equipos && conSesion && estado === 'cargando' && <p role="status">Preparando la copia de planteles…</p>}
      {!sinConexion && !equipos && estado === 'error' && <div role="alert" className="alert alert-warning">
        <p>No se completó la descarga de planteles.</p>
        <button type="button" className="btn btn-outline-dark btn-sm" onClick={actualizar}>Reintentar</button>
      </div>}
      {detalleId ? (
        <>
          {practica && <DetallePractica key={practica.id} {...{ equipo, practica, puedeGuardar }} onGuardar={guardar} onActualizar={actualizar}
            onElegir={(id, reciboId, elegir) => elegirVersion(cuentaId, id, reciboId, elegir, sesion.current.signal)} />}
          {nueva && equipo && <NuevaPractica key={equipo.id} {...{ equipo, puedeGuardar }} onGuardar={guardar} onCancelar={() => navigate('/')} />}
          {!equipo && guardadaId === detalleId && <p role="status">Abriendo la práctica…</p>}
          {!equipo && equipos !== undefined && guardadaId !== detalleId && (sinConexion || estado !== 'cargando') && <>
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
