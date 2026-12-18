import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import { descargarPlanteles } from './data';
import { elegirVersion, guardarLocal, observarCopia } from './plantelesLocal';
import SelectorEquipo from '../components/SelectorEquipo';
import RutasPlantel from '../RutasPlantel';
import { espacio } from './entorno';
import GestionPlantel from './GestionPlantel';
import { DetallePractica, ListaPracticas, NuevaPractica } from './Practicas';
import { useSincronizacion } from './sincronizacion';

const EntrenamientosStats = lazy(() => import('../components/EntrenamientosStats'));

export default function Planteles({ cuentaId, conexion, conSesion, obtenerToken }) {
  const [estado, setEstado] = useState('cargando');
  const [equipos, setEquipos] = useState(undefined);
  const seleccion = espacio + ':plantel:' + cuentaId;
  const [equipoId, setEquipoId] = useState(() => sessionStorage.getItem(seleccion));
  const [intento, setIntento] = useState(0);
  const [guardadaId, setGuardadaId] = useState(null);
  const sesion = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const detalleId = useMatch('/entrenamientos/:id')?.params.id;
  const anterior = useMatch('/practicas/:id');
  const [params] = useSearchParams();
  useSincronizacion(cuentaId, obtenerToken);

  useEffect(() => {
    const controller = new AbortController();
    sesion.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const subscription = observarCopia(cuentaId).subscribe({
      next: copia => {
        setEquipos(copia);
        // A rename can reorder the list. Keep following the same team.
        if (copia?.length) setEquipoId(id => id || copia[0].id);
      },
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
    if (detalleId !== id) navigate(`/entrenamientos/${id}`, { replace: true });
  }

  const equipoSeleccionado = equipos?.find(item => item.id === equipoId) ?? equipos?.[0];
  const nueva = detalleId === 'nueva';
  const equipo = !detalleId ? equipoSeleccionado : nueva
    ? equipos?.find(item => item.id === params.get('plantel'))
    : equipos?.find(item => item.practicas?.some(practica => practica.id === detalleId));
  const practica = nueva ? null : equipo?.practicas?.find(item => item.id === detalleId);
  const puedeGuardar = Array.isArray(equipo?.practicas) && practica?.sincronizacion !== 'bloqueada' && !practica?.conflicto;
  const sinConexion = conexion !== 'online';
  const idVisible = equipo?.id;
  useEffect(() => {
    if (idVisible) {
      setEquipoId(idVisible);
      sessionStorage.setItem(seleccion, idVisible);
    }
  }, [seleccion, idVisible]);

  const detalle = <>
    {practica && <DetallePractica key={practica.id} {...{ equipo, practica, puedeGuardar }} onGuardar={guardar} onActualizar={actualizar}
      onElegir={(id, reciboId, elegir) => elegirVersion(cuentaId, id, reciboId, elegir, sesion.current.signal)} />}
    {nueva && equipo && <NuevaPractica key={equipo.id} equipo={equipo} puedeGuardar={puedeGuardar && equipo.jugadores.length > 0}
      onGuardar={guardar} onCancelar={() => navigate('/entrenamientos')} />}
    {!equipo && guardadaId === detalleId && <p role="status">Abriendo la práctica…</p>}
    {!equipo && guardadaId !== detalleId && (sinConexion || estado !== 'cargando') && <>
      <p>La práctica o el plantel no está disponible para esta cuenta.</p>
      <Link to="/">Volver a planteles</Link>
    </>}
  </>;

  const selector = equipo
    ? <SelectorEquipo equipos={equipos} equipoId={equipo.id} seleccionar={setEquipoId} />
    : <p><Link to="/">Creá tu primer plantel</Link> para empezar.</p>;

  return (
    <section className="mx-auto">
      {sinConexion && <p role="status" className="alert alert-secondary">
        {equipos ? 'Sin conexión. Mostrando la copia de este dispositivo.' : 'Conectate para descargar tus planteles por primera vez.'}
      </p>}
      {!sinConexion && !equipos && conSesion && estado === 'cargando' && <p role="status">Preparando la copia de planteles…</p>}
      {!sinConexion && estado === 'error' && <div role="alert" className="alert alert-warning">
        <p>No se completó la descarga de planteles.{equipos && ' Estás viendo la copia de este dispositivo.'}</p>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={actualizar}>Reintentar</button>
      </div>}
      {equipos && <RutasPlantel
        inicio={<>
          <h1 className="h3 mb-3">Planteles</h1>
          <GestionPlantel {...{ cuentaId, equipos, equipo, obtenerToken, puedeGuardar }}
            seleccionar={setEquipoId} habilitado={!sinConexion && conSesion} />
        </>}
        entrenamientos={<>
          <h1 className="h3 mb-3">Entrenamientos</h1>
          {selector}
          {equipo && <ListaPracticas equipo={equipo} puedeGuardar={puedeGuardar && equipo.jugadores.length > 0} />}
        </>}
        detalle={detalle}
        estadisticas={<>
          <h1 className="h3 mb-3">Estadísticas de entrenamientos</h1>
          {selector}
          {equipo && <div className="mt-4">
            {!equipo.practicas?.length ? <p>Este plantel todavía no tiene prácticas.</p> : <>
              {equipo.practicas.some(p => p.sincronizacion) && <p className="alert alert-warning" role="status">
                El resumen incluye cambios de este dispositivo pendientes de sincronización. <Link to="/entrenamientos">Revisar prácticas</Link>
              </p>}
              <Suspense fallback={<p role="status">Cargando estadísticas…</p>}>
                <EntrenamientosStats key={equipo.id} equipoNombre={equipo.nombre}
                  jugadores={equipo.jugadores} entrenamientos={equipo.practicas} />
              </Suspense>
            </>}
          </div>}
        </>}
      >
        {anterior && <Route path="/practicas/:id" element={<Navigate replace
          to={{ pathname: '/entrenamientos/' + encodeURIComponent(anterior.params.id), search: params.toString() }} />} />}
      </RutasPlantel>}
      {!sinConexion && equipos && !detalleId && estado !== 'error' &&
        <p role="status" className="small text-body-secondary mt-4">Prácticas disponibles sin conexión en este dispositivo.</p>}
    </section>
  );
}
