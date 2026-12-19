import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { nombreJugador } from './fichas';
import ConflictoPractica from './ConflictoPractica';

function fechaVisible(fecha) {
  return fecha.split('-').reverse().join('/');
}

function presentes(practica) {
  return practica.asistencias.filter(asistencia => asistencia.presente).length;
}

function EstadoPractica({ practica }) {
  if (practica.sincronizacion === 'bloqueada') return <span className="text-danger">Sincronización detenida</span>;
  if (practica.resolucion) return <span className="text-body-secondary">Resolución pendiente de sincronizar</span>;
  if (practica.conflicto) return <span className="text-danger">Conflicto por resolver</span>;
  if (practica.sincronizacion === 'pendiente') return <span className="text-body-secondary">Pendiente de sincronizar</span>;
  return <span className="text-success">Sincronizado</span>;
}

export function ListaPracticas({ equipo, puedeGuardar }) {
  return (
    <section className="mt-4 pt-3 border-top" aria-labelledby="practicas-titulo">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h2 id="practicas-titulo" className="h5 mb-0">Prácticas</h2>
        {puedeGuardar && <Link to={`/entrenamientos/nueva?plantel=${equipo.id}`} className="btn btn-primary btn-sm">Nueva práctica</Link>}
      </div>
      {!equipo.jugadores.length && <p><Link to="/">Agregá jugadores</Link> para registrar una práctica.</p>}
      {!equipo.practicas && <p>Conectate para descargar las prácticas de este plantel.</p>}
      {equipo.practicas?.length === 0 && <p>Este plantel todavía no tiene prácticas.</p>}
      {equipo.practicas?.length > 0 && (
        <div className="table-responsive">
          <table className="table align-middle" aria-label="Prácticas del plantel">
            <thead>
              <tr className="d-none d-sm-table-row"><th scope="col">Fecha y hora</th><th scope="col">Lugar</th><th scope="col">Presentes</th><th scope="col">Estado</th></tr>
            </thead>
            <tbody>
              {equipo.practicas.map(practica => (
                <tr key={practica.id} className="d-flex flex-column d-sm-table-row py-2 border-bottom">
                  <td className="border-0 py-1">{fechaVisible(practica.fecha)} · {practica.hora.slice(0, 5)}</td>
                  <td className="border-0 py-1 text-break"><Link to={`/entrenamientos/${practica.id}`}>{practica.lugar}</Link></td>
                  <td className="border-0 py-1">{presentes(practica)} de {practica.asistencias.length}<span className="d-sm-none"> presentes</span></td>
                  <td className="border-0 py-1"><EstadoPractica practica={practica} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function EditarAsistencia({ jugador, inicial }) {
  const [presente, setPresente] = useState(inicial?.presente ?? false);
  const [motivo, setMotivo] = useState(inicial?.motivo ?? '');
  return (
    <div className="mb-2">
      <div className="form-check">
        <input className="form-check-input" type="checkbox" id={`asistencia-${jugador.id}`} name={jugador.id}
          checked={presente} onChange={event => setPresente(event.target.checked)} />
        <label className="form-check-label" htmlFor={`asistencia-${jugador.id}`}>{nombreJugador(jugador)} presente</label>
      </div>
      {!presente && <div className="ms-4">
        <label className="form-label small" htmlFor={`motivo-${jugador.id}`}>Motivo de ausencia de {nombreJugador(jugador)} (opcional)</label>
        <input id={`motivo-${jugador.id}`} name={`motivo-${jugador.id}`} className="form-control form-control-sm"
          maxLength={240} value={motivo} onChange={event => setMotivo(event.target.value)} />
      </div>}
    </div>
  );
}

function FormularioPractica({ equipo, practica, puedeGuardar, onGuardar, onCancelar }) {
  const [id] = useState(() => practica?.id ?? crypto.randomUUID());
  const [revision] = useState(practica?.revision);
  const [base] = useState(() => practica ? { notas: practica.notas ?? '', asistencias: practica.asistencias } : null);
  const [ids, setIds] = useState(() => new Set(practica
    ? practica.asistencias.map(item => item.jugador_id)
    : equipo.jugadores.map(jugador => jugador.id)));
  // Follow corrections to the labels without changing the original attendance list.
  const jugadores = equipo.jugadores.filter(jugador => ids.has(jugador.id));
  const cambioPlantel = !practica && equipo.jugadores.length !== jugadores.length;
  const guardandoRef = useRef(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  async function enviar(event) {
    event.preventDefault();
    if (guardandoRef.current || !puedeGuardar || cambioPlantel) return;
    const form = new FormData(event.currentTarget);
    const asistencias = jugadores.map(jugador => {
      const presente = form.has(jugador.id);
      return { jugador_id: jugador.id, presente, motivo: presente ? '' : form.get(`motivo-${jugador.id}`).trim() };
    });
    const lugar = practica?.lugar ?? form.get('lugar').trim();
    if (!practica && !lugar) {
      setError('Ingresá el lugar de la práctica.');
      return;
    }

    guardandoRef.current = true;
    setGuardando(true);
    setError('');
    try {
      await onGuardar(equipo.id, {
        id, revision, lugar, asistencias, base, notas: form.get('notas').trim(),
        fecha: practica?.fecha ?? form.get('fecha'),
        hora: practica?.hora ?? `${form.get('hora')}:00`,
        duracion: practica?.duracion ?? Number(form.get('duracion')),
      });
    } catch (error) {
      if (error.code === 'PT409') {
        setError('La práctica cambió. Volvé al detalle y abrí nuevamente la edición.');
      } else if (error.code === '23505') {
        setError('Este registro ya existe. Volvé al listado para consultarlo.');
      } else {
        setError('No se pudo guardar en este dispositivo. Volvé a intentar.');
      }
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar}>
      {error && <p role="alert" className="alert alert-danger">{error}</p>}
      {!puedeGuardar && <p className="text-body-secondary">La práctica no está disponible para guardar cambios.</p>}
      <fieldset disabled={!puedeGuardar || guardando}>
        {!practica && (
          <div className="row g-3 mb-3">
            <div className="col-sm-6">
              <label htmlFor="fecha-practica" className="form-label">Fecha</label>
              <input id="fecha-practica" name="fecha" type="date" className="form-control" required />
            </div>
            <div className="col-sm-6">
              <label htmlFor="hora-practica" className="form-label">Hora</label>
              <input id="hora-practica" name="hora" type="time" className="form-control" required />
            </div>
            <div className="col-sm-8">
              <label htmlFor="lugar-practica" className="form-label">Lugar</label>
              <input id="lugar-practica" name="lugar" className="form-control" maxLength={120} required />
            </div>
            <div className="col-sm-4">
              <label htmlFor="duracion-practica" className="form-label">Duración (minutos)</label>
              <input id="duracion-practica" name="duracion" type="number" min="1" max="1440" step="1" defaultValue="60" className="form-control" required />
            </div>
          </div>
        )}
        <div className="mb-3">
          <label htmlFor="notas-practica" className="form-label">Notas de la práctica (opcional)</label>
          <textarea id="notas-practica" name="notas" className="form-control" rows={3} maxLength={2000} defaultValue={base?.notas ?? ''} />
        </div>
        <fieldset className="mb-3">
          <legend className="h6">Asistencia</legend>
          {!jugadores.length && <p>Este plantel no tiene jugadores disponibles.</p>}
          {jugadores.map(jugador => <EditarAsistencia key={jugador.id} jugador={jugador}
            inicial={base?.asistencias.find(asistencia => asistencia.jugador_id === jugador.id)} />)}
        </fieldset>
        {cambioPlantel && <div className="alert alert-warning" role="alert">
          <p>Se agregaron jugadores al plantel. Actualizá la lista y revisá su asistencia antes de guardar.</p>
          <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setIds(new Set(equipo.jugadores.map(jugador => jugador.id)))}>Actualizar jugadores</button>
        </div>}
        <button type="submit" disabled={cambioPlantel} className="btn btn-primary">{practica ? 'Guardar cambios' : 'Guardar práctica'}</button>
      </fieldset>
      <button type="button" className="btn btn-link px-0 mt-2" disabled={guardando} onClick={onCancelar}>Cancelar</button>
      {guardando && <p role="status">Guardando…</p>}
    </form>
  );
}

export function NuevaPractica({ equipo, puedeGuardar, onGuardar, onCancelar }) {
  return (
    <>
      <h1 className="h3">Nueva práctica</h1>
      <p className="text-body-secondary text-break">{equipo.nombre}</p>
      <FormularioPractica {...{ equipo, puedeGuardar, onGuardar, onCancelar }} />
    </>
  );
}

export function DetallePractica({ equipo, practica, puedeGuardar, onGuardar, onActualizar, onElegir }) {
  const [editando, setEditando] = useState(false);
  const regresarAlDetalle = () => {
    setEditando(false);
    onActualizar();
  };

  return (
    <>
      <Link to="/entrenamientos" className="d-inline-block mb-3">Volver a entrenamientos</Link>
      <h1 className="h3 text-break">{practica.lugar}</h1>
      <p className="text-body-secondary text-break">{equipo.nombre} · {fechaVisible(practica.fecha)} · {practica.hora.slice(0, 5)} · {practica.duracion} min</p>
      <p role="status"><EstadoPractica practica={practica} /></p>
      {practica.sincronizacion === 'bloqueada' && <p>Los cambios se conservan en este dispositivo y requieren revisión.</p>}
      {practica.conflicto && <ConflictoPractica key={practica.conflicto.operacion_id} {...{ equipo, practica, onElegir }} />}
      {editando && !practica.conflicto ? (
        <FormularioPractica equipo={equipo} practica={practica} puedeGuardar={puedeGuardar}
          onGuardar={async (...args) => { await onGuardar(...args); setEditando(false); }} onCancelar={regresarAlDetalle} />
      ) : (
        <>
          {practica.conflicto && <h2 className="h5">Borrador de este dispositivo</h2>}
          {practica.notas && <>
            <h2 className="h5">Notas</h2>
            <p className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{practica.notas}</p>
          </>}
          <h2 className="h5">Asistencia</h2>
          <p>{presentes(practica)} de {practica.asistencias.length} presentes</p>
          <ul aria-label="Asistencia de la práctica" className="list-group list-group-flush mb-3">
            {equipo.jugadores.map(jugador => {
              const asistencia = practica.asistencias.find(item => item.jugador_id === jugador.id);
              return asistencia && (
                <li key={jugador.id} className="list-group-item px-0 d-flex justify-content-between text-break gap-2">
                  {nombreJugador(jugador)} <span>{asistencia.presente ? 'Presente' : asistencia.motivo ? `Ausente · ${asistencia.motivo}` : 'Ausente'}</span>
                </li>
              );
            })}
          </ul>
          {puedeGuardar && (
            <button type="button" className="btn btn-outline-primary" onClick={() => setEditando(true)}>Editar notas y asistencia</button>
          )}
        </>
      )}
    </>
  );
}
